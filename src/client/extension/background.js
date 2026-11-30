import { db } from './database/database.js';
import { migrateLegacySecrets, saveAiConfiguration } from './database/crypto.js';
import {
    allowedSyncLevel,
    createApplication,
    deleteAiConfiguration,
    deleteProfileCascade,
    deleteResume,
    deleteVacancy,
    ensureDefaultProfile,
    getOrCreateByName,
    getSetting,
    hasAiConsent,
    newId,
    nowIso,
    recordAiConsent,
    rollbackSelector,
    saveCoverLetter,
    saveMatchResult,
    saveVacancy,
    setActiveAiConfiguration,
    setApplicationStatus,
    setDefaultProfile,
    setSetting,
} from './database/repository.js';
import { seedDatabase } from './database/seed.js';
import { SETTING_KEYS } from './database/validation.js';
import {
    submitSelectorProposal,
    syncRegistrySelectors,
    syncVacancyToServer,
    syncWhitelist,
} from './apiClient.js';
import { evaluateVacancyMatch, generateCoverLetter } from './aiClient.js';

const ELEMENT_TYPES = {
    CONTAINER:     '30000000-0000-4000-8000-000000000001',
    TITLE:         '30000000-0000-4000-8000-000000000002',
    LINK:          '30000000-0000-4000-8000-000000000003',
    SEARCH_INPUT:  '30000000-0000-4000-8000-000000000004',
    SEARCH_BUTTON: '30000000-0000-4000-8000-000000000005',
    PAGINATION:    '30000000-0000-4000-8000-000000000006',
    DESCRIPTION:   '30000000-0000-4000-8000-000000000007',
    COMPANY:       '30000000-0000-4000-8000-000000000008',
    LOCATION:      '30000000-0000-4000-8000-000000000009',
    SALARY:        '30000000-0000-4000-8000-000000000010',
};
const TASK_IDS = {
    LIST:   '20000000-0000-4000-8000-000000000001',
    DETAIL: '20000000-0000-4000-8000-000000000002',
    SEARCH: '20000000-0000-4000-8000-000000000003',
    FORM:   '20000000-0000-4000-8000-000000000004',
};

function taskForElementType(elementTypeId) {
    if (elementTypeId === ELEMENT_TYPES.SEARCH_INPUT || elementTypeId === ELEMENT_TYPES.SEARCH_BUTTON) {
        return TASK_IDS.SEARCH;
    }
    if (
        elementTypeId === ELEMENT_TYPES.DESCRIPTION ||
        elementTypeId === ELEMENT_TYPES.COMPANY ||
        elementTypeId === ELEMENT_TYPES.LOCATION ||
        elementTypeId === ELEMENT_TYPES.SALARY
    ) {
        return TASK_IDS.DETAIL;
    }
    const suffix = Number.parseInt(String(elementTypeId).slice(-2), 10);
    if (suffix >= 11 && suffix <= 23) {
        return TASK_IDS.FORM;
    }
    return TASK_IDS.LIST;
}

let activeAutomationSession = null;
const pendingAutofillContexts = new Map();

async function bootstrap() {
    await seedDatabase();
    await migrateLegacySecrets();
    // Ensure any legacy periodic server sync alarm is removed (manual server sync only)
    if (chrome.alarms?.clear) {
        chrome.alarms.clear('autooffer_registry_sync').catch(() => {});
    }
}

chrome.runtime.onInstalled.addListener(() => { bootstrap().catch(console.error); });
chrome.runtime.onStartup.addListener(() => { bootstrap().catch(console.error); });

async function notifyPwaTabsDataUpdated({ reason = 'general' } = {}) {
    try {
        if (reason === 'vacancies_grabbed' && (await getSetting('auto_sync_pwa_on_grab')) === false) {
            return;
        }
        const tabs = await chrome.tabs.query({});
        for (const tab of tabs) {
            if (!tab.id || !tab.url) continue;
            if (
                tab.url.startsWith('http://localhost') ||
                    tab.url.startsWith('http://127.0.0.1') ||
                        tab.url.startsWith('https://kazuki-stud.github.io/AutoOffer')
                        ) {
                            chrome.tabs.sendMessage(tab.id, { action: 'autooffer_data_updated', reason }).catch(() => {});
                        }
                    }
                } catch {}
            }

function isSafeHttpUrl(raw) {
    try {
        const u = new URL(raw);
        return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
        return false;
    }
}

function parseLinks(rawText) {
    const urls = (rawText || '').split(/[\s,]+/).map((s) => s.trim()).filter(isSafeHttpUrl);
    return {
        github: urls.find((u) => u.includes('github.com')) || null,
        linkedin: urls.find((u) => u.includes('linkedin.com')) || null,
        website: urls.find((u) => !u.includes('github.com') && !u.includes('linkedin.com')) || null,
    };
}

function toStringArray(val) {
    if (Array.isArray(val)) return val.map((s) => String(s).trim()).filter(Boolean);
    if (typeof val === 'string') return val.split(',').map((s) => s.trim()).filter(Boolean);
    return [];
}

async function blobToBase64(blob) {
    if (!blob) return null;
    const buf = blob instanceof Blob ? await blob.arrayBuffer() : blob;
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(bin);
}

function base64ToBlob(b64, mimeType = 'application/octet-stream') {
    if (!b64) return null;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

function waitForTabLoad(tabId) {
    return new Promise((resolve, reject) => {
        chrome.tabs.get(tabId, (tab) => {
            if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
            if (tab && tab.status === 'complete') return resolve();
            function onUpdatedListener(updatedTabId, changeInfo) {
                if (updatedTabId === tabId && changeInfo.status === 'complete') {
                    chrome.tabs.onUpdated.removeListener(onUpdatedListener);
                    resolve();
                }
            }
            chrome.tabs.onUpdated.addListener(onUpdatedListener);
        });
    });
}

function waitForNavigationOrDomChange(tabId, triggerActionFn, timeoutMs = 100) {
    return new Promise((resolve, reject) => {
        let settled = false;
        let timer = null;
        function cleanup() {
            clearTimeout(timer);
            chrome.tabs.onUpdated.removeListener(onUpdatedListener);
            chrome.webNavigation.onCompleted.removeListener(onNavCompleted);
        }
        function finish() {
            if (!settled) { settled = true; cleanup(); resolve(); }
        }
        function onUpdatedListener(updatedTabId, changeInfo) {
            if (updatedTabId === tabId && changeInfo.status === 'complete') finish();
        }
        function onNavCompleted(details) {
            if (details.tabId === tabId && details.frameId === 0) finish();
        }
        chrome.tabs.onUpdated.addListener(onUpdatedListener);
        chrome.webNavigation.onCompleted.addListener(onNavCompleted);
        timer = setTimeout(finish, timeoutMs);

        triggerActionFn().then((actionResult) => {
            if (actionResult && (actionResult.navigated || actionResult.domMutated)) finish();
        }).catch((err) => {
            const msg = err?.message || '';
            if (msg.includes('back/forward cache') || msg.includes('message channel is closed') || msg.includes('message port closed')) return;
            cleanup();
            reject(err);
        });
    });
}

async function sendTabMessage(tabId, message) {
    return new Promise((resolve, reject) => {
        chrome.tabs.sendMessage(tabId, message, (response) => {
            if (chrome.runtime.lastError) {
                const errMsg = chrome.runtime.lastError.message || '';
                if (errMsg.includes('back/forward cache') || errMsg.includes('message channel is closed') || errMsg.includes('message port closed')) {
                    return resolve({ navigated: true, advanced: true, success: true });
                }
                return reject(new Error(errMsg));
            }
            resolve(response);
        });
    });
}

async function findPlatformByHostname(hostname) {
    const cleanHost = hostname.replace(/^www\./, '').toLowerCase();
    const all = await db.platforms_dict.toArray();
    return all.find((p) => cleanHost === p.code || cleanHost.endsWith('.' + p.code)) || null;
}

async function getSelectorRowsForHostname(hostname) {
    const activeList = await db.selectors.where('is_active').equals(1).toArray();
    return activeList.filter((item) => item.url_pattern && hostname.includes(item.url_pattern));
}

function rowsToSelectorMap(matching) {
    const map = {
        [ELEMENT_TYPES.CONTAINER]: 'container',
        [ELEMENT_TYPES.TITLE]: 'title',
        [ELEMENT_TYPES.LINK]: 'link',
        [ELEMENT_TYPES.SEARCH_INPUT]: 'searchInput',
        [ELEMENT_TYPES.SEARCH_BUTTON]: 'searchButton',
        [ELEMENT_TYPES.PAGINATION]: 'pagination',
        [ELEMENT_TYPES.DESCRIPTION]: 'description',
        [ELEMENT_TYPES.COMPANY]: 'company',
    };
    const result = {};
    for (const item of matching) {
        const key = map[item.element_type_id];
        if (key && !result[key]) result[key] = item.selector_string;
    }
    return Object.keys(result).length > 0 ? result : null;
}

async function getSelectorsForHostname(hostname) {
    return rowsToSelectorMap(await getSelectorRowsForHostname(hostname));
}

async function saveSpecificSelector(platformId, hostname, elementTypeId, selectorString, source = 'manual') {
    const taskId = taskForElementType(elementTypeId);
    const trimmed = (selectorString || '').trim();
    const existing = (await db.selectors.where('[platform_id+task_id+element_type_id]')
        .equals([platformId, taskId, elementTypeId]).toArray())
        .find((s) => (s.url_pattern ?? null) === hostname);

    if (!trimmed) {
        if (existing) {
            await db.selectors.update(existing.id, { is_active: 0, updated_at: nowIso() });
        }
        return;
    }

    if (existing) {
        await db.selectors.update(existing.id, {
            previous_selector_string: existing.selector_string,
            previous_version: existing.version,
            selector_string: trimmed,
            version: existing.version + 1,
            source,
            is_active: 1,
            updated_at: nowIso(),
        });
    } else {
        await db.selectors.add({
            id: newId(),
            platform_id: platformId,
            task_id: taskId,
            element_type_id: elementTypeId,
            url_pattern: hostname,
            selector_kind: /^\s*(\/|\(|\.\/)/.test(trimmed) ? 'xpath' : 'css',
            selector_string: trimmed,
            version: 1,
            source,
            is_active: 1,
            validation_failures: 0,
            updated_at: nowIso(),
        });
    }
}

async function cacheHeuristicSelectors(platformId, hostname, g) {
    if (!platformId || !g) return;
    const mapping = [
        [ELEMENT_TYPES.CONTAINER, g.container],
        [ELEMENT_TYPES.TITLE, g.title],
        [ELEMENT_TYPES.LINK, g.link],
        [ELEMENT_TYPES.SEARCH_INPUT, g.searchInput],
        [ELEMENT_TYPES.PAGINATION, g.pagination],
        [ELEMENT_TYPES.DESCRIPTION, g.description],
    ];
    for (const [type, val] of mapping) {
        if (val) await saveSpecificSelector(platformId, hostname, type, val, 'heuristic');
    }
}

async function autoFixPlatformSelectors(platformId, hostname, url) {
    let tab = null;
    try {
        tab = await chrome.tabs.create({ url, active: false });
        await waitForTabLoad(tab.id);
        const guessRes = await sendTabMessage(tab.id, { action: 'auto_guess_selectors_internal' });
        if (guessRes && guessRes.success && guessRes.selectors) {
            await cacheHeuristicSelectors(platformId, hostname, guessRes.selectors);
            return { success: true };
        }
        return { success: false, error: 'Could not automatically determine selectors.' };
    } catch (err) {
        return { success: false, error: err.message };
    } finally {
        if (tab?.id) chrome.tabs.remove(tab.id).catch(() => {});
    }
}

async function resolveWorkingSelectors(tabId, hostname, platformId) {
    let rows = await getSelectorRowsForHostname(hostname);
    let selectors = rowsToSelectorMap(rows);

    if (selectors?.container && selectors?.title && selectors?.link) {
        try {
            const verifyRes = await sendTabMessage(tabId, { action: 'validate_selectors', selectors });
            if (verifyRes?.isValid) return selectors;

            let rolledBackAny = false;
            for (const r of rows) {
                if (r.previous_selector_string && await rollbackSelector(r.id)) {
                    rolledBackAny = true;
                }
            }
            if (rolledBackAny) {
                selectors = await getSelectorsForHostname(hostname);
                if (selectors?.container && selectors?.title && selectors?.link) {
                    const recheck = await sendTabMessage(tabId, { action: 'validate_selectors', selectors });
                    if (recheck?.isValid) return selectors;
                }
            }
        } catch {}
    }

    try {
        const guessRes = await sendTabMessage(tabId, { action: 'auto_guess_selectors_internal' });
        if (guessRes?.success && guessRes.selectors) {
            const check = await sendTabMessage(tabId, { action: 'validate_selectors', selectors: guessRes.selectors });
            if (check?.isValid) {
                await cacheHeuristicSelectors(platformId, hostname, guessRes.selectors);
                return guessRes.selectors;
            }
        }
    } catch {}

    return selectors || {
        container: '[data-testid*="job" i], article, li, div[class*="job" i], div[class*="card" i]',
        title: 'h2, h3, a[class*="title" i], [class*="jobTitle" i], [data-testid*="title" i]',
        link: 'a[href*="job"], a[href*="career"], a',
    };
}

function matchesFilters(text, keywords, locations) {
    const hay = (text || '').toLowerCase();
    const kwOk = !keywords.length || keywords.some((k) => hay.includes(k.toLowerCase()));
    const locOk = !locations.length || locations.some((l) => hay.includes(l.toLowerCase()));
    return kwOk && locOk;
}

// Local-only persistence + optional event push to open PWA tabs (no autonomous server push)
async function persistVacanciesLocally(hostname, vacancies, { source = 'auto', notify = true } = {}) {
    const platform = await findPlatformByHostname(hostname);
    for (const item of vacancies) {
        const hasDesc = Boolean(item.description && item.description.trim().length > 0);
        let company_id = null;
        if (item.companyName && item.companyName.trim()) {
            company_id = await getOrCreateByName('companies_dict', item.companyName.trim().slice(0, 255));
        }
        const payload = {
            platform_id: platform ? platform.id : null,
            source_host: platform ? null : hostname,
            full_position_name: item.fullPositionName || 'Untitled Position',
            url: item.url,
            description: hasDesc ? item.description.trim() : null,
            status: hasDesc ? 'complete' : 'new',
        };
        if (company_id) payload.company_id = company_id;
        if (item.postedAt) payload.posted_at = item.postedAt;
        await saveVacancy(payload, { source });
    }
    if (notify) {
        await notifyPwaTabsDataUpdated({ reason: 'vacancies_grabbed' });
    }
}

async function manualSyncRegistryFromServer() {
    const whitelistOk = await syncWhitelist();
    if (!whitelistOk) {
        throw new Error('Could not reach backend whitelist endpoint.');
    }
    const selectorsApplied = await syncRegistrySelectors();
    notifyPwaTabsDataUpdated();
    return { whitelistSynced: true, selectorsApplied };
}

async function manualPushVacanciesToServer() {
    if (await getSetting('private_use_only')) {
        return { pushed: 0, skipped: 0, privateUseOnly: true };
    }
    const all = await db.local_vacancies.toArray();
    let pushed = 0;
    let skipped = 0;
    for (const v of all) {
        const targetLevel = await allowedSyncLevel(v);
        if (targetLevel === 'none' || !v.platform_id || v.sync_level === targetLevel) {
            skipped++;
            continue;
        }
        const ok = await syncVacancyToServer(v);
        if (ok) pushed++;
        else skipped++;
    }
    if (pushed > 0) await notifyPwaTabsDataUpdated({ reason: 'vacancies_updated' });
    return { pushed, skipped, privateUseOnly: false };
}

async function calculateStorageWeight() {
    let totalBytes = 0;
    for (const table of [db.local_vacancies, db.platforms_dict, db.selectors, db.personal_data, db.resumes, db.cover_letters, db.match_results, db.automation_jobs, db.applications]) {
        try {
            totalBytes += new Blob([JSON.stringify(await table.toArray())]).size;
        } catch {}
    }
    const formatted = totalBytes > 1048576
        ? `${(totalBytes / 1048576).toFixed(2)} MB`
        : `${Math.max(1, Math.round(totalBytes / 1024))} KB`;
    return { bytes: totalBytes, formatted };
}

const randomDelay = (minMs = 0, maxMs = 5) =>
    new Promise((r) => setTimeout(r, minMs + Math.random() * (maxMs - minMs)));

async function runAutomationPipeline(config) {
    const {
        websites = [],
        roles = [],
        locations = [],
        keywords = [],
        paginationLimit,
        fieldsMode = 'all',
    } = config;

    const cleanRoles = toStringArray(roles);
    const cleanLocations = toStringArray(locations);
    const cleanKeywords = toStringArray(keywords);

    if (!cleanRoles.length) throw new Error('At least one target role is required.');
    if (!Number.isInteger(paginationLimit) || paginationLimit < 1) throw new Error('Page limit must be at least 1.');

    let tab = null;
    let tabId = null;
    let processedBoards = 0;
    const skippedHosts = [];

    try {
        tab = await chrome.tabs.create({ url: 'about:blank', active: false });
        tabId = tab.id;

        for (const targetUrl of websites) {
            if (!activeAutomationSession || activeAutomationSession.abort) break;
            const hostname = new URL(targetUrl).hostname;
            const platform = await findPlatformByHostname(hostname);

            if (!platform || platform.permission_status !== 'granted') {
                skippedHosts.push(hostname);
                chrome.runtime.sendMessage({
                    action: 'automation_skipped_board',
                    hostname,
                    message: `Skipped ${hostname}: board has not granted automated collection permission. Use "Save Current Vacancy" on open tabs instead.`,
                }).catch(() => {});
                continue;
            }

            processedBoards++;
            await chrome.tabs.update(tabId, { url: targetUrl });
            await waitForTabLoad(tabId);
            const collected = [];

            for (const role of cleanRoles) {
                if (!activeAutomationSession || activeAutomationSession.abort) break;
                const existingSelectors = await getSelectorsForHostname(hostname);
                await waitForNavigationOrDomChange(tabId, () =>
                    sendTabMessage(tabId, { action: 'execute_search_input', role, selectors: existingSelectors || {} })
                );
                await waitForTabLoad(tabId);

                const workingSelectors = await resolveWorkingSelectors(tabId, hostname, platform.id);
                let pagesProcessed = 0;
                while (pagesProcessed < paginationLimit) {
                    if (!activeAutomationSession || activeAutomationSession.abort) break;
                    const parseRes = await sendTabMessage(tabId, { action: 'extract_listing_vacancies', selectors: workingSelectors });
                    for (const v of parseRes?.vacancies || []) {
                        if (!collected.some((cv) => cv.url === v.url)) collected.push(v);
                    }
                    pagesProcessed++;
                    if (pagesProcessed >= paginationLimit) break;

                    let pageOut = null;
                    await waitForNavigationOrDomChange(tabId, async () => {
                        pageOut = await sendTabMessage(tabId, { action: 'advance_pagination', selectors: workingSelectors });
                        return pageOut;
                    });
                    await waitForTabLoad(tabId);
                    if (!pageOut?.advanced && !pageOut?.navigated) break;
                }
            }

            if (collected.length > 0) {
                if (fieldsMode === 'all') {
                    const hostSelectors = await getSelectorsForHostname(hostname);
                    const detailSel = hostSelectors?.description;
                    const companySel = hostSelectors?.company;
                    for (const vacancy of collected) {
                        if (!activeAutomationSession || activeAutomationSession.abort) break;
                        await randomDelay(1500, 3500);
                        try {
                            await chrome.tabs.update(tabId, { url: vacancy.url });
                            await waitForTabLoad(tabId);
                            const detailRes = await sendTabMessage(tabId, {
                                    action: 'extract_detail_description',
                                    descriptionSelector: detailSel,
                                    companySelector: companySel,
                            });
                            if (detailRes?.description) vacancy.description = detailRes.description;
                            if (detailRes?.companyName && !vacancy.companyName) vacancy.companyName = detailRes.companyName;
                            if (detailRes?.postedAt && !vacancy.postedAt) vacancy.postedAt = detailRes.postedAt;
                        } catch { vacancy.description = ''; }

                        const fullText = `${vacancy.fullPositionName || ''} ${vacancy.cardText || ''} ${vacancy.description || ''}`;
                        if (!matchesFilters(fullText, cleanKeywords, cleanLocations)) continue;
                        await persistVacanciesLocally(hostname, [vacancy], { source: 'auto', notify: false });
                    }
                } else {
                    const filtered = collected.filter((v) =>
                        matchesFilters(`${v.fullPositionName || ''} ${v.cardText || ''}`, cleanKeywords, cleanLocations)
                    );
                    await persistVacanciesLocally(hostname, filtered, { source: 'auto', notify: false });
                }
            }
        }

        const wasAborted = Boolean(activeAutomationSession?.abort);
        const completionMessage = processedBoards === 0 && skippedHosts.length > 0
            ? `Skipped ${skippedHosts.join(', ')}: no automated permission granted. Use "Save Current Vacancy" on open tabs.`
            : skippedHosts.length > 0
                ? `Completed permitted boards (skipped ${skippedHosts.join(', ')}).`
                : 'Automation completed successfully.';

        chrome.runtime.sendMessage({ action: 'automation_completed', message: completionMessage }).catch(() => {});
        if (!wasAborted) {
            await notifyPwaTabsDataUpdated({ reason: 'vacancies_grabbed' });
        }
    } finally {
        if (tabId) chrome.tabs.remove(tabId).catch(() => {});
        activeAutomationSession = null;
    }
}

async function hydrateProfile(profileRow) {
    const pData = await db.personal_data.where('profile_id').equals(profileRow.id).first();
    const resume = await db.resumes.where('profile_id').equals(profileRow.id).first();
    const prefs = await db.search_preferences.where('profile_id').equals(profileRow.id).first();
    const skillRows = resume?.skill_ids?.length ? await db.skills.bulkGet(resume.skill_ids) : [];
    const links = pData ? [pData.github, pData.linkedin, pData.website].filter(Boolean).join(', ') : '';

    return {
        profile_id: profileRow.id,
        profile_name: profileRow.name,
        is_default: profileRow.is_default,
        first_name: pData?.first_name || '',
        last_name: pData?.last_name || '',
        email: pData?.email || '',
        phone: pData?.phone || '',
        location: pData?.location || '',
        github: pData?.github || null,
        linkedin: pData?.linkedin || null,
        website: pData?.website || null,
        telegram: pData?.telegram || null,
        education: pData?.education || null,
        links,
        headline: resume?.title || '',
        skills: skillRows.filter(Boolean).map((s) => s.name).join(', '),
        roles: (prefs?.roles || []).join(', '),
        locations: (prefs?.locations || []).join(', '),
        keywords: (prefs?.keywords || []).join(', '),
    };
}

async function listHydratedProfiles() {
    await ensureDefaultProfile();
    const profiles = await db.user_profiles.toArray();
    return Promise.all(profiles.map(hydrateProfile));
}

async function saveProfileRecord(incoming) {
    const now = nowIso();
    let profileId = incoming.profile_id || null;

    if (profileId) {
        const existingProf = await db.user_profiles.get(profileId);
        if (!existingProf) {
            await db.user_profiles.add({
                id: profileId,
                name: incoming.profile_name?.trim() || `${incoming.first_name || 'Profile'} ${incoming.last_name || ''}`.trim(),
                is_default: incoming.is_default ? 1 : 0,
                created_at: now,
                updated_at: now,
            });
        } else if (incoming.profile_name) {
            await db.user_profiles.update(profileId, { name: incoming.profile_name.trim(), updated_at: now });
        }
    } else if (incoming.create_new) {
        profileId = newId();
        await db.user_profiles.add({
            id: profileId,
            name: incoming.profile_name?.trim() || `${incoming.first_name || 'New'} ${incoming.last_name || 'Profile'}`.trim(),
            is_default: incoming.is_default ? 1 : 0,
            created_at: now,
            updated_at: now,
        });
    } else {
        const def = await ensureDefaultProfile();
        profileId = def.id;
        if (incoming.profile_name) {
            await db.user_profiles.update(profileId, { name: incoming.profile_name.trim(), updated_at: now });
        }
    }

    if (incoming.is_default === 1 || incoming.is_default === true) {
        await setDefaultProfile(profileId);
    }

    const parsedLinks = incoming.links !== undefined
        ? parseLinks(incoming.links)
        : {
            github: incoming.github?.trim() || null,
            linkedin: incoming.linkedin?.trim() || null,
            website: incoming.website?.trim() || null,
        };

    const cleanPersonal = {
        first_name: incoming.first_name?.trim() || '',
        last_name: incoming.last_name?.trim() || '',
        email: incoming.email?.trim() || '',
        phone: incoming.phone?.trim() || null,
        location: incoming.location?.trim() || null,
        website: parsedLinks.website,
        github: parsedLinks.github,
        linkedin: parsedLinks.linkedin,
        telegram: incoming.telegram?.trim() || null,
        education: incoming.education?.trim() || null,
        updated_at: now,
    };

    const existingPersonal = await db.personal_data.where('profile_id').equals(profileId).first();
    if (existingPersonal) {
        await db.personal_data.update(existingPersonal.id, cleanPersonal);
    } else {
        await db.personal_data.add({ id: newId(), profile_id: profileId, ...cleanPersonal, created_at: now });
    }

    if (incoming.headline !== undefined || incoming.skills !== undefined) {
        const skillNames = [...new Set((incoming.skills || '').split(',').map((s) => s.trim()).filter(Boolean))];
        const skillIds = [];
        for (const name of skillNames) {
            skillIds.push(await getOrCreateByName('skills', name));
        }
        const headline = incoming.headline?.trim() || 'Default Resume';
        const plainText = `${headline}\nSkills: ${skillNames.join(', ')}`;
        const existingResume = await db.resumes.where('profile_id').equals(profileId).first();
        if (existingResume) {
            await db.resumes.update(existingResume.id, { title: headline, plain_text: plainText, skill_ids: skillIds, updated_at: now });
        } else {
            await db.resumes.add({ id: newId(), profile_id: profileId, title: headline, plain_text: plainText, skill_ids: skillIds, created_at: now, updated_at: now });
        }
    }

    if (incoming.roles !== undefined || incoming.locations !== undefined || incoming.keywords !== undefined) {
        const rolesArr = toStringArray(incoming.roles);
        const locsArr = toStringArray(incoming.locations);
        const kwArr = toStringArray(incoming.keywords);
        const existingPrefs = await db.search_preferences.where('profile_id').equals(profileId).first();
        if (rolesArr.length > 0) {
            if (existingPrefs) {
                await db.search_preferences.update(existingPrefs.id, {
                    roles: rolesArr,
                    locations: locsArr,
                    keywords: kwArr,
                    updated_at: now,
                });
            } else {
                await db.search_preferences.add({
                    id: newId(), profile_id: profileId, roles: rolesArr,
                    locations: locsArr, keywords: kwArr, urls: [], platform_ids: [], page_limit: 2, updated_at: now,
                });
            }
        } else if (existingPrefs) {
            await db.search_preferences.delete(existingPrefs.id);
        }
    }

    const row = await db.user_profiles.get(profileId);
    return hydrateProfile(row);
}

async function listHydratedResumes(profileId = null) {
    const rows = profileId
        ? await db.resumes.where('profile_id').equals(profileId).toArray()
        : await db.resumes.toArray();
    rows.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));

    const out = [];
    for (const r of rows) {
        const skillRows = r.skill_ids?.length ? await db.skills.bulkGet(r.skill_ids) : [];
        const file_data_b64 = r.file_data ? await blobToBase64(r.file_data) : null;
        const { file_data, ...rest } = r;
        out.push({
            ...rest,
            skills: skillRows.filter(Boolean).map((s) => s.name),
            file_data_b64,
        });
    }
    return out;
}

async function saveResumeRecord(incoming) {
    const now = nowIso();
    const skillNames = [...new Set(toStringArray(incoming.skills))];
    const skillIds = [];
    for (const name of skillNames) {
        skillIds.push(await getOrCreateByName('skills', name));
    }
    const existing = incoming.id ? await db.resumes.get(incoming.id) : null;
    const title = (incoming.title || '').trim();
    const summary = (incoming.summary || '').trim() || null;
    const plain_text = (incoming.plain_text || '').trim()
        || [title, summary, skillNames.length ? `Skills: ${skillNames.join(', ')}` : ''].filter(Boolean).join('\n\n');

    let file_data = existing?.file_data ?? null;
    let file_name = incoming.file_name !== undefined ? (incoming.file_name || null) : (existing?.file_name ?? null);
    let mime_type = incoming.mime_type !== undefined ? (incoming.mime_type || null) : (existing?.mime_type ?? null);

    if (incoming.clear_file) {
        file_data = null;
        file_name = null;
        mime_type = null;
    } else if (incoming.file_data_b64) {
        file_data = base64ToBlob(incoming.file_data_b64, mime_type || 'application/octet-stream');
    }

    const record = {
        id: existing?.id || incoming.id || newId(),
        profile_id: incoming.profile_id,
        title,
        summary,
        plain_text,
        skill_ids: skillIds,
        file_name,
        mime_type,
        file_data,
        created_at: existing?.created_at || now,
        updated_at: now,
    };
    if (!record.file_data) delete record.file_data;
    await db.resumes.put(record);

    const file_data_b64 = record.file_data ? await blobToBase64(record.file_data) : null;
    const { file_data: _ignored, ...rest } = record;
    return { ...rest, skills: skillNames, file_data_b64 };
}

function sanitizeAiConfigMetadata(cfg) {
    return {
        id: cfg.id,
        provider_name: cfg.provider_name,
        api_endpoint: cfg.api_endpoint || null,
        model_name: cfg.model_name,
        is_active: cfg.is_active,
        has_api_key: Boolean(cfg.api_key_enc),
        created_at: cfg.created_at,
        updated_at: cfg.updated_at,
    };
}

async function listAiConfigMetadata() {
    const rows = await db.ai_configurations.toArray();
    rows.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
    return rows.map(sanitizeAiConfigMetadata);
}

async function readAllSettings() {
    const out = {};
    for (const k of SETTING_KEYS) {
        out[k] = await getSetting(k);
    }
    return out;
}

async function saveJobRecord(incoming) {
    const jobData = { ...incoming };
    if (!jobData.id) {
        jobData.id = newId();
        jobData.created_at = nowIso();
        jobData.status = jobData.status || 'ready';
        await db.automation_jobs.add(jobData);
    } else {
        const existing = await db.automation_jobs.get(jobData.id);
        jobData.created_at = existing?.created_at || jobData.created_at || nowIso();
        jobData.status = jobData.status || existing?.status || 'ready';
        await db.automation_jobs.put(jobData);
    }
    return jobData;
}

async function getFormSelectorsForUrl(targetUrl) {
    let hostname = '';
    try {
        hostname = new URL(targetUrl).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
        return {};
    }
    const platform = await findPlatformByHostname(hostname);
    const elementTypes = await db.selector_element_types_dict.toArray();
    const codeByElId = new Map(elementTypes.map((e) => [e.id, e.code]));
    const activeFormSelectors = (await db.selectors.where('is_active').equals(1).toArray())
    .filter((s) => s.task_id === TASK_IDS.FORM);

    const out = {};
    for (const s of activeFormSelectors) {
        const matchesHost = s.url_pattern && hostname.includes(s.url_pattern.toLowerCase());
        const matchesPlatform = platform && s.platform_id === platform.id;
        if (!matchesHost && !matchesPlatform) continue;
        const code = codeByElId.get(s.element_type_id);
        if (code && !out[code]) out[code] = s.selector_string;
    }
    return out;
}

async function focusTabAndWindow(tab) {
    if (!tab?.id) return;
    await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
    if (tab.windowId != null && chrome.windows?.update) {
        await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
    }
}

async function findOrOpenApplicationTab(vacancyUrl, preferredTabId = null) {
    if (preferredTabId) {
        try {
            const existing = await chrome.tabs.get(preferredTabId);
            if (existing?.id) {
                await focusTabAndWindow(existing);
                await waitForTabLoad(existing.id);
                return existing;
            }
        } catch {}
    }

    const baseTarget = vacancyUrl.split('#')[0];
    const openTabs = await chrome.tabs.query({});
    const match = openTabs.find((t) => t.url && t.url.split('#')[0] === baseTarget);
    if (match?.id) {
        await focusTabAndWindow(match);
        await waitForTabLoad(match.id);
        return match;
    }

    const created = await chrome.tabs.create({ url: vacancyUrl, active: true });
    await focusTabAndWindow(created);
    await waitForTabLoad(created.id);
    return created;
}

async function recordSubmittedApplication({
        profile_id,
        vacancy_id,
        resume_id = null,
        cover_letter_id = null,
        match_score = null,
        status = 'Applied',
        notes = undefined,
}) {
    const profId = profile_id || (await ensureDefaultProfile()).id;
    const cleanScore = match_score != null ? Math.round(Math.min(100, Math.max(0, Number(match_score) || 0))) : null;
    const existing = await db.applications.where('[profile_id+vacancy_id]').equals([profId, vacancy_id]).first();

    let appId;
    if (existing) {
        const now = nowIso();
        await db.applications.update(existing.id, {
                resume_id: resume_id ?? existing.resume_id ?? null,
                cover_letter_id: cover_letter_id ?? existing.cover_letter_id ?? null,
                match_score: cleanScore ?? existing.match_score ?? null,
                status: status || existing.status || 'Applied',
                status_changed_at: now,
                ...(notes !== undefined ? { notes: notes || null } : {}),
        });
        appId = existing.id;
    } else {
        appId = await createApplication({
                profile_id: profId,
                vacancy_id,
                resume_id,
                cover_letter_id,
                match_score: cleanScore,
        });
        if (status && status !== 'Applied') {
            await setApplicationStatus(appId, status);
        }
        if (notes !== undefined) {
            await db.applications.update(appId, { notes: notes || null });
        }
    }

    notifyPwaTabsDataUpdated();
    return db.applications.get(appId);
}

async function prepareApplicationAutofill(req) {
    const vacancyUrl = req.vacancyUrl || (req.vacancyId ? (await db.local_vacancies.get(req.vacancyId))?.url : null);
    if (!isSafeHttpUrl(vacancyUrl)) {
        throw new Error('A valid http(s) vacancy URL is required.');
    }

    const profileRow = req.profileId ? await db.user_profiles.get(req.profileId) : await ensureDefaultProfile();
    const profileId = profileRow?.id || (await ensureDefaultProfile()).id;
    const dbPersonal = await db.personal_data.where('profile_id').equals(profileId).first();
    const incomingProfile = req.profile || {};
    const parsedLinks = incomingProfile.links ? parseLinks(incomingProfile.links) : {};

    const mergedProfile = {
        first_name: incomingProfile.first_name ?? dbPersonal?.first_name ?? '',
        last_name: incomingProfile.last_name ?? dbPersonal?.last_name ?? '',
        email: incomingProfile.email ?? dbPersonal?.email ?? '',
        phone: incomingProfile.phone ?? dbPersonal?.phone ?? '',
        location: incomingProfile.location ?? dbPersonal?.location ?? '',
        website: incomingProfile.website ?? parsedLinks.website ?? dbPersonal?.website ?? '',
        github: incomingProfile.github ?? parsedLinks.github ?? dbPersonal?.github ?? '',
        linkedin: incomingProfile.linkedin ?? parsedLinks.linkedin ?? dbPersonal?.linkedin ?? '',
        telegram: incomingProfile.telegram ?? dbPersonal?.telegram ?? '',
    };

    const mode = req.submissionMode || (await getSetting('submission_mode')) || 'semi_automated';
    const tab = await findOrOpenApplicationTab(vacancyUrl, req.tabId || null);

    const context = {
        profile_id: profileId,
        vacancy_id: req.vacancyId || null,
        resume_id: req.resumeId || null,
        cover_letter_id: req.coverLetterId || null,
        match_score: req.matchScore != null ? Math.round(Number(req.matchScore)) : null,
    };
    pendingAutofillContexts.set(tab.id, context);

    if (mode === 'manual') {
        return {
            tabId: tab.id,
            mode: 'manual',
            captchaDetected: false,
            filled: [],
            unmapped: [],
        };
    }

    let resumeFile = null;
    if (req.resumeId) {
        const resumeRow = await db.resumes.get(req.resumeId);
        if (resumeRow?.file_data) {
            const fileDataB64 = await blobToBase64(resumeRow.file_data);
            if (fileDataB64) {
                resumeFile = {
                    fileName: resumeRow.file_name || 'resume.pdf',
                    mimeType: resumeRow.mime_type || 'application/pdf',
                    fileDataB64,
                };
            }
        }
    }

    const selectors = await getFormSelectorsForUrl(vacancyUrl);
    const payload = {
        action: 'autofill_application_form',
        profile: mergedProfile,
        coverLetter: req.coverLetter || '',
        resumeFile,
        selectors,
        submissionMode: mode,
        context,
    };

    let res;
    try {
        res = await sendTabMessage(tab.id, payload);
    } catch {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
        res = await sendTabMessage(tab.id, payload);
    }

    if (res?.captchaDetected) {
        await focusTabAndWindow(tab);
        return {
            tabId: tab.id,
            mode,
            captchaDetected: true,
            filled: res.filled || [],
            unmapped: res.unmapped || [],
            error: res.error || 'Captcha detected; user action required.',
        };
    }

    return {
        tabId: tab.id,
        mode,
        captchaDetected: false,
        filled: res?.filled || [],
        unmapped: res?.unmapped || [],
    };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === 'get_background_status') {
        Promise.all([calculateStorageWeight(), getSetting('private_use_only')])
            .then(([w, priv]) => sendResponse({
                success: true,
                isRunning: Boolean(activeAutomationSession),
                activeJobTitle: activeAutomationSession?.config?.jobTitle || null,
                storageWeight: w.formatted,
                storageBytes: w.bytes,
                privateUseOnly: Boolean(priv),
            })).catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'get_storage_weight') {
        calculateStorageWeight().then((w) => sendResponse({ success: true, weight: w.formatted, bytes: w.bytes }))
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'manual_sync_registry') {
        manualSyncRegistryFromServer()
            .then((res) => sendResponse({ success: true, ...res }))
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'manual_push_vacancies') {
        manualPushVacanciesToServer()
            .then((res) => sendResponse({ success: true, ...res }))
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'get_jobs') {
        db.automation_jobs.toArray().then((jobs) => sendResponse({ success: true, jobs }))
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'save_job') {
        saveJobRecord(request.job).then((job) => sendResponse({ success: true, job }))
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'delete_job') {
        db.automation_jobs.delete(request.id).then(() => sendResponse({ success: true }))
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'update_specific_selector') {
        saveSpecificSelector(request.platformId, request.hostname, request.elementTypeId, request.selectorString)
            .then(() => sendResponse({ success: true }))
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'auto_fix_platform_selectors') {
        autoFixPlatformSelectors(request.platformId, request.hostname, request.url)
            .then((res) => sendResponse(res))
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'share_platform_selectors') {
        (async () => {
            const rows = (await db.selectors.where('is_active').equals(1).toArray())
                .filter((s) => s.platform_id === request.platformId && s.selector_string?.trim());
            if (!rows.length) {
                return sendResponse({ success: false, error: 'No active selectors configured for this platform.' });
            }
            let submittedCount = 0;
            for (const s of rows) {
                await submitSelectorProposal({
                    platformId: s.platform_id,
                    taskId: s.task_id,
                    elementTypeId: s.element_type_id,
                    urlPattern: s.url_pattern || null,
                    kind: s.selector_kind || 'css',
                    selectorString: s.selector_string,
                });
                submittedCount++;
            }
            sendResponse({ success: true, submittedCount });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'save_current_vacancy') {
        (async () => {
            const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!activeTab?.id || !activeTab.url?.startsWith('http')) {
                return sendResponse({ success: false, error: 'Open a job posting page first.' });
            }
            const hostname = new URL(activeTab.url).hostname;
            const hostSelectors = await getSelectorsForHostname(hostname);
            const detail = await sendTabMessage(activeTab.id, {
                    action: 'extract_detail_description',
                    descriptionSelector: hostSelectors?.description,
                    companySelector: hostSelectors?.company,
            });
            await persistVacanciesLocally(hostname, [{
                        fullPositionName: request.title || activeTab.title || 'Saved Vacancy',
                        url: activeTab.url,
                        description: detail?.description || '',
                        companyName: detail?.companyName || null,
                        postedAt: detail?.postedAt || null,
                }], { source: 'manual' });
            sendResponse({ success: true });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'save_scraped_vacancies') {
        persistVacanciesLocally(request.hostname, request.vacancies || [], { source: 'manual' })
            .then(() => sendResponse({ success: true }))
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'start_automation_workflow') {
        if (activeAutomationSession) return sendResponse({ success: false, error: 'Automation workflow already running.' }), true;
        activeAutomationSession = { abort: false, config: request.config };
        runAutomationPipeline(request.config).catch((err) => {
            activeAutomationSession = null;
            chrome.runtime.sendMessage({ action: 'automation_failed', error: err.message }).catch(() => {});
        });
        sendResponse({ success: true });
        return true;
    }

    if (request.action === 'stop_automation_workflow') {
        if (activeAutomationSession) { activeAutomationSession.abort = true; activeAutomationSession = null; }
        sendResponse({ success: true });
        return true;
    }

    if (request.action === 'confirm_application_submission') {
        (async () => {
            const tabId = sender?.tab?.id;
            const storedCtx = tabId ? pendingAutofillContexts.get(tabId) : null;
            const ctx = { ...(storedCtx || {}), ...(request.context || {}) };
            if (!ctx.vacancy_id) {
                throw new Error('No vacancy associated with this autofill session.');
            }
            const application = await recordSubmittedApplication(ctx);
            if (tabId) pendingAutofillContexts.delete(tabId);
            sendResponse({ success: true, application });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }
});

chrome.runtime.onMessageExternal.addListener((request, sender, sendResponse) => {
    if (request.action === 'manual_sync_registry') {
        manualSyncRegistryFromServer()
            .then((data) => sendResponse({ status: 'success', data }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'manual_push_vacancies') {
        manualPushVacanciesToServer()
            .then((data) => sendResponse({ status: 'success', data }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_vacancies') {
        Promise.all([db.local_vacancies.toArray(), db.companies_dict.toArray()])
        .then(([vacancies, companies]) => {
                const companyById = new Map(companies.map((c) => [c.id, c.name]));
                let filtered = vacancies;
                if (request.role && request.role !== 'all') {
                    const targetRole = request.role.toLowerCase();
                    filtered = filtered.filter((v) => v.full_position_name?.toLowerCase().includes(targetRole));
                }
                if (request.dateRange && request.dateRange !== 'all') {
                    const days = request.dateRange === 'today' ? 1 : request.dateRange === '7days' ? 7 : 30;
                    const cutoff = Date.now() - days * 86400000;
                    filtered = filtered.filter((v) => {
                            const t = new Date(v.posted_at || v.created_at).getTime();
                            return !isNaN(t) && t >= cutoff;
                    });
                }
                const enriched = filtered.map((v) => {
                        const company_name = v.company_id ? (companyById.get(v.company_id) || null) : null;
                        if (request.fieldsMode === 'minimum') {
                            return {
                                id: v.id,
                                platform_id: v.platform_id || null,
                                source_host: v.source_host || null,
                                company_id: v.company_id || null,
                                company_name,
                                full_position_name: v.full_position_name,
                                url: v.url,
                                posted_at: v.posted_at || null,
                                status: 'new',
                                source: v.source || 'auto',
                                skill_ids: Array.isArray(v.skill_ids) ? v.skill_ids : [],
                                created_at: v.created_at,
                                updated_at: v.updated_at || v.created_at,
                                sync_level: v.sync_level || 'none',
                            };
                        }
                        return { ...v, company_name };
                });
                sendResponse({ status: 'success', data: enriched });
        }).catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'clear_vacancies') {
        (async () => {
            const rows = await db.local_vacancies.toArray();
            let cleared = 0;
            let skipped = 0;
            for (const r of rows) {
                try { await deleteVacancy(r.id); cleared++; } catch { skipped++; }
            }
            await notifyPwaTabsDataUpdated({ reason: 'vacancies_cleared' });
            sendResponse({ status: 'success', data: { cleared, skipped } });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_vacancy') {
        (async () => {
            const incoming = request.vacancy || {};
            let company_id = incoming.company_id ?? null;
            if (incoming.company_name !== undefined) {
                const cleanCo = String(incoming.company_name || '').trim().slice(0, 255);
                company_id = cleanCo ? await getOrCreateByName('companies_dict', cleanCo) : null;
            }
            let skill_ids = Array.isArray(incoming.skill_ids) ? [...new Set(incoming.skill_ids)] : [];
            if (Array.isArray(incoming.skills)) {
                skill_ids = [];
                for (const s of [...new Set(incoming.skills.map((x) => String(x).trim()).filter(Boolean))]) {
                    skill_ids.push(await getOrCreateByName('skills', s));
                }
            }
            const { company_name: _cn, skills: _sk, ...clean } = incoming;
            const id = await saveVacancy(
                { ...clean, company_id, skill_ids },
                { source: clean.source || 'manual' }
            );
            const saved = await db.local_vacancies.get(id);
            const company = saved?.company_id ? await db.companies_dict.get(saved.company_id) : null;
            sendResponse({ status: 'success', data: { ...saved, company_name: company?.name || null } });
            notifyPwaTabsDataUpdated({ reason: 'vacancies_updated' }).catch(() => {});
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'delete_vacancy') {
        (async () => {
            await deleteVacancy(request.id);
            sendResponse({ status: 'success' });
            notifyPwaTabsDataUpdated({ reason: 'vacancies_cleared' }).catch(() => {});
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_platforms') {
        db.platforms_dict.toArray()
            .then((rows) => sendResponse({ status: 'success', data: rows }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_settings') {
        readAllSettings()
            .then((data) => sendResponse({ status: 'success', data }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_settings') {
        (async () => {
            for (const [k, v] of Object.entries(request.settings || {})) {
                if (SETTING_KEYS.includes(k)) await setSetting(k, v);
            }
            sendResponse({ status: 'success', data: await readAllSettings() });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_jobs') {
        db.automation_jobs.toArray()
            .then((rows) => sendResponse({ status: 'success', data: rows }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_job') {
        saveJobRecord(request.job)
            .then((job) => sendResponse({ status: 'success', data: job }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'delete_job') {
        db.automation_jobs.delete(request.id)
            .then(() => sendResponse({ status: 'success' }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_profiles') {
        listHydratedProfiles()
            .then((list) => sendResponse({ status: 'success', data: list }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_profile') {
        ensureDefaultProfile()
            .then(hydrateProfile)
            .then((p) => sendResponse({ status: 'success', data: p }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_profile') {
        saveProfileRecord(request.profile || {})
            .then((saved) => sendResponse({ status: 'success', data: saved }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'delete_profile') {
        (async () => {
            const count = await db.user_profiles.count();
            if (count <= 1) throw new Error('Cannot delete the only profile.');
            await deleteProfileCascade(request.profileId);
            await ensureDefaultProfile();
            sendResponse({ status: 'success' });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_resumes') {
        listHydratedResumes(request.profileId || null)
            .then((list) => sendResponse({ status: 'success', data: list }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_resume') {
        saveResumeRecord(request.resume || {})
            .then((saved) => sendResponse({ status: 'success', data: saved }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'delete_resume') {
        deleteResume(request.resumeId)
            .then(() => sendResponse({ status: 'success' }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_applications') {
        db.applications.toArray()
            .then((rows) => sendResponse({ status: 'success', data: rows }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'prepare_application_autofill') {
        prepareApplicationAutofill(request)
        .then((data) => sendResponse({ status: 'success', data }))
        .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'create_application') {
        recordSubmittedApplication({
                profile_id: request.profile_id,
                vacancy_id: request.vacancy_id,
                resume_id: request.resume_id || null,
                cover_letter_id: request.cover_letter_id || null,
                match_score: request.match_score ?? null,
                status: request.status || 'Applied',
                notes: request.notes,
        })
        .then((created) => sendResponse({ status: 'success', data: created }))
        .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'update_application') {
        (async () => {
            if (request.status) {
                await setApplicationStatus(request.id, request.status);
            }
            if (request.notes !== undefined) {
                await db.applications.update(request.id, { notes: request.notes || null });
            }
            const updated = await db.applications.get(request.id);
            sendResponse({ status: 'success', data: updated });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_ai_configurations') {
        listAiConfigMetadata()
            .then((list) => sendResponse({ status: 'success', data: list }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_ai_configuration') {
        (async () => {
            const incoming = request.config || {};
            const existing = incoming.id ? await db.ai_configurations.get(incoming.id) : null;
            let savedId;
            if (existing && !incoming.api_key) {
                await db.ai_configurations.update(existing.id, {
                    provider_name: incoming.provider_name,
                    api_endpoint: incoming.api_endpoint || null,
                    model_name: incoming.model_name,
                    is_active: incoming.is_active ? 1 : 0,
                    updated_at: nowIso(),
                });
                savedId = existing.id;
            } else {
                savedId = await saveAiConfiguration({
                    id: incoming.id || undefined,
                    provider_name: incoming.provider_name,
                    api_endpoint: incoming.api_endpoint || null,
                    api_key: incoming.api_key || '',
                    model_name: incoming.model_name,
                    is_active: incoming.is_active ? 1 : 0,
                });
            }
            if (incoming.is_active) await setActiveAiConfiguration(savedId);
            sendResponse({ status: 'success', data: await listAiConfigMetadata() });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'set_active_ai_configuration') {
        setActiveAiConfiguration(request.id)
            .then(listAiConfigMetadata)
            .then((list) => sendResponse({ status: 'success', data: list }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'delete_ai_configuration') {
        deleteAiConfiguration(request.id)
            .then(listAiConfigMetadata)
            .then((list) => sendResponse({ status: 'success', data: list }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_ai_consent') {
        Promise.all([hasAiConsent(), getSetting('ai_consent_given_at'), getSetting('ai_consent_version')])
            .then(([consented, givenAt, version]) => sendResponse({ status: 'success', data: { consented, givenAt, version } }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'set_ai_consent') {
        recordAiConsent(request.version || '1.0')
            .then(() => sendResponse({ status: 'success', data: { consented: true } }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_match_results') {
        (async () => {
            const rows = request.vacancyId
                ? await db.match_results.where('vacancy_id').equals(request.vacancyId).toArray()
                : await db.match_results.toArray();
            sendResponse({ status: 'success', data: rows });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_match_result') {
        saveMatchResult(request.matchResult)
            .then((id) => db.match_results.get(id))
            .then((row) => sendResponse({ status: 'success', data: row }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_cover_letters') {
        (async () => {
            let rows = await db.cover_letters.toArray();
            if (request.profileId) rows = rows.filter((c) => c.profile_id === request.profileId);
            if (request.vacancyId) rows = rows.filter((c) => c.vacancy_id === request.vacancyId);
            const out = [];
            for (const c of rows) {
                const file_data_b64 = c.file_data ? await blobToBase64(c.file_data) : null;
                const { file_data, ...rest } = c;
                out.push({ ...rest, file_data_b64 });
            }
            sendResponse({ status: 'success', data: out });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_cover_letter') {
        (async () => {
            const incoming = request.coverLetter || {};
            let file_data;
            if (incoming.clear_file) {
                file_data = null;
            } else if (incoming.file_data_b64) {
                file_data = base64ToBlob(incoming.file_data_b64, incoming.mime_type || 'application/octet-stream');
            }
            const saved = await saveCoverLetter({
                ...incoming,
                ...(file_data !== undefined ? { file_data } : {}),
            });
            const file_data_b64 = saved.file_data ? await blobToBase64(saved.file_data) : null;
            const { file_data: _ignored, ...rest } = saved;
            sendResponse({ status: 'success', data: { ...rest, file_data_b64 } });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'ai_evaluate_match') {
        (async () => {
            const vacancy = await db.local_vacancies.get(request.vacancyId) || request.vacancy;
            const resume = await db.resumes.get(request.resumeId) || request.resume;
            if (!vacancy || !resume) throw new Error('Vacancy or resume not found.');
            const personalData = await db.personal_data.where('profile_id').equals(resume.profile_id).first();
            const result = await evaluateVacancyMatch(vacancy, resume, { personalData });
            sendResponse({ status: 'success', data: result });
        })().catch((err) => sendResponse({
            status: 'error',
            code: err.code || 'AI_ERROR',
            message: err.message,
        }));
        return true;
    }

    if (request.action === 'ai_generate_cover_letter') {
        (async () => {
            const vacancy = await db.local_vacancies.get(request.vacancyId) || request.vacancy;
            const resume = await db.resumes.get(request.resumeId) || request.resume;
            if (!vacancy || !resume) throw new Error('Vacancy or resume not found.');
            const personalData = await db.personal_data.where('profile_id').equals(resume.profile_id).first();
            const draft = await generateCoverLetter(vacancy, resume, {
                personalData,
                existingDraftId: request.existingDraftId || null,
                isDirty: false,
            });
            sendResponse({ status: 'success', data: draft });
        })().catch((err) => sendResponse({
            status: 'error',
            code: err.code || 'AI_ERROR',
            message: err.message,
        }));
        return true;
    }

    if (request.action === 'get_storage_weight') {
        calculateStorageWeight()
            .then((w) => sendResponse({ status: 'success', data: w }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    sendResponse({
        status: 'error',
        message: `Unsupported extension action "${request?.action || 'unknown'}". Rebuild and reload the AutoOffer extension at chrome://extensions.`,
    });
    return false;
});