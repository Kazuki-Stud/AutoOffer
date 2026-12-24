import { db } from './database/database.js';
import { migrateLegacySecrets, saveAiConfiguration } from './database/crypto.js';
import {
    addVacanciesToBlacklist,
    allowedSyncLevel,
    clearAiCallHistory,
    clearDraftApplications,
    clearVacancyBlacklist,
    createApplication,
    deleteAiConfiguration,
    deleteApplication,
    deleteProfileCascade,
    deleteResume,
    deleteVacanciesBulk,
    deleteVacancy,
    deleteCustomAnswer,
    ensureDefaultProfile,
    getCoverLetterForVacancy,
    getMatchResult,
    getOrCreateByName,
    getSetting,
    getVacancyFormMap,
    hasAiConsent,
    isUrlBlacklisted,
    listAiCallHistory,
    listCustomAnswers,
    newId,
    nowIso,
    recordAiConsent,
    removeBlacklistEntry,
    rollbackSelector,
    saveAiCallHistoryEntry,
    saveCoverLetter,
    saveMatchResult,
    saveSelectorManual,
    saveVacancy,
    saveVacancyFormMap,
    setActiveAiConfiguration,
    setApplicationStatus,
    setDefaultProfile,
    setSetting,
    SPEED_PRESET_TIMINGS,
    updateAiHistoryFeedback,
    upsertCustomAnswer,
} from './database/repository.js';
import { seedDatabase } from './database/seed.js';
import { SETTING_KEYS } from './database/validation.js';
import {
    ensureRegisteredDevice,
    submitSelectorProposal,
    syncRegistrySelectors,
    syncVacancyToServer,
    syncWhitelist,
} from './apiClient.js';
import { evaluateVacancyMatch, generateCoverLetter, repairSelectorsWithClientAi } from './aiClient.js';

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
const activeAutoApplyQueues = new Map();
let backgroundActivity = {
    state: 'idle',
    label: 'Idle',
    detail: '',
    updatedAt: null,
};

function setBackgroundActivity(state, label, detail = '') {
    backgroundActivity = {
        state: state || 'idle',
        label: label || 'Idle',
        detail: detail || '',
        updatedAt: nowIso(),
    };
    chrome.runtime.sendMessage({ action: 'background_status_changed', activity: backgroundActivity }).catch(() => {});
}

async function bootstrap() {
    await seedDatabase();
    await migrateLegacySecrets();
    // Ensure any legacy periodic server sync alarm is removed (manual server sync only)
    if (chrome.alarms?.clear) {
        chrome.alarms.clear('autooffer_registry_sync').catch(() => {});
    }
    await recoverAutoApplyJobs().catch(console.error);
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
    const savedIds = [];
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
        const savedId = await saveVacancy(payload, { source });
        if (savedId) savedIds.push(savedId);
    }
    if (notify) {
        await notifyPwaTabsDataUpdated({ reason: 'vacancies_grabbed' });
    }
    return savedIds;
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
    for (const table of [db.local_vacancies, db.platforms_dict, db.selectors, db.personal_data, db.resumes, db.cover_letters, db.match_results, db.automation_jobs, db.applications, db.autoapply_jobs, db.vacancy_blacklist]) {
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
        collectAndApply = false,
        autoapplyConfig = null,
        profileId = null,
        jobTitle = 'Automation Run',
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
    const collectedVacancyIds = [];

    try {
        setBackgroundActivity('running', 'Collecting', jobTitle || 'Searching job boards');
        tab = await chrome.tabs.create({ url: 'about:blank', active: false });
        tabId = tab.id;

        for (const targetUrl of websites) {
            if (!activeAutomationSession || activeAutomationSession.abort) break;
            const hostname = new URL(targetUrl).hostname;
            setBackgroundActivity('running', 'Collecting', hostname);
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
                        if (await isUrlBlacklisted(vacancy.url)) continue;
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
                        const savedIds = await persistVacanciesLocally(hostname, [vacancy], { source: 'auto', notify: false });
                        collectedVacancyIds.push(...savedIds);
                    }
                } else {
                    const filtered = collected.filter((v) =>
                        matchesFilters(`${v.fullPositionName || ''} ${v.cardText || ''}`, cleanKeywords, cleanLocations)
                    );
                    const savedIds = await persistVacanciesLocally(hostname, filtered, { source: 'auto', notify: false });
                    collectedVacancyIds.push(...savedIds);
                }
            }
        }

        const wasAborted = Boolean(activeAutomationSession?.abort);
        let completionMessage = processedBoards === 0 && skippedHosts.length > 0
            ? `Skipped ${skippedHosts.join(', ')}: no automated permission granted. Use "Save Current Vacancy" on open tabs.`
            : skippedHosts.length > 0
                ? `Completed permitted boards (skipped ${skippedHosts.join(', ')}).`
                : 'Automation completed successfully.';

        const uniqueCollected = [...new Set(collectedVacancyIds)];
        if (!wasAborted && collectAndApply && uniqueCollected.length > 0) {
            const prof = profileId ? await db.user_profiles.get(profileId) : await ensureDefaultProfile();
            const targetProfileId = prof?.id || (await ensureDefaultProfile()).id;
            const resumes = await db.resumes.where('profile_id').equals(targetProfileId).toArray();
            const savedJob = await saveAutoApplyJobRecord({
                title: `Collect & AutoApply: ${jobTitle}`.slice(0, 250),
                profile_id: targetProfileId,
                resume_id: autoapplyConfig?.resume_id || resumes[0]?.id || null,
                vacancy_ids: uniqueCollected,
                execution_mode: 'immediate',
                scheduled_at: null,
                field_fill_scope: autoapplyConfig?.field_fill_scope || 'all_possible',
                cover_letter_mode: autoapplyConfig?.cover_letter_mode || 'local_template',
                submission_mode: autoapplyConfig?.submission_mode || 'step_through',
                run_matcher: Boolean(autoapplyConfig?.run_matcher),
                skip_already_applied: autoapplyConfig?.skip_already_applied !== false,
                require_zero_unknown_fields: autoapplyConfig?.require_zero_unknown_fields !== false,
                timings: autoapplyConfig?.timings || null,
                draft_resolution: 'use_previous',
            });
            completionMessage = `Collected ${uniqueCollected.length} vacancies — starting AutoApply queue...`;
            runAutoApplyQueue(savedJob.id).catch(console.error);
        } else if (!wasAborted && collectAndApply) {
            completionMessage = 'Collection completed, but 0 eligible vacancies were collected for AutoApply.';
        }

        chrome.runtime.sendMessage({ action: 'automation_completed', message: completionMessage }).catch(() => {});
        if (!wasAborted) {
            await notifyPwaTabsDataUpdated({ reason: 'vacancies_grabbed' });
        }
    } finally {
        if (tabId) chrome.tabs.remove(tabId).catch(() => {});
        activeAutomationSession = null;
        if (activeAutoApplyQueues.size === 0) {
            setBackgroundActivity('idle', 'Idle', '');
        }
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
                status: status || 'Applied',
        });
        if (notes !== undefined) {
            await db.applications.update(appId, { notes: notes || null });
        }
    }

    notifyPwaTabsDataUpdated();
    return db.applications.get(appId);
}

// ---- AutoApply Queue, Scheduler & Event-Driven Orchestration ----------------
const APPLIED_STATUSES = new Set(['Applied', 'Screening', 'Interview', 'Offered']);

async function resolveTimingsForJob(job) {
    const preset = job?.timings?.preset || (await getSetting('autoapply_speed_preset')) || 'balanced';
    const presetVals = SPEED_PRESET_TIMINGS[preset];
    if (presetVals && preset !== 'custom' && !job?.timings?.custom) {
        return { preset, ...presetVals };
    }
    return {
        preset,
        fieldDelayMs: Number(job?.timings?.fieldDelayMs ?? (await getSetting('autoapply_field_delay_ms')) ?? 40),
        preSubmitDelayMs: Number(job?.timings?.preSubmitDelayMs ?? (await getSetting('autoapply_pre_submit_delay_ms')) ?? 150),
        nextVacancyDelayMs: Number(job?.timings?.nextVacancyDelayMs ?? (await getSetting('autoapply_next_vacancy_delay_ms')) ?? 400),
        pageTimeoutMs: Number(job?.timings?.pageTimeoutMs ?? (await getSetting('autoapply_page_timeout_ms')) ?? 12000),
    };
}

function buildLocalTemplateCoverLetter(vacancy, personalData, resume) {
    const fullName = `${personalData?.first_name || ''} ${personalData?.last_name || ''}`.trim() || 'Candidate';
    const summary = resume?.summary ? `${resume.summary}\n\n` : '';
    const title = vacancy?.full_position_name || 'this position';
    return [
        'Dear Hiring Team,',
        '',
        `I am excited to apply for the ${title} role. ${summary}With my hands-on experience aligned with your requirements, I am confident I can deliver strong value to your team.`,
        '',
        'Thank you for reviewing my application. I look forward to discussing how my background fits your needs.',
        '',
        'Sincerely,',
        fullName,
    ].join('\n');
}

async function saveAutoApplyJobRecord(incoming) {
    const ts = nowIso();
    const existing = incoming.id ? await db.autoapply_jobs.get(incoming.id) : null;
    const vacancyIds = [...new Set((incoming.vacancy_ids || []).filter(Boolean))];
    const prevItemsByVac = new Map((existing?.items || []).map((it) => [it.vacancy_id, it]));

    const items = vacancyIds.map((vid) => prevItemsByVac.get(vid) || {
        vacancy_id: vid,
        status: 'pending',
        current_step: null,
        failed_step: null,
        attention_reason: null,
        error: null,
        actually_filled: [],
        missing_required: [],
        unmapped_fields: [],
        fill_mismatches: [],
        updated_at: ts,
    });

    const executionMode = incoming.execution_mode === 'scheduled' ? 'scheduled' : 'immediate';
    let status = incoming.status || existing?.status || 'scheduled';
    if (!existing && executionMode === 'immediate') status = 'scheduled';

    const record = {
        id: existing?.id || incoming.id || newId(),
        title: String(incoming.title || `AutoApply (${vacancyIds.length} vacancies)`).trim().slice(0, 255),
        profile_id: incoming.profile_id || (await ensureDefaultProfile()).id,
        resume_id: incoming.resume_id || null,
        vacancy_ids: vacancyIds,
        execution_mode: executionMode,
        scheduled_at: executionMode === 'scheduled' ? (incoming.scheduled_at || null) : null,
        field_fill_scope: incoming.field_fill_scope === 'required_only' ? 'required_only' : 'all_possible',
        cover_letter_mode: ['generate_ai', 'local_template', 'none'].includes(incoming.cover_letter_mode)
            ? incoming.cover_letter_mode
            : 'local_template',
        submission_mode: incoming.submission_mode === 'auto_when_clean' ? 'auto_when_clean' : 'step_through',
        run_matcher: Boolean(incoming.run_matcher),
        skip_already_applied: incoming.skip_already_applied !== false,
        require_zero_unknown_fields: incoming.require_zero_unknown_fields !== false,
        draft_resolution: incoming.draft_resolution || 'use_previous',
        per_vacancy_resolution: incoming.per_vacancy_resolution || {},
        timings: incoming.timings || null,
        dedicated_tab_id: existing?.dedicated_tab_id ?? null,
        status,
        items,
        created_at: existing?.created_at || ts,
        updated_at: ts,
        started_at: existing?.started_at ?? null,
        completed_at: existing?.completed_at ?? null,
    };

    await db.autoapply_jobs.put(record);

    const alarmName = `autoapply_${record.id}`;
    if (chrome.alarms) {
        await chrome.alarms.clear(alarmName).catch(() => {});
        if (record.execution_mode === 'scheduled' && record.status === 'scheduled' && record.scheduled_at) {
            const whenMs = Date.parse(record.scheduled_at);
            if (!Number.isNaN(whenMs)) {
                chrome.alarms.create(alarmName, { when: Math.max(Date.now() + 1000, whenMs) });
            }
        }
    }

    await notifyPwaTabsDataUpdated({ reason: 'autoapply_updated' });
    return record;
}

async function broadcastAutoApplyState(job) {
    if (!job) return;
    chrome.runtime.sendMessage({ action: 'autoapply_progress', job }).catch(() => {});
    await notifyPwaTabsDataUpdated({ reason: 'autoapply_updated' });
}

async function updateAutoApplyItem(jobId, vacancyId, patch) {
    const job = await db.autoapply_jobs.get(jobId);
    if (!job) return null;
    const ts = nowIso();
    const items = (job.items || []).map((it) =>
        it.vacancy_id === vacancyId ? { ...it, ...patch, updated_at: ts } : it
    );
    await db.autoapply_jobs.update(jobId, { items, updated_at: ts });
    const updated = await db.autoapply_jobs.get(jobId);
    await broadcastAutoApplyState(updated);
    return updated;
}

function waitForTabNavigationComplete(tabId, timeoutMs = 12000, triggerNavigationFn = null) {
    return new Promise((resolve, reject) => {
        let settled = false;
        let sawLoadingOrNav = false;
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error(`Page navigation timed out after ${timeoutMs}ms.`));
        }, Math.max(2000, Number(timeoutMs) || 12000));

        function cleanup() {
            clearTimeout(timer);
            chrome.tabs.onUpdated.removeListener(onUpdated);
            chrome.webNavigation.onCompleted.removeListener(onNav);
        }

        function finish() {
            if (settled) return;
            settled = true;
            cleanup();
            resolve();
        }

        function onUpdated(id, info) {
            if (id !== tabId) return;
            if (info.status === 'loading') sawLoadingOrNav = true;
            if (info.status === 'complete' && sawLoadingOrNav) finish();
        }

        function onNav(details) {
            if (details.tabId === tabId && details.frameId === 0) {
                sawLoadingOrNav = true;
                finish();
            }
        }

        chrome.tabs.onUpdated.addListener(onUpdated);
        chrome.webNavigation.onCompleted.addListener(onNav);

        Promise.resolve(triggerNavigationFn ? triggerNavigationFn() : null)
            .then(() => {
                chrome.tabs.get(tabId, (tab) => {
                    if (chrome.runtime.lastError) {
                        settled = true;
                        cleanup();
                        reject(new Error(chrome.runtime.lastError.message));
                        return;
                    }
                    if (!triggerNavigationFn && tab && tab.status === 'complete' && tab.url && tab.url !== 'about:blank') {
                        finish();
                    }
                });
            })
            .catch((err) => {
                if (!settled) {
                    settled = true;
                    cleanup();
                    reject(err);
                }
            });
    });
}

async function ensureDedicatedAutoApplyTab(job, targetUrl, { active = true, timeoutMs = 12000 } = {}) {
    let tab = null;
    if (job.dedicated_tab_id) {
        try {
            tab = await chrome.tabs.get(job.dedicated_tab_id);
        } catch {
            tab = null;
        }
    }

    if (tab?.id) {
        await waitForTabNavigationComplete(tab.id, timeoutMs, async () => {
            await chrome.tabs.update(tab.id, { url: targetUrl, active });
            if (active && tab.windowId != null && chrome.windows?.update) {
                await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
            }
        });
        return tab.id;
    }

    const created = await chrome.tabs.create({ url: targetUrl, active });
    if (active && created.windowId != null && chrome.windows?.update) {
        await chrome.windows.update(created.windowId, { focused: true }).catch(() => {});
    }
    await db.autoapply_jobs.update(job.id, { dedicated_tab_id: created.id, updated_at: nowIso() });
    await waitForTabNavigationComplete(created.id, timeoutMs);
    return created.id;
}

async function getAccessibleFrames(tabId) {
    if (!chrome.webNavigation?.getAllFrames) return [{ frameId: 0, url: '' }];
    try {
        const frames = await chrome.webNavigation.getAllFrames({ tabId });
        const valid = (frames || []).filter((f) => f.url && /^https?:\/\//i.test(f.url));
        return valid.length ? valid : [{ frameId: 0, url: '' }];
    } catch {
        return [{ frameId: 0, url: '' }];
    }
}

async function sendMessageToFrame(tabId, frameId, message) {
    const send = () => new Promise((resolve, reject) => {
        chrome.tabs.sendMessage(tabId, message, { frameId }, (response) => {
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

    try {
        return await send();
    } catch {
        await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ['content.js'] });
        return await send();
    }
}

async function sendMessageEnsureContent(tabId, message) {
    return sendMessageToFrame(tabId, 0, message);
}

async function autofillAllFrames(tabId, payload) {
    const frames = await getAccessibleFrames(tabId);
    const merged = {
        success: true,
        captchaDetected: false,
        filled: [],
        actuallyFilled: [],
        fillMismatches: [],
        missingRequired: [],
        unmapped: [],
        unmappedFields: [],
        fieldErrors: [],
        error: null,
    };

    for (const frame of frames) {
        try {
            const res = await sendMessageToFrame(tabId, frame.frameId, payload);
            if (!res) continue;
            if (res.captchaDetected) {
                merged.captchaDetected = true;
                merged.error = res.error || 'Captcha detected.';
            }
            merged.filled.push(...(res.filled || []));
            merged.actuallyFilled.push(...(res.actuallyFilled || []));
            merged.fillMismatches.push(...(res.fillMismatches || []));
            merged.missingRequired.push(...(res.missingRequired || []));
            merged.unmapped.push(...(res.unmapped || []));
            for (const uf of res.unmappedFields || []) {
                merged.unmappedFields.push({ ...uf, frameId: frame.frameId, frameUrl: frame.url });
            }
            merged.fieldErrors.push(...(res.fieldErrors || []));
        } catch {}
    }
    return merged;
}

const PROBE_DUMMY_PDF_B64 = btoa('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
const TRANSIENT_APPLY_URL_RE = /\/(?:preflight-check|auth|login|signin|sso)(?:[/?#]|$)/i;

async function waitForProbeSettle(tabId, timeoutMs = 9000, opts = {}) {
    for (let hop = 0; hop < 2; hop++) {
        const res = await sendMessageToFrame(tabId, 0, {
            action: 'wait_for_probe_ready',
            timeoutMs,
            waitForChangeFromUrl: hop === 0 ? (opts.waitForChangeFromUrl || null) : null,
            previousCtaSelector: hop === 0 ? (opts.previousCtaSelector || null) : null,
        }).catch(() => null);
        if (res?.navigated) {
            await waitForTabNavigationComplete(tabId, timeoutMs).catch(() => {});
            continue;
        }
        return res;
    }
    return null;
}

async function discoverApplyAcrossFrames(tabId) {
    const frames = await getAccessibleFrames(tabId);
    let fallbackTarget = null;
    for (const f of frames) {
        const res = await sendMessageToFrame(tabId, f.frameId, { action: 'discover_apply_link' }).catch(() => null);
        if (!res) continue;
        if (res.hasFormHere) return { ...res, frameId: f.frameId };
        if (!fallbackTarget && (res.applyUrl || res.clickableSelector)) {
            fallbackTarget = { ...res, frameId: f.frameId };
        }
    }
    return fallbackTarget;
}

async function probeVacancyForm(vacancyId, { profileId = null, maxSteps = 8 } = {}) {
    const vacancy = await db.local_vacancies.get(vacancyId);
    if (!vacancy) throw new Error('Vacancy not found.');

    const existingMap = await getVacancyFormMap(vacancyId);
    const canReuseApplyUrl =
        vacancy.apply_url &&
        isSafeHttpUrl(vacancy.apply_url) &&
        !TRANSIENT_APPLY_URL_RE.test(vacancy.apply_url) &&
        existingMap?.status !== 'blocked';
    const targetUrl = canReuseApplyUrl ? vacancy.apply_url : vacancy.url;
    if (!isSafeHttpUrl(targetUrl)) throw new Error('Vacancy lacks a valid http(s) URL.');

    const prof = profileId ? await db.user_profiles.get(profileId) : await ensureDefaultProfile();
    const customAnswers = await listCustomAnswers(prof.id);
    const personal = await db.personal_data.where('profile_id').equals(prof.id).first();
    const probeResumeFile = {
        fileName: 'probe-cv.pdf',
        mimeType: 'application/pdf',
        fileDataB64: PROBE_DUMMY_PDF_B64,
    };

    const [callerTab] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
    let tab = null;
    let activatedForPreflight = false;
    try {
        setBackgroundActivity('running', 'Form Probe', vacancy.full_position_name || 'Inspecting');
        tab = await chrome.tabs.create({ url: targetUrl, active: false });
        await waitForTabNavigationComplete(tab.id, 12000);
        await waitForProbeSettle(tab.id, 9000);

        let resolvedApplyUrl = (await chrome.tabs.get(tab.id).catch(() => null))?.url || targetUrl;
        let discovery = await discoverApplyAcrossFrames(tab.id);
        if (discovery && !discovery.hasFormHere) {
            if (discovery.applyUrl && isSafeHttpUrl(discovery.applyUrl) && discovery.applyUrl !== resolvedApplyUrl) {
                await waitForTabNavigationComplete(tab.id, 12000, () => chrome.tabs.update(tab.id, { url: discovery.applyUrl })).catch(() => {});
                await waitForProbeSettle(tab.id, 9000);
                resolvedApplyUrl = (await chrome.tabs.get(tab.id).catch(() => null))?.url || discovery.applyUrl;
            } else if (discovery.clickableSelector) {
                const beforeUrl = resolvedApplyUrl;
                const clickRes = await sendMessageToFrame(tab.id, discovery.frameId ?? 0, {
                    action: 'click_wizard_next',
                    nextButtonSelector: discovery.clickableSelector,
                    timeoutMs: 8000,
                }).catch(() => null);
                if (clickRes?.navigated) {
                    await waitForTabNavigationComplete(tab.id, 10000).catch(() => {});
                }
                await waitForProbeSettle(tab.id, 9000, {
                    waitForChangeFromUrl: beforeUrl,
                    previousCtaSelector: discovery.clickableSelector,
                });
                resolvedApplyUrl = (await chrome.tabs.get(tab.id).catch(() => null))?.url || resolvedApplyUrl;

                if (TRANSIENT_APPLY_URL_RE.test(resolvedApplyUrl) && !activatedForPreflight) {
                    activatedForPreflight = true;
                    await focusTabAndWindow(tab);
                    await sleep(300);
                    discovery = await discoverApplyAcrossFrames(tab.id);
                    if (discovery && !discovery.hasFormHere && discovery.clickableSelector) {
                        const retryClick = await sendMessageToFrame(tab.id, discovery.frameId ?? 0, {
                            action: 'click_wizard_next',
                            nextButtonSelector: discovery.clickableSelector,
                            timeoutMs: 8000,
                        }).catch(() => null);
                        if (retryClick?.navigated) {
                            await waitForTabNavigationComplete(tab.id, 10000).catch(() => {});
                        }
                        await waitForProbeSettle(tab.id, 9000, {
                            waitForChangeFromUrl: resolvedApplyUrl,
                            previousCtaSelector: discovery.clickableSelector,
                        });
                        resolvedApplyUrl = (await chrome.tabs.get(tab.id).catch(() => null))?.url || resolvedApplyUrl;
                    }
                }
            }
        }

        const steps = [];
        const seenSignatures = new Set();
        let stoppedReason = 'max_steps';
        let finalStatus = 'partial';

        for (let step = 1; step <= Math.max(1, Math.min(maxSteps, 12)); step++) {
            resolvedApplyUrl = (await chrome.tabs.get(tab.id).catch(() => null))?.url || resolvedApplyUrl;
            const frames = await getAccessibleFrames(tab.id);
            const stepFields = [];
            let stepCaptcha = false;
            let stepLogin = false;
            let nextCandidate = null;
            let hasTerminalSubmit = false;
            let crossOriginIframeCount = 0;
            let pageTitle = '';
            const sigParts = [];

            for (const f of frames) {
                const res = await sendMessageToFrame(tab.id, f.frameId, {
                    action: 'inspect_and_probe_step',
                    fillForNext: true,
                    customAnswers,
                    profile: personal || {},
                    probeResumeFile,
                }).catch(() => null);
                if (!res) continue;

                sigParts.push(`${f.frameId}:${res.domSignature}`);
                if (!pageTitle && res.pageTitle) pageTitle = res.pageTitle;
                if (res.crossOriginIframeCount) crossOriginIframeCount += res.crossOriginIframeCount;
                if (res.captchaDetected) stepCaptcha = true;
                if (res.loginRequired) stepLogin = true;
                if (res.hasTerminalSubmit) hasTerminalSubmit = true;
                if (res.hasNextButton && !nextCandidate) {
                    nextCandidate = { frameId: f.frameId, selector: res.nextButtonSelector };
                }
                for (const fld of res.fields || []) {
                    stepFields.push({ ...fld, frameId: f.frameId, frameUrl: f.url });
                }
            }

            const sig = sigParts.join('||');
            if (seenSignatures.has(sig)) {
                stoppedReason = 'loop_detected';
                finalStatus = steps.length ? 'partial' : 'blocked';
                break;
            }
            seenSignatures.add(sig);

            let stepNote = null;
            if (!stepFields.length) {
                if (stepLogin) {
                    stepNote = `Sign-in required (${pageTitle || 'auth wall'}). Log into this job board in Chrome and re-probe.`;
                } else if (stepCaptcha) {
                    stepNote = `Verification/Captcha challenge blocked inspection (${pageTitle || 'captcha'}).`;
                } else if (crossOriginIframeCount > 0) {
                    stepNote = `Detected ${crossOriginIframeCount} embedded iframe(s) without exposed form fields.`;
                } else if (TRANSIENT_APPLY_URL_RE.test(resolvedApplyUrl)) {
                    stepNote = `Preflight route did not advance to a form (${pageTitle || 'preflight-check'}). Re-probe from the posting page while signed in.`;
                }
            }

            steps.push({
                stepIndex: step,
                pageUrl: resolvedApplyUrl,
                note: stepNote,
                fields: stepFields,
                hasNextButton: Boolean(nextCandidate),
                hasTerminalSubmit,
            });

            if (stepCaptcha) {
                stoppedReason = 'captcha';
                finalStatus = 'partial';
                break;
            }
            if (stepLogin) {
                stoppedReason = 'login_required';
                finalStatus = 'blocked';
                break;
            }
            if (hasTerminalSubmit && !nextCandidate) {
                stoppedReason = 'reached_submit';
                finalStatus = 'complete';
                break;
            }
            if (!nextCandidate) {
                stoppedReason = stepFields.length ? 'no_next_button' : 'no_form_found';
                finalStatus = stepFields.length ? 'partial' : 'blocked';
                break;
            }

            const adv = await sendMessageToFrame(tab.id, nextCandidate.frameId, {
                action: 'click_wizard_next',
                nextButtonSelector: nextCandidate.selector,
                timeoutMs: 10000,
            }).catch(() => null);
            if ((!adv?.clicked && !adv?.navigated) || adv?.blockedSubmit) {
                stoppedReason = adv?.blockedSubmit ? 'reached_submit' : 'next_failed';
                finalStatus = adv?.blockedSubmit ? 'complete' : 'partial';
                break;
            }
            if (adv?.navigated) {
                await waitForTabNavigationComplete(tab.id, 10000).catch(() => {});
            }
            await waitForProbeSettle(tab.id, 6000, {
                waitForChangeFromUrl: adv?.previousUrl || resolvedApplyUrl,
                previousCtaSelector: nextCandidate.selector,
            });
        }

        if (
            finalStatus !== 'blocked' &&
            resolvedApplyUrl &&
            isSafeHttpUrl(resolvedApplyUrl) &&
            !TRANSIENT_APPLY_URL_RE.test(resolvedApplyUrl) &&
            resolvedApplyUrl !== vacancy.url
        ) {
            const applyHost = new URL(resolvedApplyUrl).hostname.replace(/^www\./, '').toLowerCase();
            await db.local_vacancies.update(vacancy.id, {
                apply_url: resolvedApplyUrl,
                apply_host: applyHost,
                updated_at: nowIso(),
            });
        }

        const savedMap = await saveVacancyFormMap({
            vacancy_id: vacancy.id,
            apply_url: resolvedApplyUrl,
            status: finalStatus,
            total_steps: steps.length,
            steps,
            stopped_reason: stoppedReason,
        });
        await notifyPwaTabsDataUpdated({ reason: 'form_map_updated' });
        return savedMap;
    } finally {
        if (tab?.id) chrome.tabs.remove(tab.id).catch(() => {});
        if (activatedForPreflight && callerTab?.id) {
            await chrome.tabs.update(callerTab.id, { active: true }).catch(() => {});
        }
        if (!activeAutomationSession && activeAutoApplyQueues.size === 0) {
            setBackgroundActivity('idle', 'Idle', '');
        }
    }
}

function waitForQueueAction(jobId) {
    return new Promise((resolve) => {
        const ctrl = activeAutoApplyQueues.get(jobId);
        if (!ctrl) return resolve('pause');
        ctrl.waitingResolve = resolve;
    });
}

async function runAutoApplyQueue(jobId) {
    const existingCtrl = activeAutoApplyQueues.get(jobId);
    if (existingCtrl?.running) return;

    let job = await db.autoapply_jobs.get(jobId);
    if (!job || job.status === 'cancelled' || job.status === 'completed') return;

    const ctrl = { running: true, paused: false, cancelled: false, waitingResolve: null };
    activeAutoApplyQueues.set(jobId, ctrl);

    const startTs = job.started_at || nowIso();
    await db.autoapply_jobs.update(jobId, { status: 'running', started_at: startTs, updated_at: nowIso() });
    job = await db.autoapply_jobs.get(jobId);
    setBackgroundActivity('running', 'AutoApply', `${job.title || 'Starting'} (0/${(job.items || []).length})`);
    await broadcastAutoApplyState(job);

    try {
        const timings = await resolveTimingsForJob(job);
        const totalItems = (job.items || []).length;

        for (let idx = 0; idx < totalItems; idx++) {
            job = await db.autoapply_jobs.get(jobId);
            if (!job || ctrl.cancelled || job.status === 'cancelled') break;
            if (ctrl.paused || job.status === 'paused') break;

            const item = job.items[idx];
            if (!item || !['pending', 'running', 'awaiting_review'].includes(item.status)) {
                continue;
            }

            const vacancyId = item.vacancy_id;
            let currentStep = 'preflight';
            const setStep = (step, extra = {}) => {
                currentStep = step;
                setBackgroundActivity('running', `AutoApply ${idx + 1}/${totalItems}`, step);
                return updateAutoApplyItem(jobId, vacancyId, { status: 'running', current_step: step, ...extra });
            };

            try {
                await setStep('preflight', { failed_step: null, error: null, attention_reason: null });

                const vacancy = await db.local_vacancies.get(vacancyId);
                if (!vacancy || !isSafeHttpUrl(vacancy.url)) {
                    throw new Error('Vacancy not found or missing valid http(s) URL.');
                }

                const existingApp = await db.applications
                    .where('[profile_id+vacancy_id]')
                    .equals([job.profile_id, vacancyId])
                    .first();

                if (job.skip_already_applied && existingApp && APPLIED_STATUSES.has(existingApp.status)) {
                    await updateAutoApplyItem(jobId, vacancyId, {
                        status: 'skipped',
                        current_step: 'preflight',
                        error: `Already in status "${existingApp.status}".`,
                    });
                    continue;
                }

                const resolution = job.per_vacancy_resolution?.[vacancyId] || job.draft_resolution || 'use_previous';
                if (resolution === 'skip') {
                    await updateAutoApplyItem(jobId, vacancyId, {
                        status: 'skipped',
                        current_step: 'preflight',
                        error: 'Skipped for manual review.',
                    });
                    continue;
                }

                const personalData = await db.personal_data.where('profile_id').equals(job.profile_id).first();
                let resumeId = resolution === 'use_previous' && existingApp?.resume_id
                    ? existingApp.resume_id
                    : job.resume_id;
                if (!resumeId) {
                    const firstRes = await db.resumes.where('profile_id').equals(job.profile_id).first();
                    resumeId = firstRes?.id || null;
                }
                const resume = resumeId ? await db.resumes.get(resumeId) : null;

                let matchScore = existingApp?.match_score ?? null;
                if (job.run_matcher && resume) {
                    const existingMatch = await getMatchResult(vacancyId, resume.id);
                    if (existingMatch && resolution === 'use_previous') {
                        matchScore = existingMatch.score;
                    } else {
                        await setStep('matcher');
                        const matchRes = await evaluateVacancyMatch(vacancy, resume, { personalData });
                        matchScore = matchRes.score;
                    }
                }

                await setStep('cover_letter');
                let coverLetterId = resolution === 'use_previous'
                    ? (existingApp?.cover_letter_id || (await getCoverLetterForVacancy(job.profile_id, vacancyId, resume?.id || null))?.id || null)
                    : null;
                let coverLetterRow = coverLetterId ? await db.cover_letters.get(coverLetterId) : null;

                if (!coverLetterRow || !coverLetterRow.plain_text?.trim() || resolution === 'use_new') {
                    if (job.cover_letter_mode === 'generate_ai' && resume) {
                        coverLetterRow = await generateCoverLetter(vacancy, resume, {
                            personalData,
                            existingDraftId: coverLetterRow?.id || null,
                            isDirty: false,
                        });
                        coverLetterId = coverLetterRow.id;
                    } else if (job.cover_letter_mode === 'local_template') {
                        const text = buildLocalTemplateCoverLetter(vacancy, personalData, resume);
                        coverLetterRow = await saveCoverLetter({
                            id: coverLetterRow?.id || null,
                            profile_id: job.profile_id,
                            vacancy_id: vacancyId,
                            resume_id: resume?.id || null,
                            title: `Cover Letter - ${vacancy.full_position_name || 'Application'}`.slice(0, 150),
                            plain_text: text,
                            skill_ids: Array.isArray(resume?.skill_ids) ? resume.skill_ids : [],
                        });
                        coverLetterId = coverLetterRow.id;
                    }
                }

                await recordSubmittedApplication({
                    profile_id: job.profile_id,
                    vacancy_id: vacancyId,
                    resume_id: resume?.id || null,
                    cover_letter_id: coverLetterId || null,
                    match_score: matchScore,
                    status: existingApp?.status || 'Draft',
                });

                if (ctrl.paused || ctrl.cancelled) break;

                const formMap = await getVacancyFormMap(vacancyId);
                const customAnswers = await listCustomAnswers(job.profile_id);
                const startUrl = formMap?.apply_url || vacancy.apply_url || vacancy.url;

                await setStep('navigation');
                const shouldActivate = job.submission_mode === 'step_through';
                const freshJob = await db.autoapply_jobs.get(jobId);
                const tabId = await ensureDedicatedAutoApplyTab(freshJob, startUrl, {
                    active: shouldActivate,
                    timeoutMs: timings.pageTimeoutMs,
                });

                if (!formMap) {
                    const discovery = await sendMessageToFrame(tabId, 0, { action: 'discover_apply_link' }).catch(() => null);
                    if (discovery && !discovery.hasFormHere && discovery.applyUrl && isSafeHttpUrl(discovery.applyUrl)) {
                        await waitForTabNavigationComplete(tabId, timings.pageTimeoutMs, () => chrome.tabs.update(tabId, { url: discovery.applyUrl }));
                        const applyHost = new URL(discovery.applyUrl).hostname.replace(/^www\./, '').toLowerCase();
                        await db.local_vacancies.update(vacancyId, { apply_url: discovery.applyUrl, apply_host: applyHost, updated_at: nowIso() });
                    }
                }

                const context = {
                    profile_id: job.profile_id,
                    vacancy_id: vacancyId,
                    resume_id: resume?.id || null,
                    cover_letter_id: coverLetterId || null,
                    match_score: matchScore,
                };
                pendingAutofillContexts.set(tabId, context);

                await setStep('form_wait');
                const selectors = await getFormSelectorsForUrl(startUrl);
                const waitRes = await sendMessageEnsureContent(tabId, {
                    action: 'wait_for_application_form',
                    selectors,
                    timeoutMs: timings.pageTimeoutMs,
                });

                if (waitRes?.captchaDetected && job.submission_mode === 'auto_when_clean') {
                    await updateAutoApplyItem(jobId, vacancyId, {
                        status: 'needs_attention',
                        current_step: 'captcha',
                        failed_step: 'captcha',
                        attention_reason: 'captcha',
                        error: 'Captcha detected before autofill.',
                    });
                    continue;
                }

                if (ctrl.paused || ctrl.cancelled) break;

                await setStep('autofill');
                let resumeFile = null;
                if (resume?.file_data) {
                    const fileDataB64 = await blobToBase64(resume.file_data);
                    if (fileDataB64) {
                        resumeFile = {
                            fileName: resume.file_name || 'resume.pdf',
                            mimeType: resume.mime_type || 'application/pdf',
                            fileDataB64,
                        };
                    }
                }

                const mergedProfile = {
                    first_name: personalData?.first_name ?? '',
                    last_name: personalData?.last_name ?? '',
                    email: personalData?.email ?? '',
                    phone: personalData?.phone ?? '',
                    location: personalData?.location ?? '',
                    website: personalData?.website ?? '',
                    github: personalData?.github ?? '',
                    linkedin: personalData?.linkedin ?? '',
                    telegram: personalData?.telegram ?? '',
                };

                const maxSteps = Math.max(1, formMap?.total_steps || 1);
                let fillRes = null;
                let terminalFrameId = 0;

                for (let stepNum = 1; stepNum <= Math.min(maxSteps, 8); stepNum++) {
                    const isFinalPlanned = stepNum >= maxSteps;
                    const stepMode = (isFinalPlanned && job.submission_mode === 'step_through')
                        ? 'step_through'
                        : 'auto_when_clean';

                    fillRes = await autofillAllFrames(tabId, {
                        action: 'autofill_application_form',
                        profile: mergedProfile,
                        coverLetter: coverLetterRow?.plain_text || '',
                        resumeFile,
                        selectors,
                        customAnswers,
                        submissionMode: stepMode,
                        fieldFillScope: job.field_fill_scope || 'all_possible',
                        timings,
                        context,
                        queueMeta: { jobId, vacancyId, itemIndex: idx, totalItems },
                    });

                    const frames = await getAccessibleFrames(tabId);
                    let nextFrame = null;
                    let foundTerminal = false;
                    for (const f of frames) {
                        const btns = await sendMessageToFrame(tabId, f.frameId, { action: 'find_action_buttons' }).catch(() => null);
                        if (btns?.hasTerminalSubmit) {
                            foundTerminal = true;
                            terminalFrameId = f.frameId;
                        }
                        if (btns?.hasNextButton && !nextFrame) {
                            nextFrame = { frameId: f.frameId, selector: btns.nextButtonSelector };
                        }
                    }

                    const hasStepErrors = Boolean(
                        fillRes.captchaDetected ||
                        (fillRes.fillMismatches || []).length > 0 ||
                        (fillRes.missingRequired || []).length > 0
                    );

                    if (nextFrame && !foundTerminal && !hasStepErrors && stepNum < 8) {
                        const adv = await sendMessageToFrame(tabId, nextFrame.frameId, {
                            action: 'click_wizard_next',
                            nextButtonSelector: nextFrame.selector,
                            timeoutMs: timings.pageTimeoutMs,
                        }).catch(() => null);
                        if (adv?.clicked) {
                            await sleep(Math.max(350, timings.nextVacancyDelayMs || 350));
                            continue;
                        }
                    }

                    if (job.submission_mode === 'step_through' && stepMode !== 'step_through') {
                        await sendMessageToFrame(tabId, 0, {
                            action: 'autofill_application_form',
                            profile: mergedProfile,
                            coverLetter: coverLetterRow?.plain_text || '',
                            resumeFile,
                            selectors,
                            customAnswers,
                            submissionMode: 'step_through',
                            fieldFillScope: job.field_fill_scope || 'all_possible',
                            timings,
                            context,
                            queueMeta: { jobId, vacancyId, itemIndex: idx, totalItems },
                        }).catch(() => {});
                    }
                    break;
                }

                await setStep('verify_fill', {
                    actually_filled: fillRes?.actuallyFilled || fillRes?.filled || [],
                    fill_mismatches: fillRes?.fillMismatches || [],
                });

                await setStep('required_check', {
                    missing_required: fillRes?.missingRequired || [],
                    unmapped_fields: fillRes?.unmappedFields || [],
                });

                let attentionReason = null;
                let failedStep = null;
                let attentionMsg = null;

                if (fillRes?.captchaDetected) {
                    attentionReason = 'captcha';
                    failedStep = 'captcha';
                    attentionMsg = fillRes.error || 'Captcha detected.';
                } else if ((fillRes?.fillMismatches || []).length > 0) {
                    attentionReason = 'fill_mismatch';
                    failedStep = 'verify_fill';
                    attentionMsg = `DOM did not retain ${fillRes.fillMismatches.length} filled field(s).`;
                } else if ((fillRes?.missingRequired || []).length > 0) {
                    attentionReason = 'missing_required';
                    failedStep = 'required_check';
                    attentionMsg = `${fillRes.missingRequired.length} required field(s) remain unfilled.`;
                } else if (
                    job.submission_mode === 'auto_when_clean' &&
                    job.require_zero_unknown_fields !== false &&
                    job.field_fill_scope === 'all_possible' &&
                    (fillRes?.unmappedFields || []).length > 0
                ) {
                    attentionReason = 'unknown_fields';
                    failedStep = 'required_check';
                    attentionMsg = `${fillRes.unmappedFields.length} unknown field(s) detected on form.`;
                }

                if (job.submission_mode === 'step_through') {
                    setBackgroundActivity('review', `Awaiting Review (${idx + 1}/${totalItems})`, vacancy.full_position_name || 'Confirm in tab');
                    await updateAutoApplyItem(jobId, vacancyId, {
                        status: 'awaiting_review',
                        current_step: 'submit',
                        attention_reason: attentionReason,
                        failed_step: failedStep,
                        error: attentionMsg,
                    });
                    try {
                        const tabInfo = await chrome.tabs.get(tabId);
                        await focusTabAndWindow(tabInfo);
                    } catch {}

                    const decision = await waitForQueueAction(jobId);
                    if (decision === 'retry') {
                        await updateAutoApplyItem(jobId, vacancyId, {
                            status: 'pending',
                            current_step: null,
                            failed_step: null,
                            attention_reason: null,
                            error: null,
                            missing_required: [],
                            unmapped_fields: [],
                        });
                        idx--;
                        continue;
                    }
                    if (decision === 'pause' || ctrl.paused) {
                        await db.autoapply_jobs.update(jobId, { status: 'paused', updated_at: nowIso() });
                        break;
                    }
                    if (decision === 'cancel' || ctrl.cancelled) {
                        break;
                    }
                    if (decision === 'skip') {
                        await updateAutoApplyItem(jobId, vacancyId, {
                            status: 'skipped',
                            current_step: 'submit',
                            error: 'Skipped by user during review.',
                        });
                    } else if (decision === 'confirm') {
                        await updateAutoApplyItem(jobId, vacancyId, {
                            status: 'applied',
                            current_step: 'record_app',
                            failed_step: null,
                            attention_reason: null,
                            error: null,
                        });
                    }
                } else {
                    if (attentionReason) {
                        await updateAutoApplyItem(jobId, vacancyId, {
                            status: 'needs_attention',
                            current_step: failedStep,
                            failed_step: failedStep,
                            attention_reason: attentionReason,
                            error: attentionMsg,
                        });
                    } else {
                        await setStep('submit');
                        if (timings.preSubmitDelayMs > 0) await sleep(timings.preSubmitDelayMs);

                        let submitRes = null;
                        try {
                            submitRes = await sendMessageToFrame(tabId, terminalFrameId, {
                                action: 'submit_application_form',
                                selectors,
                                timeoutMs: timings.pageTimeoutMs,
                            });
                        } catch (err) {
                            const msg = err?.message || '';
                            if (msg.includes('message channel is closed') || msg.includes('message port closed') || msg.includes('back/forward cache')) {
                                submitRes = { submitted: true, confirmed: true, reason: 'navigation_port_closed' };
                            } else {
                                throw err;
                            }
                        }

                        if (!submitRes?.confirmed && submitRes?.navigated !== true) {
                            await updateAutoApplyItem(jobId, vacancyId, {
                                status: 'needs_attention',
                                current_step: 'submit',
                                failed_step: 'submit',
                                attention_reason: 'uncertain_submit',
                                error: submitRes?.error || 'Submit clicked, but no confirmation or navigation was observed before timeout.',
                            });
                        } else {
                            await setStep('record_app');
                            await recordSubmittedApplication({ ...context, status: 'Applied' });
                            await updateAutoApplyItem(jobId, vacancyId, {
                                status: 'applied',
                                current_step: 'record_app',
                                failed_step: null,
                                attention_reason: null,
                                error: null,
                            });
                        }
                    }
                }
            } catch (err) {
                await updateAutoApplyItem(jobId, vacancyId, {
                    status: 'needs_attention',
                    current_step: currentStep,
                    failed_step: currentStep,
                    attention_reason: 'error',
                    error: err?.message || 'Unexpected AutoApply step failure.',
                });
            }

            if (timings.nextVacancyDelayMs > 0 && idx < totalItems - 1 && !ctrl.paused && !ctrl.cancelled) {
                await sleep(timings.nextVacancyDelayMs);
            }
        }

        const finalJob = await db.autoapply_jobs.get(jobId);
        if (finalJob) {
            let nextStatus = finalJob.status;
            if (ctrl.cancelled || finalJob.status === 'cancelled') {
                nextStatus = 'cancelled';
            } else if (ctrl.paused || finalJob.status === 'paused') {
                nextStatus = 'paused';
            } else {
                const stillPending = (finalJob.items || []).some((it) => ['pending', 'running', 'awaiting_review'].includes(it.status));
                nextStatus = stillPending ? 'paused' : 'completed';
            }
            await db.autoapply_jobs.update(jobId, {
                status: nextStatus,
                updated_at: nowIso(),
                ...(nextStatus === 'completed' || nextStatus === 'cancelled' ? { completed_at: nowIso() } : {}),
            });
            await broadcastAutoApplyState(await db.autoapply_jobs.get(jobId));
        }
    } catch (err) {
        await db.autoapply_jobs.update(jobId, { status: 'failed', updated_at: nowIso() }).catch(() => {});
        await broadcastAutoApplyState(await db.autoapply_jobs.get(jobId));
        console.error('[AutoApply] Queue error:', err);
        setBackgroundActivity('error', 'AutoApply Error', err?.message || 'Queue failed');
    } finally {
        activeAutoApplyQueues.delete(jobId);
        const finalCheck = await db.autoapply_jobs.get(jobId).catch(() => null);
        if (!activeAutomationSession && activeAutoApplyQueues.size === 0) {
            if (finalCheck?.status === 'paused') {
                setBackgroundActivity('paused', 'Paused', finalCheck.title || '');
            } else if (finalCheck?.status !== 'failed') {
                setBackgroundActivity('idle', 'Idle', '');
            }
        }
    }
}

function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

async function recoverAutoApplyJobs() {
    const jobs = await db.autoapply_jobs.toArray();
    const now = Date.now();
    for (const job of jobs) {
        if (job.status === 'running') {
            await db.autoapply_jobs.update(job.id, { status: 'paused', updated_at: nowIso() });
        } else if (job.status === 'scheduled' && job.execution_mode === 'scheduled' && job.scheduled_at) {
            const whenMs = Date.parse(job.scheduled_at);
            if (!Number.isNaN(whenMs)) {
                if (whenMs <= now) {
                    runAutoApplyQueue(job.id).catch(console.error);
                } else if (chrome.alarms) {
                    chrome.alarms.create(`autoapply_${job.id}`, { when: whenMs });
                }
            }
        }
    }
}

if (chrome.alarms?.onAlarm) {
    chrome.alarms.onAlarm.addListener((alarm) => {
        if (alarm?.name?.startsWith('autoapply_')) {
            const jobId = alarm.name.slice('autoapply_'.length);
            runAutoApplyQueue(jobId).catch(console.error);
        }
    });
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
    if (req.resumeId && !req.skipResumeFile) {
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
    const customAnswers = await listCustomAnswers(profileId);
    const payload = {
        action: 'autofill_application_form',
        profile: mergedProfile,
        coverLetter: req.coverLetter || '',
        resumeFile,
        selectors,
        customAnswers,
        submissionMode: mode,
        context,
    };

    const res = await autofillAllFrames(tab.id, payload);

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
        Promise.all([calculateStorageWeight(), getSetting('private_use_only'), db.autoapply_jobs.toArray()])
            .then(([w, priv, aaJobs]) => {
                const runningAa = aaJobs.find((j) => j.status === 'running');
                const pausedAa = aaJobs.find((j) => j.status === 'paused');
                const scheduledAa = aaJobs.filter((j) => j.status === 'scheduled');
                const awaitingReview = aaJobs.some((j) => (j.items || []).some((it) => it.status === 'awaiting_review'));

                let activity = { ...backgroundActivity };
                if (activity.state === 'idle') {
                    if (activeAutomationSession) {
                        activity = { state: 'running', label: 'Collecting', detail: activeAutomationSession?.config?.jobTitle || '', updatedAt: nowIso() };
                    } else if (runningAa && awaitingReview) {
                        activity = { state: 'review', label: 'Awaiting Review', detail: runningAa.title || '', updatedAt: nowIso() };
                    } else if (runningAa) {
                        activity = { state: 'running', label: 'AutoApply', detail: runningAa.title || '', updatedAt: nowIso() };
                    } else if (pausedAa) {
                        activity = { state: 'paused', label: 'Paused', detail: pausedAa.title || '', updatedAt: nowIso() };
                    } else if (scheduledAa.length > 0) {
                        activity = { state: 'idle', label: `${scheduledAa.length} Scheduled`, detail: '', updatedAt: nowIso() };
                    }
                }

                sendResponse({
                    success: true,
                    isRunning: Boolean(activeAutomationSession || runningAa),
                    activeJobTitle: activeAutomationSession?.config?.jobTitle || runningAa?.title || null,
                    activity,
                    autoapplyCount: aaJobs.length,
                    scheduledAutoApplyCount: scheduledAa.length,
                    storageWeight: w.formatted,
                    storageBytes: w.bytes,
                    privateUseOnly: Boolean(priv),
                });
            }).catch((err) => sendResponse({ success: false, error: err.message }));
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

    if (request.action === 'ai_repair_platform_selectors') {
        (async () => {
            const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!activeTab?.id || !activeTab.url?.startsWith('http')) {
                throw new Error('Open the target job board webpage in the active tab first.');
            }
            const domRes = await sendMessageEnsureContent(activeTab.id, { action: 'extract_sanitized_dom_snippet' });
            const domSnippet = domRes?.snippet || '';
            if (!domSnippet) {
                throw new Error('Could not extract DOM snippet from the active tab.');
            }
            const currentSelectors = (await getSelectorsForHostname(request.hostname)) || {};
            const useBackend = (await getSetting('use_backend_ai')) !== false && !(await getSetting('private_use_only'));

            let proposals = [];
            let modelUsed = '';
            let executionPath = 'client_direct';

            if (useBackend) {
                try {
                    const base = ((await getSetting('server_base_url')) || 'http://localhost:8080').replace(/\/+$/, '');
                    const { pseudonymousId, token } = await ensureRegisteredDevice();
                    const resp = await fetch(`${base}/api/ai/selector-help`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'X-Device-Id': pseudonymousId,
                            Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({
                            platformCode: request.hostname,
                            failingFields: ['container', 'title', 'link', 'pagination', 'description'],
                            currentSelectors,
                            domSnippet,
                            additionalPrompt: request.additionalPrompt || '',
                        }),
                    });
                    if (!resp.ok) {
                        throw new Error(`Backend AI error (${resp.status})`);
                    }
                    const data = await resp.json();
                    proposals = Array.isArray(data?.structuredOutput?.proposals) ? data.structuredOutput.proposals : [];
                    modelUsed = data?.modelUsed || 'backend-ai';
                    executionPath = 'backend';
                } catch (backendErr) {
                    const clientFallback = await repairSelectorsWithClientAi({
                        platformCode: request.hostname,
                        failingFields: ['container', 'title', 'link', 'pagination', 'description'],
                        currentSelectors,
                        domSnippet,
                        additionalPrompt: request.additionalPrompt || '',
                    }).catch(() => { throw backendErr; });
                    proposals = clientFallback.proposals;
                    modelUsed = clientFallback.model;
                }
            } else {
                const clientRes = await repairSelectorsWithClientAi({
                    platformCode: request.hostname,
                    failingFields: ['container', 'title', 'link', 'pagination', 'description'],
                    currentSelectors,
                    domSnippet,
                    additionalPrompt: request.additionalPrompt || '',
                });
                proposals = clientRes.proposals;
                modelUsed = clientRes.model;
            }

            const keyToTypeId = {
                container: ELEMENT_TYPES.CONTAINER,
                title: ELEMENT_TYPES.TITLE,
                link: ELEMENT_TYPES.LINK,
                pagination: ELEMENT_TYPES.PAGINATION,
                description: ELEMENT_TYPES.DESCRIPTION,
                company: ELEMENT_TYPES.COMPANY,
            };

            const proposedMap = { ...currentSelectors };
            const diffs = [];
            for (const p of proposals) {
                const t = String(p?.target || '').toLowerCase();
                const sel = String(p?.selector || '').trim();
                if (!keyToTypeId[t] || !sel) continue;
                proposedMap[t] = sel;
                diffs.push({
                    target: t,
                    elementTypeId: keyToTypeId[t],
                    oldSelector: currentSelectors[t] || '',
                    newSelector: sel,
                    reason: p.reason || '',
                });
            }

            const validation = proposedMap.container && proposedMap.title && proposedMap.link
                ? await sendMessageEnsureContent(activeTab.id, { action: 'validate_selectors', selectors: proposedMap })
                : { isValid: false, error: 'Missing container, title, or link proposal.' };

            await saveAiCallHistoryEntry({
                task_type: 'selector_help',
                execution_path: executionPath,
                model_used: modelUsed || 'ai-selector-repair',
                template_code: 'selector_repair',
                user_prompt: request.additionalPrompt || `Repair selectors for ${request.hostname}`,
                target_id: request.hostname,
                response_text: JSON.stringify(diffs),
                diff_summary: `${diffs.length} proposal(s), valid=${Boolean(validation?.isValid)}`,
            });

            sendResponse({
                success: true,
                diffs,
                validation,
                modelUsed,
                executionPath,
            });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'apply_repaired_selectors') {
        (async () => {
            for (const d of request.diffs || []) {
                if (d.elementTypeId && d.newSelector) {
                    await saveSpecificSelector(request.platformId, request.hostname, d.elementTypeId, d.newSelector, 'manual');
                }
            }
            await notifyPwaTabsDataUpdated({ reason: 'selectors_updated' });
            sendResponse({ success: true });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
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
        if (activeAutoApplyQueues.size === 0) setBackgroundActivity('idle', 'Idle', '');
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

    if (request.action === 'start_selector_picker') {
        (async () => {
            const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!activeTab?.id || !activeTab.url?.startsWith('http')) {
                return sendResponse({ success: false, error: 'Open the target job board webpage in the active tab first.' });
            }
            await sendMessageEnsureContent(activeTab.id, {
                action: 'start_selector_picker',
                platformId: request.platformId,
                hostname: request.hostname,
                elementTypeId: request.elementTypeId,
                fieldLabel: request.fieldLabel,
            });
            sendResponse({ success: true });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'selector_picked') {
        saveSpecificSelector(
            request.platformId,
            request.hostname,
            request.elementTypeId,
            request.selectorString,
            'manual'
        )
            .then(async () => {
                await notifyPwaTabsDataUpdated({ reason: 'selectors_updated' });
                chrome.runtime.sendMessage({ action: 'selector_picker_saved', ...request }).catch(() => {});
                sendResponse({ success: true });
            })
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'autoapply_banner_action') {
        (async () => {
            const { jobId, vacancyId, decision } = request;
            const ctrl = activeAutoApplyQueues.get(jobId);
            if (ctrl?.waitingResolve) {
                const resolve = ctrl.waitingResolve;
                ctrl.waitingResolve = null;
                if (decision === 'pause') ctrl.paused = true;
                resolve(decision);
            } else {
                const job = await db.autoapply_jobs.get(jobId);
                if (job) {
                    if (decision === 'confirm') {
                        await updateAutoApplyItem(jobId, vacancyId, { status: 'applied', current_step: 'record_app', error: null });
                        await runAutoApplyQueue(jobId);
                    } else if (decision === 'skip') {
                        await updateAutoApplyItem(jobId, vacancyId, { status: 'skipped', current_step: 'submit', error: 'Skipped by user.' });
                        await runAutoApplyQueue(jobId);
                    } else if (decision === 'pause') {
                        await db.autoapply_jobs.update(jobId, { status: 'paused', updated_at: nowIso() });
                        await broadcastAutoApplyState(await db.autoapply_jobs.get(jobId));
                    }
                }
            }
            sendResponse({ success: true });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'get_autoapply_jobs') {
        db.autoapply_jobs.toArray()
            .then((jobs) => {
                jobs.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
                sendResponse({ success: true, jobs });
            })
            .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'pause_autoapply_job') {
        (async () => {
            const ctrl = activeAutoApplyQueues.get(request.jobId);
            if (ctrl) {
                ctrl.paused = true;
                if (ctrl.waitingResolve) {
                    const r = ctrl.waitingResolve;
                    ctrl.waitingResolve = null;
                    r('pause');
                }
            }
            await db.autoapply_jobs.update(request.jobId, { status: 'paused', updated_at: nowIso() });
            const updated = await db.autoapply_jobs.get(request.jobId);
            setBackgroundActivity('paused', 'Paused', updated?.title || '');
            await broadcastAutoApplyState(updated);
            sendResponse({ success: true, job: updated });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'start_autoapply_job' || request.action === 'resume_autoapply_job') {
        (async () => {
            const job = await db.autoapply_jobs.get(request.jobId);
            if (!job) throw new Error('AutoApply job not found.');
            if (chrome.alarms) await chrome.alarms.clear(`autoapply_${job.id}`).catch(() => {});
            const runPromise = runAutoApplyQueue(job.id).catch(console.error);
            await Promise.race([runPromise, sleep(150)]);
            sendResponse({ success: true, job: await db.autoapply_jobs.get(job.id) });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'cancel_autoapply_job') {
        (async () => {
            const ctrl = activeAutoApplyQueues.get(request.jobId);
            if (ctrl) {
                ctrl.cancelled = true;
                if (ctrl.waitingResolve) {
                    const r = ctrl.waitingResolve;
                    ctrl.waitingResolve = null;
                    r('cancel');
                }
            }
            if (chrome.alarms) await chrome.alarms.clear(`autoapply_${request.jobId}`).catch(() => {});
            await db.autoapply_jobs.update(request.jobId, { status: 'cancelled', completed_at: nowIso(), updated_at: nowIso() });
            const updated = await db.autoapply_jobs.get(request.jobId);
            setBackgroundActivity('idle', 'Idle', '');
            await broadcastAutoApplyState(updated);
            sendResponse({ success: true, job: updated });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'delete_autoapply_job') {
        (async () => {
            const ctrl = activeAutoApplyQueues.get(request.jobId);
            if (ctrl) {
                ctrl.cancelled = true;
                if (ctrl.waitingResolve) {
                    const r = ctrl.waitingResolve;
                    ctrl.waitingResolve = null;
                    r('cancel');
                }
            }
            if (chrome.alarms) await chrome.alarms.clear(`autoapply_${request.jobId}`).catch(() => {});
            await db.autoapply_jobs.delete(request.jobId);
            await notifyPwaTabsDataUpdated({ reason: 'autoapply_updated' });
            sendResponse({ success: true });
        })().catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'focus_autoapply_tab') {
        (async () => {
            const job = await db.autoapply_jobs.get(request.jobId);
            if (!job?.dedicated_tab_id) return sendResponse({ success: false, error: 'No active AutoApply tab yet.' });
            const tab = await chrome.tabs.get(job.dedicated_tab_id).catch(() => null);
            if (!tab) return sendResponse({ success: false, error: 'AutoApply tab was closed.' });
            await focusTabAndWindow(tab);
            sendResponse({ success: true, tabId: tab.id });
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
            const src = clean.source || 'manual';
            const wasBlacklisted = await isUrlBlacklisted(clean.url);
            const id = await saveVacancy(
                { ...clean, company_id, skill_ids },
                { source: src }
            );
            const saved = id ? await db.local_vacancies.get(id) : null;
            const company = saved?.company_id ? await db.companies_dict.get(saved.company_id) : null;
            sendResponse({
                status: 'success',
                data: saved
                    ? { ...saved, company_name: company?.name || null, unblacklisted: Boolean(wasBlacklisted && src !== 'auto') }
                    : { skippedBlacklisted: true },
            });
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

    if (request.action === 'bulk_delete_vacancies') {
        (async () => {
            const res = await deleteVacanciesBulk(request.vacancyIds || [], {
                blacklist: request.blacklist !== false,
                deleteDrafts: request.deleteDrafts !== false,
            });
            await notifyPwaTabsDataUpdated({ reason: 'vacancies_cleared' });
            sendResponse({ status: 'success', data: res });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_blacklist') {
        db.vacancy_blacklist.toArray()
            .then((rows) => sendResponse({ status: 'success', data: rows }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'add_to_blacklist') {
        addVacanciesToBlacklist(request.items || [])
            .then((added) => sendResponse({ status: 'success', data: { added } }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'remove_from_blacklist') {
        removeBlacklistEntry(request.id)
            .then(() => sendResponse({ status: 'success' }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'clear_blacklist') {
        clearVacancyBlacklist()
            .then(() => sendResponse({ status: 'success' }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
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

    if (request.action === 'delete_application') {
        deleteApplication(request.id)
            .then(async () => {
                await notifyPwaTabsDataUpdated({ reason: 'applications_updated' });
                sendResponse({ status: 'success' });
            })
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'clear_draft_applications') {
        clearDraftApplications(request.profileId || null, {
            deleteDraftCoverLetters: Boolean(request.deleteDraftCoverLetters),
        })
            .then(async (res) => {
                await notifyPwaTabsDataUpdated({ reason: 'applications_updated' });
                sendResponse({ status: 'success', data: res });
            })
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_autoapply_jobs') {
        db.autoapply_jobs.toArray()
            .then((rows) => {
                rows.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
                sendResponse({ status: 'success', data: rows });
            })
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_autoapply_job') {
        (async () => {
            const saved = await saveAutoApplyJobRecord(request.job || {});
            if (saved.execution_mode === 'immediate' && request.startImmediately !== false) {
                const runPromise = runAutoApplyQueue(saved.id).catch(console.error);
                await Promise.race([runPromise, sleep(150)]);
            }
            sendResponse({ status: 'success', data: await db.autoapply_jobs.get(saved.id) });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'start_autoapply_job') {
        (async () => {
            const job = await db.autoapply_jobs.get(request.jobId);
            if (!job) throw new Error('AutoApply job not found.');
            if (chrome.alarms) await chrome.alarms.clear(`autoapply_${job.id}`).catch(() => {});
            const runPromise = runAutoApplyQueue(job.id).catch(console.error);
            await Promise.race([runPromise, sleep(150)]);
            sendResponse({ status: 'success', data: await db.autoapply_jobs.get(job.id) });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'focus_autoapply_tab') {
        (async () => {
            const job = await db.autoapply_jobs.get(request.jobId);
            if (!job?.dedicated_tab_id) return sendResponse({ status: 'success', data: { focused: false } });
            const tab = await chrome.tabs.get(job.dedicated_tab_id).catch(() => null);
            if (!tab) return sendResponse({ status: 'success', data: { focused: false } });
            await focusTabAndWindow(tab);
            sendResponse({ status: 'success', data: { focused: true, tabId: tab.id } });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'pause_autoapply_job') {
        (async () => {
            const ctrl = activeAutoApplyQueues.get(request.jobId);
            if (ctrl) {
                ctrl.paused = true;
                if (ctrl.waitingResolve) {
                    const r = ctrl.waitingResolve;
                    ctrl.waitingResolve = null;
                    r('pause');
                }
            }
            await db.autoapply_jobs.update(request.jobId, { status: 'paused', updated_at: nowIso() });
            const updated = await db.autoapply_jobs.get(request.jobId);
            await broadcastAutoApplyState(updated);
            sendResponse({ status: 'success', data: updated });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'cancel_autoapply_job') {
        (async () => {
            const ctrl = activeAutoApplyQueues.get(request.jobId);
            if (ctrl) {
                ctrl.cancelled = true;
                if (ctrl.waitingResolve) {
                    const r = ctrl.waitingResolve;
                    ctrl.waitingResolve = null;
                    r('cancel');
                }
            }
            if (chrome.alarms) await chrome.alarms.clear(`autoapply_${request.jobId}`).catch(() => {});
            await db.autoapply_jobs.update(request.jobId, {
                status: 'cancelled',
                completed_at: nowIso(),
                updated_at: nowIso(),
            });
            const updated = await db.autoapply_jobs.get(request.jobId);
            await broadcastAutoApplyState(updated);
            sendResponse({ status: 'success', data: updated });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'delete_autoapply_job') {
        (async () => {
            const ctrl = activeAutoApplyQueues.get(request.jobId);
            if (ctrl) {
                ctrl.cancelled = true;
                if (ctrl.waitingResolve) {
                    const r = ctrl.waitingResolve;
                    ctrl.waitingResolve = null;
                    r('cancel');
                }
            }
            if (chrome.alarms) await chrome.alarms.clear(`autoapply_${request.jobId}`).catch(() => {});
            await db.autoapply_jobs.delete(request.jobId);
            await notifyPwaTabsDataUpdated({ reason: 'autoapply_updated' });
            sendResponse({ status: 'success' });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'retry_or_skip_autoapply_item') {
        (async () => {
            const { jobId, vacancyId, mode } = request;
            const job = await db.autoapply_jobs.get(jobId);
            if (!job) throw new Error('AutoApply job not found.');
            const ctrl = activeAutoApplyQueues.get(jobId);
            if (mode === 'skip') {
                if (ctrl?.waitingResolve) {
                    const r = ctrl.waitingResolve;
                    ctrl.waitingResolve = null;
                    r('skip');
                } else {
                    await updateAutoApplyItem(jobId, vacancyId, {
                        status: 'skipped',
                        error: 'Skipped manually from dashboard.',
                    });
                }
            } else {
                if (ctrl?.waitingResolve) {
                    const r = ctrl.waitingResolve;
                    ctrl.waitingResolve = null;
                    r('retry');
                } else {
                    await updateAutoApplyItem(jobId, vacancyId, {
                        status: 'pending',
                        current_step: null,
                        failed_step: null,
                        attention_reason: null,
                        error: null,
                        missing_required: [],
                        unmapped_fields: [],
                    });
                    if (request.runImmediately) {
                        runAutoApplyQueue(jobId).catch(console.error);
                    }
                }
            }
            sendResponse({ status: 'success', data: await db.autoapply_jobs.get(jobId) });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_form_selector_mapping') {
        (async () => {
            const { targetUrl, elementCode, selectorString } = request;
            const hostname = new URL(targetUrl).hostname.replace(/^www\./, '').toLowerCase();
            let platform = await findPlatformByHostname(hostname);
            if (!platform) {
                const firstPlat = await db.platforms_dict.toCollection().first();
                platform = firstPlat;
            }
            let elType = await db.selector_element_types_dict.where('code').equals(elementCode).first();
            if (!elType && elementCode === 'form_full_name') {
                const createdId = newId();
                await db.selector_element_types_dict.add({ id: createdId, code: 'form_full_name', name: 'Form: full name' });
                elType = await db.selector_element_types_dict.get(createdId);
            }
            if (!platform || !elType) throw new Error('Platform or element type not found.');
            await saveSpecificSelector(platform.id, hostname, elType.id, selectorString, 'manual');
            sendResponse({ status: 'success', data: { hostname, elementCode, selectorString } });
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

    if (request.action === 'get_ai_history') {
        listAiCallHistory({ taskType: request.taskType || null, limit: request.limit || 100 })
            .then((rows) => sendResponse({ status: 'success', data: rows }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_ai_history') {
        saveAiCallHistoryEntry(request.entry || {})
            .then((saved) => sendResponse({ status: 'success', data: saved }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'update_ai_history_feedback') {
        updateAiHistoryFeedback(request.id, request.rating)
            .then((ok) => sendResponse({ status: 'success', data: { updated: ok } }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'clear_ai_history') {
        clearAiCallHistory()
            .then(() => sendResponse({ status: 'success' }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_storage_weight') {
        calculateStorageWeight()
            .then((w) => sendResponse({ status: 'success', data: w }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_selectors') {
        Promise.all([
            db.selectors.toArray(),
            db.selector_tasks_dict.toArray(),
            db.selector_element_types_dict.toArray(),
        ])
            .then(([selectors, tasks, elementTypes]) =>
                sendResponse({ status: 'success', data: { selectors, tasks, elementTypes } })
            )
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_selector') {
        (async () => {
            let saved;
            if (request.id) {
                saved = await saveSelectorManual(request.id, request.selectorString);
            } else {
                const taskId = request.taskId || taskForElementType(request.elementTypeId);
                await saveSpecificSelector(
                    request.platformId,
                    request.urlPattern || null,
                    request.elementTypeId,
                    request.selectorString,
                    'manual'
                );
                saved = (await db.selectors.where('[platform_id+task_id+element_type_id]')
                    .equals([request.platformId, taskId, request.elementTypeId]).toArray())
                    .find((s) => (s.url_pattern ?? null) === (request.urlPattern || null));
            }
            await notifyPwaTabsDataUpdated({ reason: 'selectors_updated' });
            sendResponse({ status: 'success', data: saved });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'rollback_selector') {
        rollbackSelector(request.id)
            .then(async (ok) => {
                await notifyPwaTabsDataUpdated({ reason: 'selectors_updated' });
                sendResponse({ status: 'success', data: { rolledBack: ok } });
            })
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'share_selector') {
        (async () => {
            const row = await db.selectors.get(request.id);
            if (!row || !row.selector_string?.trim()) {
                throw new Error('Selector not found or empty.');
            }
            const res = await submitSelectorProposal({
                platformId: row.platform_id,
                taskId: row.task_id,
                elementTypeId: row.element_type_id,
                urlPattern: row.url_pattern || null,
                kind: row.selector_kind || 'css',
                selectorString: row.selector_string,
            });
            sendResponse({ status: 'success', data: res });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_form_map') {
        getVacancyFormMap(request.vacancyId)
            .then((row) => sendResponse({ status: 'success', data: row || null }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_form_map') {
        saveVacancyFormMap(request.formMap || {})
            .then((saved) => sendResponse({ status: 'success', data: saved }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'get_custom_answers') {
        listCustomAnswers(request.profileId || null)
            .then((rows) => sendResponse({ status: 'success', data: rows }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'save_custom_answer') {
        upsertCustomAnswer(request.customAnswer || {})
            .then((saved) => sendResponse({ status: 'success', data: saved }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'delete_custom_answer') {
        deleteCustomAnswer(request.id)
            .then(() => sendResponse({ status: 'success' }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'probe_vacancy_form') {
        probeVacancyForm(request.vacancyId, {
            profileId: request.profileId || null,
            maxSteps: request.maxSteps || 8,
        })
            .then((savedMap) => sendResponse({ status: 'success', data: savedMap }))
            .catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    if (request.action === 'bulk_probe_forms') {
        (async () => {
            const ids = [...new Set((request.vacancyIds || []).filter(Boolean))];
            const results = [];
            for (const vid of ids) {
                try {
                    const map = await probeVacancyForm(vid, {
                        profileId: request.profileId || null,
                        maxSteps: request.maxSteps || 8,
                    });
                    results.push({ vacancyId: vid, status: map.status, totalSteps: map.total_steps, stoppedReason: map.stopped_reason });
                } catch (err) {
                    results.push({ vacancyId: vid, status: 'error', error: err.message });
                }
            }
            sendResponse({ status: 'success', data: results });
        })().catch((err) => sendResponse({ status: 'error', message: err.message }));
        return true;
    }

    sendResponse({
        status: 'error',
        message: `Unsupported extension action "${request?.action || 'unknown'}". Rebuild and reload the AutoOffer extension at chrome://extensions.`,
    });
    return false;
});