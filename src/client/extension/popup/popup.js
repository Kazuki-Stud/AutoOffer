import { db } from '../database/database.js';
import { deleteVacancy, ensureDefaultProfile, hasAiConsent, recordAiConsent, SPEED_PRESET_TIMINGS } from '../database/repository.js';
import { seedDatabase } from '../database/seed.js';

const PWA_DEFAULT_URL = 'https://kazuki-stud.github.io/AutoOffer/';

const STORAGE_KEYS = [
    'preferred_locale',
    'preferred_theme',
    'automation_websites',
    'automation_roles',
    'automation_limit',
    'automation_profile_id',
    'automation_job_id',
    'automation_job_baseline',
];

function applyTheme(theme) {
    const clean = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', clean);
    const schemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (schemeMeta) schemeMeta.content = clean;
    localStorage.setItem('ao_popup_theme', clean);
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) {
        btn.setAttribute('aria-pressed', clean === 'dark' ? 'true' : 'false');
        btn.title = clean === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme';
    }
}

let currentCustomJobs = [];
let selectedJobBaseline = null;

async function getHydratedProfile(profileId = null) {
    let profileRow = profileId ? await db.user_profiles.get(profileId) : null;
    if (!profileRow) profileRow = await ensureDefaultProfile();

    const pData = await db.personal_data.where('profile_id').equals(profileRow.id).first();
    const resume = await db.resumes.where('profile_id').equals(profileRow.id).first();
    const prefs = await db.search_preferences.where('profile_id').equals(profileRow.id).first();
    const skillRows = resume?.skill_ids?.length ? await db.skills.bulkGet(resume.skill_ids) : [];

    return {
        profile_id: profileRow.id,
        profile_name: profileRow.name,
        first_name: pData?.first_name || '',
        last_name: pData?.last_name || '',
        email: pData?.email || '',
        headline: resume?.title || '',
        skills: skillRows.filter(Boolean).map((s) => s.name).join(', '),
        roles: (prefs?.roles || []).join(', '),
        locations: (prefs?.locations || []).join(', '),
        keywords: (prefs?.keywords || []).join(', '),
    };
}

async function applyTranslations(lang) {
    document.documentElement.lang = lang || 'en';
    try {
        const url = chrome.runtime.getURL('_locales/' + lang + '/messages.json');
        const response = await fetch(url);
        const messages = await response.json();
        document.querySelectorAll('[data-i18n]').forEach((node) => {
            const key = node.getAttribute('data-i18n');
            if (key && messages[key]) node.textContent = messages[key].message;
        });
    } catch {}
}

function showInlineFeedback(elId, text, isError = false) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.textContent = text;
    el.className = isError ? 'inline-feedback error' : 'inline-feedback';
    el.style.display = 'block';
    clearTimeout(el._timer);
    el._timer = setTimeout(() => { el.style.display = 'none'; }, 3200);
}

async function updateVacancyCount() {
    const statusElement = document.getElementById('status');
    if (!statusElement) return;
    try {
        const count = await db.local_vacancies.count();
        statusElement.textContent = String(count);
    } catch (err) {
        if (err instanceof Error) statusElement.textContent = err.message;
    }
}

function updateHeaderStatusPill(activity) {
    const pill = document.getElementById('header-bg-status-pill');
    const txt = document.getElementById('header-bg-status-text');
    if (!pill || !txt) return;
    const state = activity?.state || 'idle';
    const label = activity?.label || 'Idle';
    const detail = activity?.detail ? `: ${activity.detail}` : '';
    pill.className = `header-status-pill header-status-pill--${state}`;
    txt.textContent = label;
    pill.title = `${label}${detail}`;
}

async function updateSystemMetrics() {
    chrome.runtime.sendMessage({ action: 'get_background_status' }, (response) => {
        if (chrome.runtime.lastError || !response?.success) return;
        const weightEl = document.getElementById('badge-weight');
        const jobEl = document.getElementById('badge-job-status');
        const privEl = document.getElementById('badge-private-mode');
        if (weightEl) weightEl.textContent = response.storageWeight;
        if (jobEl) {
            jobEl.textContent = response.isRunning ? (response.activeJobTitle || 'Running') : 'Idle';
            jobEl.classList.toggle('status-value--active', Boolean(response.isRunning));
        }
        if (privEl) {
            privEl.textContent = response.privateUseOnly ? 'ON' : 'OFF';
            privEl.classList.toggle('status-value--active', Boolean(response.privateUseOnly));
        }
        if (response.activity) {
            updateHeaderStatusPill(response.activity);
        }
    });
}

function setAutomationStatus(text, isError = false, showRunnerToast = true) {
    const autoStatus = document.getElementById('automation-status');
    if (autoStatus) autoStatus.textContent = text;
    if (showRunnerToast) showInlineFeedback('runner-feedback', text, isError);
}

function initTabs() {
    const tabLinks = document.querySelectorAll('.tab-link');
    tabLinks.forEach((btn) => {
        btn.addEventListener('click', () => {
            tabLinks.forEach((b) => {
                b.classList.remove('active');
                b.setAttribute('aria-selected', 'false');
            });
            document.querySelectorAll('.tab-pane').forEach((p) => { p.style.display = 'none'; });
            btn.classList.add('active');
            btn.setAttribute('aria-selected', 'true');
            const targetPane = document.getElementById(btn.getAttribute('data-tab'));
            if (targetPane) targetPane.style.display = 'flex';
        });
    });
}

async function loadProfileDropdown(preferredId = null) {
    const selectEl = document.getElementById('runner-profile-select');
    if (!selectEl) return;
    const def = await ensureDefaultProfile();
    const profiles = await db.user_profiles.toArray();
    const targetId = preferredId || selectEl.value;
    selectEl.replaceChildren();
    for (const prof of profiles) {
        const pData = await db.personal_data.where('profile_id').equals(prof.id).first();
        const opt = document.createElement('option');
        opt.value = prof.id;
        const fullName = pData ? `${pData.first_name || ''} ${pData.last_name || ''}`.trim() : '';
        opt.textContent = fullName || prof.name || 'Default Profile';
        selectEl.appendChild(opt);
    }
    if (targetId && profiles.some((p) => p.id === targetId)) {
        selectEl.value = targetId;
    } else if (def?.id) {
        selectEl.value = def.id;
    }
}

async function loadCustomJobs() {
    currentCustomJobs = await db.automation_jobs.toArray();
    const selectEl = document.getElementById('job-select');
    if (!selectEl) return;
    const prevVal = selectEl.value;
    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = 'Quick Run (Saved Selection)';
    selectEl.replaceChildren(defaultOpt);
    for (const j of currentCustomJobs) {
        const opt = document.createElement('option');
        opt.value = j.id;
        const title = j.title || 'Untitled Job';
        opt.dataset.baseTitle = title;
        opt.textContent = title;
        selectEl.appendChild(opt);
    }
    if (prevVal && currentCustomJobs.some((j) => j.id === prevVal)) {
        selectEl.value = prevVal;
    }
}

function getActiveSelectedJob() {
    const jobId = document.getElementById('job-select')?.value;
    return jobId ? currentCustomJobs.find((j) => j.id === jobId) || null : null;
}

function normRoles(raw) {
    return (raw || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ');
}

function normSites(raw) {
    return (raw || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .join('\n');
}

function readCurrentRunnerState() {
    return {
        websites: normSites(document.getElementById('target-websites')?.value || ''),
        profileId: document.getElementById('runner-profile-select')?.value || '',
        roles: normRoles(document.getElementById('runner-roles-input')?.value || ''),
        limit: Number(document.getElementById('pagination-limit')?.value || 2),
    };
}

async function isSelectedJobModified() {
    const job = getActiveSelectedJob();
    if (!job || !selectedJobBaseline || selectedJobBaseline.id !== job.id) return false;
    const cur = readCurrentRunnerState();
    return (
        cur.websites !== selectedJobBaseline.websites ||
        cur.profileId !== selectedJobBaseline.profileId ||
        cur.roles !== selectedJobBaseline.roles ||
        cur.limit !== selectedJobBaseline.limit
    );
}

async function updateModifiedFlag() {
    const selectEl = document.getElementById('job-select');
    const modified = await isSelectedJobModified();
    if (selectEl) {
        for (const opt of selectEl.options) {
            if (!opt.value) continue;
            const base = opt.dataset.baseTitle || opt.textContent.replace(/ - MODIFIED$/, '');
            opt.dataset.baseTitle = base;
            opt.textContent = (opt.value === selectEl.value && modified) ? `${base} - MODIFIED` : base;
        }
    }
    if (!modified) {
        const promptEl = document.getElementById('save-modified-job-prompt');
        if (promptEl) promptEl.hidden = true;
    }
}

async function renderRunnerSummary(websitesStr, profileId, { syncRolesFromSource = false } = {}) {
    const websitesDisplay = document.getElementById('runner-websites-display');
    const rolesInput = document.getElementById('runner-roles-input');
    const filtersHint = document.getElementById('runner-filters-hint');

    if (websitesDisplay) {
        websitesDisplay.replaceChildren();
        const websites = (websitesStr || '').split('\n').map((s) => s.trim()).filter(Boolean);
        if (!websites.length) {
            const emptyMsg = document.createElement('span');
            emptyMsg.style.cssText = 'font-size: 11px; color: var(--text-muted);';
            emptyMsg.textContent = 'No websites selected — add from Platforms tab or select a Job';
            websitesDisplay.replaceChildren(emptyMsg);
        } else {
            const platforms = await db.platforms_dict.toArray();
            for (const url of websites) {
                const match = platforms.find((p) => p.url === url || ('https://' + p.code) === url);
                const chip = document.createElement('div');
                chip.className = 'website-icon-chip';
                const name = match ? (match.name || match.code) : url;

                const sym = document.createElement('span');
                sym.className = 'website-icon-symbol';
                sym.textContent = name.charAt(0).toUpperCase();

                const ns = document.createElement('span');
                ns.textContent = `${name}${match?.permission_status === 'granted' ? '' : ' (Manual)'}`;

                const rmBtn = document.createElement('button');
                rmBtn.type = 'button';
                rmBtn.className = 'chip-remove-btn';
                rmBtn.title = 'Remove website';
                rmBtn.textContent = '×';
                rmBtn.addEventListener('click', async () => {
                    const area = document.getElementById('target-websites');
                    const next = websites.filter((u) => u !== url).join('\n');
                    area.value = next;
                    await chrome.storage.local.set({ automation_websites: next });
                    await renderRunnerSummary(next, document.getElementById('runner-profile-select').value);
                });

                chip.append(sym, ns, rmBtn);
                websitesDisplay.appendChild(chip);
            }
        }
    }

    const pObj = await getHydratedProfile(profileId || null);
    const activeJob = getActiveSelectedJob();
    if (rolesInput && (syncRolesFromSource || !rolesInput.value.trim())) {
        rolesInput.value = activeJob?.roles || pObj.roles || pObj.skills || '';
        await chrome.storage.local.set({ automation_roles: rolesInput.value });
    }
    if (filtersHint) {
        const locVal = activeJob?.locations || pObj.locations || '';
        const kwVal = activeJob?.keywords || pObj.keywords || '';
        const parts = [];
        if (locVal) parts.push(`Locations: ${locVal}`);
        if (kwVal) parts.push(`Keywords: ${kwVal}`);
        filtersHint.textContent = parts.join(' | ');
    }
    await updateModifiedFlag();
}

async function applySelectedJob(job) {
    const websitesArea = document.getElementById('target-websites');
    const limitInput = document.getElementById('pagination-limit');
    const profileSelect = document.getElementById('runner-profile-select');
    const rolesInput = document.getElementById('runner-roles-input');

    if (websitesArea) websitesArea.value = job.websites || '';
    if (limitInput) limitInput.value = job.limit || 2;
    if (profileSelect && job.profile_id) {
        const hasOption = Array.from(profileSelect.options).some((o) => o.value === job.profile_id);
        if (hasOption) profileSelect.value = job.profile_id;
    }

    const pObj = await getHydratedProfile(profileSelect?.value || null);
    const nextRoles = job.roles || pObj.roles || pObj.skills || '';
    if (rolesInput) rolesInput.value = nextRoles;

    await chrome.storage.local.set({
        automation_job_id: job.id || '',
        automation_websites: job.websites || '',
        automation_roles: nextRoles,
        automation_limit: job.limit || 2,
        automation_profile_id: profileSelect?.value || '',
    });
    await renderRunnerSummary(job.websites || '', profileSelect?.value || '', { syncRolesFromSource: true });
    selectedJobBaseline = { id: job.id, ...readCurrentRunnerState() };
    await chrome.storage.local.set({ automation_job_baseline: selectedJobBaseline });
    await updateModifiedFlag();
}

async function renderPlatformsRegistryList() {
    const listEl = document.getElementById('platforms-registry-list');
    const countBadge = document.getElementById('platform-count-badge');
    if (!listEl) return;

    listEl.replaceChildren();
    const platforms = await db.platforms_dict.toArray();
    const allSelectors = await db.selectors.where('is_active').equals(1).toArray();
    const elementTypes = await db.selector_element_types_dict.toArray();
    if (countBadge) countBadge.textContent = platforms.length + ' platforms';

    for (const p of platforms) {
        const detailsEl = document.createElement('details');
        detailsEl.className = 'accordion-item';
        const summaryEl = document.createElement('summary');
        summaryEl.className = 'accordion-summary';

        const titleWrapper = document.createElement('div');
        titleWrapper.className = 'accordion-title-wrapper';
        titleWrapper.innerHTML = '<span class="accordion-arrow">▶</span>';
        const titleSpan = document.createElement('span');
        titleSpan.className = 'platform-row-title';
        titleSpan.textContent = `${p.name || p.code} [${p.permission_status || 'none'}]`;
        titleWrapper.appendChild(titleSpan);

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'platform-row-actions';

        const useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'action-btn-sm';
        useBtn.textContent = 'Use';
        useBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const area = document.getElementById('target-websites');
            const lines = area.value.trim().split('\n').filter(Boolean);
            const target = p.url || ('https://' + p.code);
            if (!lines.includes(target)) {
                lines.push(target);
                area.value = lines.join('\n');
                await chrome.storage.local.set({ automation_websites: area.value });
                await renderRunnerSummary(area.value, document.getElementById('runner-profile-select').value);
            }
            document.getElementById('tab-btn-jobs')?.click();
        });

        const autoFixBtn = document.createElement('button');
        autoFixBtn.type = 'button';
        autoFixBtn.className = 'action-btn-sm';
        autoFixBtn.textContent = 'AutoFix';
        autoFixBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            autoFixBtn.disabled = true;
            autoFixBtn.textContent = '...';
            chrome.runtime.sendMessage({
                action: 'auto_fix_platform_selectors', platformId: p.id, hostname: p.code, url: p.url || ('https://' + p.code),
            }, async (res) => {
                autoFixBtn.disabled = false;
                autoFixBtn.textContent = 'AutoFix';
                if (res?.success) {
                    showInlineFeedback('platforms-feedback', `Discovered selectors for ${p.name || p.code}.`);
                    await renderPlatformsRegistryList();
                    await updateSystemMetrics();
                } else {
                    showInlineFeedback('platforms-feedback', res?.error || 'AutoFix failed.', true);
                }
            });
        });

        const aiFixBtn = document.createElement('button');
        aiFixBtn.type = 'button';
        aiFixBtn.className = 'action-btn-sm';
        aiFixBtn.textContent = 'AI Fix';
        aiFixBtn.title = 'Ask AI to diagnose and repair selectors on the active tab';
        aiFixBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            aiFixBtn.disabled = true;
            aiFixBtn.textContent = '...';
            chrome.runtime.sendMessage({
                action: 'ai_repair_platform_selectors',
                platformId: p.id,
                hostname: p.code,
            }, (res) => {
                aiFixBtn.disabled = false;
                aiFixBtn.textContent = 'AI Fix';
                if (!res?.success) {
                    showInlineFeedback('platforms-feedback', res?.error || 'AI selector repair failed.', true);
                    return;
                }
                showSelectorDiffPanel(p, res);
            });
        });

        const shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'action-btn-sm';
        shareBtn.textContent = 'Share';
        shareBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            shareBtn.disabled = true;
            shareBtn.textContent = '...';
            chrome.runtime.sendMessage({ action: 'share_platform_selectors', platformId: p.id }, (res) => {
                shareBtn.disabled = false;
                if (res?.success) {
                    shareBtn.textContent = `Sent (${res.submittedCount})`;
                    showInlineFeedback('platforms-feedback', `Submitted ${res.submittedCount} selector(s) for review.`);
                    setTimeout(() => { shareBtn.textContent = 'Share'; }, 2500);
                } else {
                    shareBtn.textContent = 'Share';
                    showInlineFeedback('platforms-feedback', res?.error || 'Could not submit selectors.', true);
                }
            });
        });

        actionsDiv.append(useBtn, autoFixBtn, aiFixBtn, shareBtn);
        summaryEl.append(titleWrapper, actionsDiv);
        detailsEl.appendChild(summaryEl);

        const selectorsContainer = document.createElement('div');
        selectorsContainer.className = 'selectors-box accordion-content';
        const platformSelectors = allSelectors.filter((s) => s.platform_id === p.id || s.url_pattern === p.code);

        for (const et of elementTypes) {
            const matched = platformSelectors.find((s) => s.element_type_id === et.id);
            const g = document.createElement('div');
            g.className = 'form-group';
            const inputId = `selector-${p.code}-${et.code}`;
            const lbl = document.createElement('label');
            lbl.htmlFor = inputId;
            lbl.textContent = et.name + ':';
            const ig = document.createElement('div');
            ig.className = 'inline-input-group';
            const inp = document.createElement('input');
            inp.id = inputId;
            inp.type = 'text';
            inp.value = matched ? matched.selector_string : '';

            const pickBtn = document.createElement('button');
            pickBtn.type = 'button';
            pickBtn.className = 'action-btn-sm pick-selector-btn';
            pickBtn.title = `Pick ${et.name} element on active page`;
            pickBtn.setAttribute('aria-label', `Pick ${et.name} element on page`);
            pickBtn.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
            pickBtn.addEventListener('click', () => {
                chrome.runtime.sendMessage({
                    action: 'start_selector_picker',
                    platformId: p.id,
                    hostname: p.code,
                    elementTypeId: et.id,
                    fieldLabel: `${p.name || p.code} · ${et.name}`,
                }, (res) => {
                    if (res?.success) {
                        showInlineFeedback('platforms-feedback', `Picker active on page — click target for "${et.name}".`);
                    } else {
                        showInlineFeedback('platforms-feedback', res?.error || 'Could not start picker on active tab.', true);
                    }
                });
            });

            const sb = document.createElement('button');
            sb.type = 'button';
            sb.className = 'action-btn-sm';
            sb.textContent = 'Save';
            sb.addEventListener('click', () => {
                sb.disabled = true;
                chrome.runtime.sendMessage({
                    action: 'update_specific_selector',
                    platformId: p.id,
                    hostname: p.code,
                    elementTypeId: et.id,
                    selectorString: inp.value.trim(),
                }, (res) => {
                    sb.disabled = false;
                    if (res?.success) {
                        showInlineFeedback('platforms-feedback', `Saved ${et.name} for ${p.code}.`);
                        updateSystemMetrics();
                    } else {
                        showInlineFeedback('platforms-feedback', res?.error || 'Failed to save selector.', true);
                    }
                });
            });
            ig.append(inp, pickBtn, sb);
            g.append(lbl, ig);
            selectorsContainer.appendChild(g);
        }
        detailsEl.appendChild(selectorsContainer);
        listEl.appendChild(detailsEl);
    }
}

function showSelectorDiffPanel(platform, res) {
    const panel = document.getElementById('ai-selector-diff-panel');
    const titleEl = document.getElementById('ai-selector-diff-title');
    const bodyEl = document.getElementById('ai-selector-diff-body');
    const saveBtn = document.getElementById('ai-selector-save-btn');
    const discardBtn = document.getElementById('ai-selector-discard-btn');
    if (!panel || !bodyEl || !saveBtn || !discardBtn) return;

    const validLabel = res.validation?.isValid
        ? `Valid (${res.validation.count} cards matched)`
        : `Unverified (${res.validation?.error || 'review carefully'})`;
    titleEl.textContent = `AI Repair (${res.modelUsed}) · ${validLabel}`;
    bodyEl.replaceChildren();

    if (!res.diffs?.length) {
        const empty = document.createElement('div');
        empty.textContent = 'AI did not propose any selector changes.';
        bodyEl.appendChild(empty);
    } else {
        for (const d of res.diffs) {
            const row = document.createElement('div');
            row.className = 'popup-selector-diff-row';
            const lbl = document.createElement('strong');
            lbl.textContent = d.target;
            const oldSpan = document.createElement('span');
            oldSpan.className = 'popup-diff-old';
            oldSpan.textContent = `- ${d.oldSelector || '(none)'}`;
            const newSpan = document.createElement('span');
            newSpan.className = 'popup-diff-new';
            newSpan.textContent = `+ ${d.newSelector}`;
            row.append(lbl, oldSpan, newSpan);
            bodyEl.appendChild(row);
        }
    }

    panel.hidden = false;
    saveBtn.disabled = !res.diffs?.length;
    saveBtn.onclick = () => {
        saveBtn.disabled = true;
        chrome.runtime.sendMessage({
            action: 'apply_repaired_selectors',
            platformId: platform.id,
            hostname: platform.code,
            diffs: res.diffs,
        }, async (saveRes) => {
            panel.hidden = true;
            if (saveRes?.success) {
                showInlineFeedback('platforms-feedback', `Saved ${res.diffs.length} repaired selector(s) with rollback.`);
                await renderPlatformsRegistryList();
            } else {
                showInlineFeedback('platforms-feedback', saveRes?.error || 'Failed saving selectors.', true);
            }
        });
    };
    discardBtn.onclick = () => {
        panel.hidden = true;
    };
}

document.addEventListener('DOMContentLoaded', async () => {
    initTabs();
    try { await seedDatabase(); } catch (e) { console.error(e); }

    const extIdInput = document.getElementById('extension-id-display');
    if (extIdInput && chrome?.runtime?.id) {
        extIdInput.value = chrome.runtime.id;
    }

    const data = await chrome.storage.local.get(STORAGE_KEYS);
    const systemTheme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    applyTheme(data.preferred_theme || localStorage.getItem('ao_popup_theme') || systemTheme);
    const currentLang = data.preferred_locale || 'en';
    const langSelect = document.getElementById('lang-select');
    if (langSelect) langSelect.value = currentLang;

    await loadProfileDropdown(data.automation_profile_id || null);
    await loadCustomJobs();

    const jobSelect = document.getElementById('job-select');
    if (data.automation_job_id && currentCustomJobs.some((j) => j.id === data.automation_job_id)) {
        jobSelect.value = data.automation_job_id;
    }
    if (data.automation_websites) document.getElementById('target-websites').value = data.automation_websites;
    if (data.automation_roles !== undefined) document.getElementById('runner-roles-input').value = data.automation_roles;
    if (data.automation_limit) document.getElementById('pagination-limit').value = data.automation_limit;

    await renderRunnerSummary(
        document.getElementById('target-websites').value,
        document.getElementById('runner-profile-select').value,
        { syncRolesFromSource: data.automation_roles === undefined }
    );
    const restoredJob = getActiveSelectedJob();
    if (restoredJob) {
        if (data.automation_job_baseline && data.automation_job_baseline.id === restoredJob.id) {
            selectedJobBaseline = data.automation_job_baseline;
        } else {
            selectedJobBaseline = { id: restoredJob.id, ...readCurrentRunnerState() };
            await chrome.storage.local.set({ automation_job_baseline: selectedJobBaseline });
        }
        await updateModifiedFlag();
    }
    await renderPlatformsRegistryList();
    await loadPopupResumes(document.getElementById('runner-profile-select')?.value);
    await refreshAutoApplyQueueCard();
    await applyTranslations(currentLang);
    await updateVacancyCount();
    await updateSystemMetrics();

    setInterval(() => {
        updateSystemMetrics();
        refreshAutoApplyQueueCard();
    }, 1800);

    document.getElementById('collect-and-apply-toggle')?.addEventListener('change', (e) => {
        const box = document.getElementById('collect-autoapply-options');
        if (box) box.hidden = !e.target.checked;
    });

    document.getElementById('popup-aa-refresh-btn')?.addEventListener('click', async () => {
        await refreshAutoApplyQueueCard();
        await updateSystemMetrics();
    });

    jobSelect?.addEventListener('change', async () => {
        const job = currentCustomJobs.find((j) => j.id === jobSelect.value);
        if (job) {
            await applySelectedJob(job);
        } else {
            selectedJobBaseline = null;
            await chrome.storage.local.set({ automation_job_id: '', automation_job_baseline: null });
            await renderRunnerSummary(
                document.getElementById('target-websites').value,
                document.getElementById('runner-profile-select').value
            );
        }
    });

    document.getElementById('runner-profile-select')?.addEventListener('change', async (e) => {
        await chrome.storage.local.set({ automation_profile_id: e.target.value });
        const hasSavedJob = Boolean(getActiveSelectedJob());
        await renderRunnerSummary(document.getElementById('target-websites').value, e.target.value, {
            syncRolesFromSource: !hasSavedJob,
        });
        await loadPopupResumes(e.target.value);
    });

    document.getElementById('runner-roles-input')?.addEventListener('input', async (e) => {
        await chrome.storage.local.set({ automation_roles: e.target.value });
        await updateModifiedFlag();
    });

    document.getElementById('pagination-limit')?.addEventListener('input', async (e) => {
        const val = Number(e.target.value);
        if (Number.isInteger(val) && val >= 1) {
            await chrome.storage.local.set({ automation_limit: val });
        }
        await updateModifiedFlag();
    });

    document.getElementById('save-modified-job-btn')?.addEventListener('click', async () => {
        const job = getActiveSelectedJob();
        const promptEl = document.getElementById('save-modified-job-prompt');
        if (!job) {
            if (promptEl) promptEl.hidden = true;
            return;
        }
        const updatedJob = {
            ...job,
            websites: normSites(document.getElementById('target-websites')?.value || ''),
            profile_id: document.getElementById('runner-profile-select')?.value || job.profile_id,
            roles: normRoles(document.getElementById('runner-roles-input')?.value || ''),
            limit: Number(document.getElementById('pagination-limit')?.value || job.limit || 2),
        };
        await db.automation_jobs.put(updatedJob);
        await loadCustomJobs();
        document.getElementById('job-select').value = updatedJob.id;
        selectedJobBaseline = { id: updatedJob.id, ...readCurrentRunnerState() };
        await chrome.storage.local.set({ automation_job_baseline: selectedJobBaseline });
        if (promptEl) promptEl.hidden = true;
        await updateModifiedFlag();
        showInlineFeedback('runner-feedback', `Saved changes to "${updatedJob.title || 'Job'}".`);
    });

    document.getElementById('dismiss-modified-job-btn')?.addEventListener('click', () => {
        const promptEl = document.getElementById('save-modified-job-prompt');
        if (promptEl) promptEl.hidden = true;
    });
});

function openDashboard() {
    const extId = chrome?.runtime?.id;
    const targetUrl = extId ? `${PWA_DEFAULT_URL}?extId=${encodeURIComponent(extId)}` : PWA_DEFAULT_URL;
    chrome.tabs.create({ url: targetUrl });
}

document.getElementById('open-pwa-btn')?.addEventListener('click', openDashboard);
document.getElementById('open-pwa-runner-btn')?.addEventListener('click', openDashboard);

document.getElementById('copy-ext-id-btn')?.addEventListener('click', async () => {
    const val = document.getElementById('extension-id-display')?.value;
    if (!val) return;
    await navigator.clipboard.writeText(val);
    const btn = document.getElementById('copy-ext-id-btn');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
});

document.getElementById('theme-toggle-btn')?.addEventListener('click', async () => {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    await chrome.storage.local.set({ preferred_theme: next });
});

document.getElementById('lang-select')?.addEventListener('change', async (e) => {
    await chrome.storage.local.set({ preferred_locale: e.target.value });
    await applyTranslations(e.target.value);
});

document.getElementById('save-current-vacancy-btn')?.addEventListener('click', () => {
    const btn = document.getElementById('save-current-vacancy-btn');
    btn.disabled = true;
    setAutomationStatus('Saving current vacancy...');
    chrome.runtime.sendMessage({ action: 'save_current_vacancy' }, async (res) => {
        btn.disabled = false;
        setAutomationStatus(
            res?.success ? 'Saved current vacancy locally.' : (res?.error || 'Could not save vacancy.'),
            !res?.success
        );
        await updateVacancyCount();
        await updateSystemMetrics();
    });
});

document.getElementById('start-automation')?.addEventListener('click', async () => {
    const websitesText = document.getElementById('target-websites').value.trim();
    const rawLimit = document.getElementById('pagination-limit').value;
    const limit = Number(rawLimit);
    const profileId = document.getElementById('runner-profile-select').value;
    const activeJob = currentCustomJobs.find((j) => j.id === document.getElementById('job-select').value);

    const pObj = await getHydratedProfile(profileId || null);
    const rolesText = (document.getElementById('runner-roles-input')?.value || activeJob?.roles || pObj.roles || pObj.skills || '').trim();
    const locationsText = (activeJob?.locations || pObj.locations || '').trim();
    const keywordsText = (activeJob?.keywords || pObj.keywords || '').trim();

    const websites = websitesText.split('\n').map((s) => s.trim()).filter(Boolean);
    const roles = rolesText.split(',').map((s) => s.trim()).filter(Boolean);
    const locations = locationsText.split(',').map((s) => s.trim()).filter(Boolean);
    const keywords = keywordsText.split(',').map((s) => s.trim()).filter(Boolean);

    if (!websites.length) {
        setAutomationStatus('Error: Select at least one website first.', true);
        return;
    }
    if (!roles.length) {
        setAutomationStatus('Error: Role list is empty. Set target roles in Dashboard.', true);
        return;
    }
    if (!Number.isInteger(limit) || limit < 1) {
        setAutomationStatus('Error: Page limit must be at least 1.', true);
        return;
    }

    await chrome.storage.local.set({
        automation_websites: websitesText,
        automation_roles: rolesText,
        automation_limit: limit,
        automation_profile_id: profileId,
    });
    setAutomationStatus('Starting automation workflow...');

    const modified = await isSelectedJobModified();
    if (modified && activeJob) {
        const promptEl = document.getElementById('save-modified-job-prompt');
        const promptTxt = document.getElementById('save-modified-job-text');
        if (promptTxt) promptTxt.textContent = `Save changes to "${activeJob.title || 'Job'}"?`;
        if (promptEl) promptEl.hidden = false;
    }

    const collectAndApply = Boolean(document.getElementById('collect-and-apply-toggle')?.checked);
    const coverMode = document.getElementById('popup-aa-cover')?.value || 'local_template';
    if (collectAndApply && coverMode === 'generate_ai') {
        const activeAi = await db.ai_configurations.where('is_active').equals(1).first();
        const isRemote = activeAi && activeAi.provider_name !== 'local' && activeAi.provider_name !== 'local_cosine';
        if (isRemote && !(await hasAiConsent())) {
            const ok = confirm('GDPR Consent: Allow sending sanitized vacancy descriptions and resume text (without personal contact info) to your configured remote AI provider?');
            if (!ok) {
                setAutomationStatus('Cancelled: GDPR AI consent required for AI cover letter mode.', true);
                return;
            }
            await recordAiConsent('1.0');
        }
    }

    const speed = document.getElementById('popup-aa-speed')?.value || 'balanced';
    chrome.runtime.sendMessage({
        action: 'start_automation_workflow',
        config: {
            websites,
            roles,
            locations,
            keywords,
            paginationLimit: limit,
            fieldsMode: activeJob?.fields_mode || 'all',
            jobTitle: activeJob?.title || 'Quick Automation',
            profileId,
            collectAndApply,
            autoapplyConfig: collectAndApply
                ? {
                    resume_id: document.getElementById('popup-aa-resume')?.value || null,
                    field_fill_scope: document.getElementById('popup-aa-scope')?.value || 'all_possible',
                    submission_mode: document.getElementById('popup-aa-submit')?.value || 'step_through',
                    cover_letter_mode: coverMode,
                    timings: { preset: speed, ...(SPEED_PRESET_TIMINGS[speed] || SPEED_PRESET_TIMINGS.balanced) },
                }
                : null,
        },
    }, (res) => {
        if (res && !res.success) setAutomationStatus('Error: ' + res.error, true);
        updateSystemMetrics();
    });
});

document.getElementById('stop-automation')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'stop_automation_workflow' }, () => {
        setAutomationStatus('Automation stopped.');
        updateSystemMetrics();
    });
});

chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action === 'automation_status_update' || msg.action === 'automation_skipped_board') {
        setAutomationStatus(msg.message);
        updateSystemMetrics();
    } else if (msg.action === 'automation_completed') {
        setAutomationStatus(msg.message);
        updateVacancyCount();
        updateSystemMetrics();
        refreshAutoApplyQueueCard();
    } else if (msg.action === 'automation_failed') {
        setAutomationStatus('Failed: ' + msg.error, true);
        updateVacancyCount();
        updateSystemMetrics();
    } else if (msg.action === 'background_status_changed') {
        updateHeaderStatusPill(msg.activity);
        updateSystemMetrics();
    } else if (msg.action === 'autoapply_progress') {
        refreshAutoApplyQueueCard();
        updateSystemMetrics();
    } else if (msg.action === 'selector_picker_saved') {
        renderPlatformsRegistryList();
    }
});

async function loadPopupResumes(profileId) {
    const sel = document.getElementById('popup-aa-resume');
    if (!sel) return;
    const rows = profileId ? await db.resumes.where('profile_id').equals(profileId).toArray() : await db.resumes.toArray();
    sel.replaceChildren();
    if (!rows.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Default / None';
        sel.appendChild(opt);
        return;
    }
    for (const r of rows) {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.title || 'Resume';
        sel.appendChild(opt);
    }
}

function formatPopupAutoApplyMeta(job) {
    const items = job.items || [];
    const applied = items.filter((i) => i.status === 'applied').length;
    const attn = items.filter((i) => i.status === 'needs_attention').length;
    const review = items.filter((i) => i.status === 'awaiting_review').length;
    const currentItem = items.find((i) => ['running', 'awaiting_review'].includes(i.status));
    const parts = [`${applied}/${items.length} applied`];
    if (review) parts.push(`${review} awaiting review`);
    if (attn) parts.push(`${attn} attention`);
    if (currentItem?.current_step) parts.push(`step: ${currentItem.current_step}`);
    if (job.status === 'scheduled' && job.scheduled_at) {
        parts.push(`at ${new Date(job.scheduled_at).toLocaleString()}`);
    }
    return parts.join(' · ');
}

function renderAutoApplyQueueList(jobs = []) {
    const listEl = document.getElementById('popup-autoapply-list');
    const badgeEl = document.getElementById('popup-aa-count-badge');
    if (!listEl) return;

    const sorted = jobs.toSorted((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    if (badgeEl) {
        badgeEl.textContent = `${sorted.length} batch${sorted.length === 1 ? '' : 'es'}`;
    }

    listEl.replaceChildren();
    if (!sorted.length) {
        const empty = document.createElement('div');
        empty.className = 'popup-aa-empty';
        empty.textContent = 'No AutoApply batches yet. Select vacancies in Dashboard or enable "Collect & AutoApply in one run" above.';
        listEl.appendChild(empty);
        return;
    }

    for (const job of sorted.slice(0, 5)) {
        const card = document.createElement('div');
        card.className = 'popup-aa-item';

        const head = document.createElement('div');
        head.className = 'popup-aa-head';
        const titleSpan = document.createElement('span');
        titleSpan.className = 'popup-aa-title';
        titleSpan.textContent = job.title || 'AutoApply Batch';

        const statusBadge = document.createElement('span');
        statusBadge.className = 'popup-aa-badge';
        if (job.status === 'running') statusBadge.classList.add('popup-aa-badge--running');
        if (job.status === 'completed') statusBadge.classList.add('popup-aa-badge--done');
        statusBadge.textContent = job.status;
        head.append(titleSpan, statusBadge);

        const meta = document.createElement('div');
        meta.className = 'popup-aa-meta';
        meta.textContent = formatPopupAutoApplyMeta(job);

        const actions = document.createElement('div');
        actions.className = 'popup-aa-actions';

        if (['scheduled', 'paused', 'failed'].includes(job.status)) {
            const runBtn = document.createElement('button');
            runBtn.type = 'button';
            runBtn.className = 'action-btn-sm';
            runBtn.textContent = job.status === 'paused' ? 'Resume' : 'Run Now';
            runBtn.addEventListener('click', () => {
                chrome.runtime.sendMessage({ action: 'start_autoapply_job', jobId: job.id }, () => {
                    refreshAutoApplyQueueCard();
                    updateSystemMetrics();
                });
            });
            actions.appendChild(runBtn);
        }

        if (job.status === 'running') {
            const pauseBtn = document.createElement('button');
            pauseBtn.type = 'button';
            pauseBtn.className = 'action-btn-sm';
            pauseBtn.textContent = 'Pause';
            pauseBtn.addEventListener('click', () => {
                chrome.runtime.sendMessage({ action: 'pause_autoapply_job', jobId: job.id }, () => {
                    refreshAutoApplyQueueCard();
                    updateSystemMetrics();
                });
            });
            actions.appendChild(pauseBtn);
        }

        if (job.dedicated_tab_id && ['running', 'paused'].includes(job.status)) {
            const focusBtn = document.createElement('button');
            focusBtn.type = 'button';
            focusBtn.className = 'action-btn-sm';
            focusBtn.textContent = 'Focus Tab';
            focusBtn.addEventListener('click', () => {
                chrome.runtime.sendMessage({ action: 'focus_autoapply_tab', jobId: job.id }, (res) => {
                    if (res && !res.success) showInlineFeedback('runner-feedback', res.error || 'Tab not found.', true);
                });
            });
            actions.appendChild(focusBtn);
        }

        if (['running', 'paused', 'scheduled'].includes(job.status)) {
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.className = 'action-btn-sm';
            cancelBtn.textContent = 'Cancel';
            cancelBtn.addEventListener('click', () => {
                chrome.runtime.sendMessage({ action: 'cancel_autoapply_job', jobId: job.id }, () => {
                    refreshAutoApplyQueueCard();
                    updateSystemMetrics();
                });
            });
            actions.appendChild(cancelBtn);
        }

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'action-btn-sm';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
            chrome.runtime.sendMessage({ action: 'delete_autoapply_job', jobId: job.id }, () => {
                refreshAutoApplyQueueCard();
                updateSystemMetrics();
            });
        });
        actions.appendChild(delBtn);

        card.append(head, meta, actions);
        listEl.appendChild(card);
    }
}

async function refreshAutoApplyQueueCard() {
    const jobs = await db.autoapply_jobs.toArray();
    renderAutoApplyQueueList(jobs);
}

db.local_vacancies.hook('deleting', function () {
    this.onsuccess = async function () {
        await updateVacancyCount();
        await updateSystemMetrics();
    };
});

document.getElementById('sync-registry-btn')?.addEventListener('click', () => {
const btn = document.getElementById('sync-registry-btn');
btn.disabled = true;
btn.textContent = 'Syncing...';
chrome.runtime.sendMessage({ action: 'manual_sync_registry' }, async (res) => {
btn.disabled = false;
btn.textContent = 'Sync Registry';
if (chrome.runtime.lastError || !res?.success) {
showInlineFeedback(
'server-sync-feedback',
res?.error || chrome.runtime.lastError?.message || 'Registry sync failed.',
true
);
return;
}
showInlineFeedback(
'server-sync-feedback',
`Whitelist synced; ${res.selectorsApplied ?? 0} selector update(s) applied.`
);
await renderPlatformsRegistryList();
await updateSystemMetrics();
});
});

document.getElementById('push-vacancies-btn')?.addEventListener('click', () => {
const btn = document.getElementById('push-vacancies-btn');
btn.disabled = true;
btn.textContent = 'Pushing...';
chrome.runtime.sendMessage({ action: 'manual_push_vacancies' }, async (res) => {
btn.disabled = false;
btn.textContent = 'Push Vacancies';
if (chrome.runtime.lastError || !res?.success) {
showInlineFeedback(
'server-sync-feedback',
res?.error || chrome.runtime.lastError?.message || 'Push failed.',
true
);
return;
}
if (res.privateUseOnly) {
showInlineFeedback('server-sync-feedback', 'Private use only is ON — nothing sent to server.');
return;
}
showInlineFeedback(
'server-sync-feedback',
`Pushed ${res.pushed ?? 0} vacancy record(s) (${res.skipped ?? 0} skipped).`
);
await updateSystemMetrics();
});
});

document.getElementById('clear-db')?.addEventListener('click', async () => {
    try {
        let cleared = 0;
        let skipped = 0;
        for (const v of await db.local_vacancies.toArray()) {
            try {
                await deleteVacancy(v.id);
                cleared++;
            } catch {
                skipped++;
            }
        }
        await updateVacancyCount();
        await updateSystemMetrics();
        showInlineFeedback(
            'clear-db-feedback',
            skipped
                ? `Cleared ${cleared} vacancies (${skipped} kept because they have linked applications).`
                : `Cleared ${cleared} vacancies.`,
            false
        );
    } catch (err) {
        console.error(err);
        showInlineFeedback('clear-db-feedback', err.message, true);
    }
});