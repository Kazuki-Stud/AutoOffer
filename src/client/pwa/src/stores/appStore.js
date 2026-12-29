import { defineStore } from 'pinia';
import { toRaw } from 'vue';
import { db } from '../../../extension/database/database.js';
import { migrateLegacySecrets, saveAiConfiguration } from '../../../extension/database/crypto.js';
import {
    addVacanciesToBlacklist,
    applyRegistrySelectors,
    clearAiCallHistory,
    clearDraftApplications,
    clearVacancyBlacklist,
    createApplication,
    deleteAiConfiguration,
    deleteApplication,
    deleteCustomAnswer,
    deleteProfileCascade,
    deleteResume,
    deleteVacanciesBulk,
    deleteVacancy,
    ensureDefaultProfile,
    getOrCreateByName,
    getSetting,
    getVacancyFormMap,
    hasAiConsent,
    isUrlBlacklisted,
    listAiCallHistory,
    listCustomAnswers,
    LOCAL_SERVER_URL,
    newId,
    nowIso,
    PROD_SERVER_URL,
    recordAiConsent,
    removeBlacklistByUrl,
    removeBlacklistEntry,
    rollbackSelector,
    saveAiCallHistoryEntry,
    saveSelectorManual,
    saveVacancy,
    saveVacancyFormMap,
    setActiveAiConfiguration,
    setApplicationStatus,
    setDefaultProfile,
    setSetting,
    updateAiHistoryFeedback,
    upsertCustomAnswer,
} from '../../../extension/database/repository.js';
import { ensureBackendDeviceCredentials } from '../services/backendAiClient.js';
import { requestJson } from '../services/httpClient.js';
import { seedDatabase } from '../../../extension/database/seed.js';
import { KNOWN_SKILLS } from '../models/constants.js';
import {
    calculateStorageWeight,
    callExtension,
    detectExtensionStatus,
    getExtensionId,
    mirrorVacanciesToLocalDb,
    saveSingleSetting,
    setupExtensionAutoPairing,
    syncApplicationsFromBridge,
} from '../services/bridge.js';
import { logger } from '../services/logger.js';
import { base64ToBlob, parseProfileLinks, toStringArray } from '../utils/helpers.js';

function deepToRaw(val) {
    const raw = toRaw(val);
    if (Array.isArray(raw)) return raw.map(deepToRaw);
    if (raw && typeof raw === 'object' && Object.getPrototypeOf(raw) === Object.prototype) {
        const out = {};
        for (const [k, v] of Object.entries(raw)) out[k] = deepToRaw(v);
        return out;
    }
    return raw;
}

const SKILL_PATTERNS = KNOWN_SKILLS.map((name) => {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return [name, new RegExp(`(?<![a-z0-9+#.])${esc}(?![a-z0-9+#.])`, 'i')];
});

function loadStoredAiPreferences() {
    try {
        const parsed = JSON.parse(localStorage.getItem('ao_ai_preferences') || '{}');
        return {
            formality: ['formal', 'balanced', 'concise'].includes(parsed?.formality) ? parsed.formality : 'formal',
            responseLength: ['short', 'medium', 'detailed'].includes(parsed?.responseLength) ? parsed.responseLength : 'medium',
            technicalLevel: ['junior', 'middle', 'senior', 'lead'].includes(parsed?.technicalLevel) ? parsed.technicalLevel : 'middle',
            language: typeof parsed?.language === 'string' && parsed.language.trim() ? parsed.language.trim().slice(0, 16) : 'en',
        };
    } catch {
        return { formality: 'formal', responseLength: 'medium', technicalLevel: 'middle', language: 'en' };
    }
}

export const useAppStore = defineStore('app', {
    state: () => ({
            theme: localStorage.getItem('ao_theme') === 'light' ? 'light' : 'dark',
            uiScale: Number(localStorage.getItem('ao_ui_scale')) || 100,
            uiDensity: localStorage.getItem('ao_ui_density') === 'compact' ? 'compact' : 'comfortable',
            aiPreferences: loadStoredAiPreferences(),
            extensionId: localStorage.getItem('autooffer_extension_id') || '',
        isExtensionConnected: false,
        syncStatusText: 'Ready',
        syncStatusType: 'normal',

        loading: false,
        syncInFlight: false,
        toasts: [],
        globalError: null,

        vacancies: [],
        allApplications: [],
        companiesMap: new Map(),
        platformsMap: new Map(),
        skillsMap: new Map(),
        resumesMap: new Map(),
        matchByVacancy: new Map(),
        levels: [],
        workFormats: [],
        employmentTypes: [],
        currencies: [],
        levelsMap: new Map(),
        workFormatsMap: new Map(),
        employmentTypesMap: new Map(),
        currenciesMap: new Map(),

        platforms: [],
        selectors: [],
        selectorTasks: [],
        selectorElementTypes: [],
        profiles: [],
        profileResumes: [],
        profileCoverLetters: [],
        jobs: [],
        autoapplyJobs: [],
        blacklist: [],
        customAnswers: [],
        formMapsByVacancy: new Map(),
        aiConfigs: [],
        aiHistory: [],
        aiConsent: { consented: false, givenAt: null },

        activeProfileId: localStorage.getItem('ao_active_profile_id') || null,
        activeResumeId: null,
        storageWeight: { bytes: 0, formatted: '0 KB' },

        settings: {
            server_base_url: typeof window !== 'undefined' && window.location?.protocol === 'https:'
                ? PROD_SERVER_URL
                : LOCAL_SERVER_URL,
            private_use_only: false,
            use_backend_ai: true,
            auto_sync_pwa_on_grab: true,
            submission_mode: 'semi_automated',
            autoapply_speed_preset: 'balanced',
            autoapply_field_delay_ms: 40,
            autoapply_pre_submit_delay_ms: 150,
            autoapply_next_vacancy_delay_ms: 400,
            autoapply_page_timeout_ms: 12000,
            autoapply_require_zero_unknown_fields: true,
        },

        consentRequest: null,
    }),

    getters: {
        sourceTagLabel: (s) =>
        s.isExtensionConnected ? 'Extension Source of Truth · Manual Sync' : 'Standalone Local · Dexie v8',
        activeProfile: (s) =>
            s.profiles.find((p) => p.profile_id === s.activeProfileId) ||
            s.profiles.find((p) => p.is_default) ||
            s.profiles[0] ||
            null,
        applicationsByVacancy(s) {
            const profId = this.activeProfile?.profile_id || s.activeProfileId;
            return new Map(
                s.allApplications.filter((a) => a.profile_id === profId).map((a) => [a.vacancy_id, a])
            );
        },
    },

    actions: {
        notify(message, type = 'info', timeoutMs = 4000) {
            const id = `${Date.now()}-${Math.random()}`;
            this.toasts.push({ id, message, type });
            if (timeoutMs > 0) {
                setTimeout(() => this.dismissToast(id), timeoutMs);
            }
        },
        dismissToast(id) {
            this.toasts = this.toasts.filter((t) => t.id !== id);
        },
        setTheme(next) {
            const clean = next === 'light' ? 'light' : 'dark';
            this.theme = clean;
            document.documentElement.setAttribute('data-theme', clean);
            const schemeMeta = document.querySelector('meta[name="color-scheme"]');
            if (schemeMeta) schemeMeta.content = clean;
            localStorage.setItem('ao_theme', clean);
        },
        toggleTheme() {
            this.setTheme(this.theme === 'dark' ? 'light' : 'dark');
        },
        setUiScale(scale) {
            const allowed = [100, 110, 120];
            const clean = allowed.includes(Number(scale)) ? Number(scale) : 100;
            this.uiScale = clean;
            document.documentElement.style.fontSize = `${clean}%`;
            localStorage.setItem('ao_ui_scale', String(clean));
        },
        setUiDensity(density) {
            const clean = density === 'compact' ? 'compact' : 'comfortable';
            this.uiDensity = clean;
            document.documentElement.setAttribute('data-density', clean);
            localStorage.setItem('ao_ui_density', clean);
        },
        setAiPreferences(patch = {}) {
            const next = { ...this.aiPreferences, ...patch };
            this.aiPreferences = next;
            localStorage.setItem('ao_ai_preferences', JSON.stringify(next));
        },
        resolveSourceLabel(item) {
            const plat = item.platform_id ? this.platformsMap.get(item.platform_id) : null;
            if (plat) return plat.name || plat.code;
            if (item.source_host) return item.source_host.replace(/^www\./, '');
            try {
                if (item.url) return new URL(item.url).hostname.replace(/^www\./, '');
            } catch (err) {
                logger.warn('appStore.resolveSourceLabel', 'Invalid vacancy URL', { url: item.url, error: err?.message });
            }
            return 'Direct';
        },
        resolveCompanyLabel(item) {
            const comp = item.company_id ? this.companiesMap.get(item.company_id) : null;
            return comp?.name || null;
        },
        extractVacancySkills(item) {
            const out = [];
            const seen = new Set();
            const push = (val) => {
                const clean = String(val || '').trim();
                if (!clean) return;
                const low = clean.toLowerCase();
                if (!seen.has(low)) {
                    seen.add(low);
                    out.push(clean);
                }
            };
            if (Array.isArray(item.skill_ids)) {
                for (const id of item.skill_ids) {
                    const name = this.skillsMap.get(id);
                    if (name) push(name);
                }
            }
            const hay = `${item.full_position_name || ''}\n${item.description || ''}`;
            for (const [name, re] of SKILL_PATTERNS) {
                if (re.test(hay)) push(name);
            }
            return out;
        },

        async bootstrap() {
            this.setTheme(this.theme);
            this.setUiScale(this.uiScale);
            this.setUiDensity(this.uiDensity);
            const urlExtId = new URLSearchParams(window.location.search).get('extId')?.trim();
            if (urlExtId) {
                localStorage.setItem('autooffer_extension_id', urlExtId);
                this.extensionId = urlExtId;
            }
            this.loading = true;
            try {
                await seedDatabase();
                await migrateLegacySecrets();
                await Promise.allSettled([
                    this.loadSettings(),
                    this.loadPlatforms(),
                    this.loadSelectors(),
                    this.loadProfiles(),
                    this.loadJobs(),
                    this.loadAutoApplyJobs(),
                    this.loadBlacklist(),
                    this.loadCustomAnswers(),
                    this.refreshDisplay(),
                ]);
                setupExtensionAutoPairing({
                    isConnectedFn: () => this.isExtensionConnected,
                    onPaired: async (id) => {
                        this.extensionId = id;
                        await this.runExtensionSync();
                    },
                });
                await this.runExtensionSync();
            } catch (err) {
                logger.error('appStore.bootstrap', err);
                this.globalError = err.message;
                this.notify(`Local DB error: ${err.message}`, 'error');
            } finally {
                this.loading = false;
            }
        },

        async runExtensionSync() {
            if (this.syncInFlight) return;
            this.syncInFlight = true;
            try {
                const status = await detectExtensionStatus();
                this.isExtensionConnected = status.connected;
                this.syncStatusText = status.text;
                this.syncStatusType = status.type;
                if (!status.connected) return;
                await Promise.allSettled([
                    this.loadSettings(),
                    this.loadPlatforms(),
                    this.loadSelectors(),
                    this.loadProfiles(),
                    this.loadJobs(),
                    this.loadAutoApplyJobs(),
                    this.loadBlacklist(),
                ]);
                await this.syncVacanciesQuietly({ respectSetting: true });
            } finally {
                this.syncInFlight = false;
            }
        },

        async syncVacanciesQuietly({ respectSetting = true, pruneRemoved = false } = {}) {
            if (!this.isExtensionConnected || !getExtensionId()) return false;
            if (respectSetting) {
                const autoSync = await getSetting('auto_sync_pwa_on_grab').catch((err) => {
                        logger.warn('appStore.syncVacanciesQuietly', 'Could not read auto_sync_pwa_on_grab setting', err);
                        return true;
                });
                if (autoSync === false) return false;
            }
            try {
                const rows = await callExtension('get_vacancies', { role: 'all', dateRange: 'all', fieldsMode: 'all' }, 10000);
                await mirrorVacanciesToLocalDb(rows || [], { pruneRemoved });
                await this.refreshDisplay();
                this.syncStatusText = `Auto-synced ${(rows || []).length} vacancies.`;
                this.syncStatusType = 'success';
                return true;
            } catch (err) {
                logger.warn('appStore.syncVacanciesQuietly', 'Background extension sync failed', err);
                this.syncStatusText = `Auto-sync failed: ${err.message}`;
                this.syncStatusType = 'error';
                this.notify(`Could not auto-sync vacancies from extension: ${err.message}`, 'warning');
                return false;
            }
        },

        async syncVacanciesFromServer({ fieldsMode = 'all' } = {}) {
            const base = (
                this.settings.server_base_url ||
                (typeof window !== 'undefined' && window.location?.protocol === 'https:' ? PROD_SERVER_URL : LOCAL_SERVER_URL)
            ).replace(/\/+$/, '');
            this.syncStatusText = 'Syncing vacancies from server...';
            this.syncStatusType = 'active';
            try {
                await this.syncRegistryFromServer().catch((err) => {
                    logger.warn('appStore.syncVacanciesFromServer', 'Registry sync skipped', err);
                });
                const page = await requestJson(
                    `${base}/api/vacancies?page=0&size=100`,
                    {},
                    { timeoutMs: 8000, notifyOnError: false }
                );
                const content = Array.isArray(page?.content) ? page.content : [];
                const [platforms, currencies, levels, workFormats, employmentTypes] = await Promise.all([
                    db.platforms_dict.toArray(),
                    db.currencies_dict.toArray(),
                    db.levels_dict.toArray(),
                    db.work_formats_dict.toArray(),
                    db.employment_types_dict.toArray(),
                ]);
                const platIdByCode = new Map(platforms.map((p) => [p.code?.toLowerCase(), p.id]));
                const curIdByCode = new Map(currencies.map((c) => [c.code?.toUpperCase(), c.id]));
                const lvlIdByName = new Map(levels.map((l) => [l.name?.toLowerCase(), l.id]));
                const wfIdByName = new Map(workFormats.map((w) => [w.name?.toLowerCase(), w.id]));
                const empIdByName = new Map(employmentTypes.map((e) => [e.name?.toLowerCase(), e.id]));

                const mapped = content.map((v) => {
                    const addressParts = [v.cityName, v.countryName].filter(Boolean);
                    return {
                        id: v.id,
                        platform_id: v.platformCode ? (platIdByCode.get(v.platformCode.toLowerCase()) || null) : null,
                        source_host: v.platformCode || null,
                        full_position_name: fieldsMode === 'minimum' ? (v.fullPositionName || 'Untitled Position') : (v.fullPositionName || v.positionName || 'Untitled Position'),
                        company_name: v.companyName || null,
                        address: addressParts.length ? addressParts.join(', ') : null,
                        salary_from: v.salaryFrom != null ? Number(v.salaryFrom) : null,
                        salary_to: v.salaryTo != null ? Number(v.salaryTo) : null,
                        currency_id: v.currencyCode ? (curIdByCode.get(v.currencyCode.toUpperCase()) || null) : null,
                        level_id: v.levelName ? (lvlIdByName.get(v.levelName.toLowerCase()) || null) : null,
                        work_format_id: v.workFormat ? (wfIdByName.get(v.workFormat.toLowerCase()) || null) : null,
                        employment_type_id: v.employmentType ? (empIdByName.get(v.employmentType.toLowerCase()) || null) : null,
                        url: v.url,
                        description: fieldsMode === 'minimum' ? null : (v.description || null),
                        posted_at: v.createdAt || null,
                        sync_level: v.storageLevel || 'url_only',
                        source: 'auto',
                        created_at: v.createdAt,
                        updated_at: v.updatedAt || v.createdAt,
                    };
                });

                await mirrorVacanciesToLocalDb(mapped, { pruneRemoved: false });
                await this.refreshDisplay();
                this.syncStatusText = `Synced ${mapped.length} vacancies from server.`;
                this.syncStatusType = 'success';
                this.notify(this.syncStatusText, 'success');
                return mapped.length;
            } catch (err) {
                logger.error('appStore.syncVacanciesFromServer', err);
                this.syncStatusText = `Server sync failed: ${err.message}`;
                this.syncStatusType = 'error';
                this.notify(this.syncStatusText, 'error', 6000);
                throw err;
            }
        },

        async manualSyncFromExtension({ role = 'all', dateRange = 'all', fieldsMode = 'all' } = {}) {
            const extId = (this.extensionId || getExtensionId()).trim();
            if (!extId) {
                this.notify('Specify Chrome Extension ID first.', 'warning');
                return;
            }
            localStorage.setItem('autooffer_extension_id', extId);
            this.syncStatusText = 'Connecting to extension...';
            this.syncStatusType = 'active';
            try {
                const rows = await callExtension('get_vacancies', { role, dateRange, fieldsMode }, 10000);
                await mirrorVacanciesToLocalDb(rows || [], { pruneRemoved: false });
                const status = await detectExtensionStatus();
                this.isExtensionConnected = status.connected;
                await Promise.all([
                    this.loadSettings(),
                    this.loadPlatforms(),
                    this.loadSelectors(),
                    this.loadProfiles(),
                    this.loadJobs(),
                    this.loadAutoApplyJobs(),
                    this.loadBlacklist(),
                    this.refreshDisplay(),
                ]);
                this.syncStatusText = `Synchronized ${(rows || []).length} vacancies.`;
                this.syncStatusType = 'success';
                this.notify(this.syncStatusText, 'success');
        } catch (err) {
            logger.error('appStore.manualSyncFromExtension', err);
            this.syncStatusText = `Manual sync failed: ${err.message}`;
            this.syncStatusType = 'error';
            this.notify(this.syncStatusText, 'error', 6000);
        }
        },

        async refreshDisplay() {
            this.vacancies = await db.local_vacancies.orderBy('updated_at').reverse().toArray();
            await ensureDefaultProfile();
            await syncApplicationsFromBridge(this.isExtensionConnected);

            const [
                allApps,
                companies,
                platforms,
                allResumes,
                allSkills,
                allMatches,
                levels,
                workFormats,
                employmentTypes,
                currencies,
                formMaps,
            ] = await Promise.all([
                db.applications.toArray(),
                db.companies_dict.toArray(),
                db.platforms_dict.toArray(),
                db.resumes.toArray(),
                db.skills.toArray(),
                db.match_results.toArray(),
                db.levels_dict.toArray(),
                db.work_formats_dict.toArray(),
                db.employment_types_dict.toArray(),
                db.currencies_dict.toArray(),
                db.vacancy_form_maps.toArray(),
            ]);

            this.allApplications = allApps.sort((a, b) => (b.applied_at || '').localeCompare(a.applied_at || ''));
            this.companiesMap = new Map(companies.map((c) => [c.id, c]));
            this.platformsMap = new Map(platforms.map((p) => [p.id, p]));
            this.skillsMap = new Map(allSkills.map((s) => [s.id, s.name]));
            this.resumesMap = new Map(allResumes.map((r) => [r.id, r]));
            this.levels = levels;
            this.workFormats = workFormats;
            this.employmentTypes = employmentTypes;
            this.currencies = currencies;
            this.levelsMap = new Map(levels.map((l) => [l.id, l]));
            this.workFormatsMap = new Map(workFormats.map((w) => [w.id, w]));
            this.employmentTypesMap = new Map(employmentTypes.map((e) => [e.id, e]));
            this.currenciesMap = new Map(currencies.map((c) => [c.id, c]));

            const matchMap = new Map();
            for (const m of allMatches) {
                const prev = matchMap.get(m.vacancy_id);
                if (!prev || (m.created_at || '') > (prev.created_at || '')) matchMap.set(m.vacancy_id, m);
            }
            this.matchByVacancy = matchMap;
            this.formMapsByVacancy = new Map(formMaps.map((m) => [m.vacancy_id, m]));
            this.storageWeight = await calculateStorageWeight(this.isExtensionConnected);
        },

        async loadCustomAnswers(profileId = null) {
            const targetPid = profileId || this.activeProfileId;
            if (this.isExtensionConnected) {
                try {
                    const remote = await callExtension('get_custom_answers', { profileId: targetPid });
                    if (Array.isArray(remote)) {
                        if (remote.length) await db.custom_answers.bulkPut(remote);
                        this.customAnswers = remote;
                        return;
                    }
                } catch (err) {
                    logger.warn('appStore.loadCustomAnswers', 'Extension custom answers load failed; using local cache', err);
                }
            }
            this.customAnswers = await listCustomAnswers(targetPid || null);
        },

        async saveCustomAnswer(payload) {
            const profileId = payload.profile_id || this.activeProfile?.profile_id || (await ensureDefaultProfile()).id;
            let saved;
            if (this.isExtensionConnected) {
                saved = await callExtension('save_custom_answer', {
                    customAnswer: { ...payload, profile_id: profileId },
                });
                if (saved) await db.custom_answers.put(saved);
            } else {
                saved = await upsertCustomAnswer({ ...payload, profile_id: profileId });
            }
            await this.loadCustomAnswers(profileId);
            return saved;
        },

        async removeCustomAnswer(id) {
            if (this.isExtensionConnected) {
                await callExtension('delete_custom_answer', { id });
            }
            await deleteCustomAnswer(id);
            await this.loadCustomAnswers();
        },

        async loadFormMap(vacancyId) {
            if (!vacancyId) return null;
            if (this.isExtensionConnected) {
                try {
                    const remote = await callExtension('get_form_map', { vacancyId });
                    if (remote) {
                        await db.vacancy_form_maps.put(remote);
                        await this.refreshDisplay();
                        return remote;
                    }
                } catch (err) {
                    logger.warn('appStore.loadFormMap', 'Extension form map load failed; using local cache', err);
                }
            }
            return getVacancyFormMap(vacancyId);
        },

        async probeVacancyForm(vacancyId) {
            if (!this.isExtensionConnected) {
                throw new Error('Connect the AutoOffer Chrome extension to run a live dry-run form probe.');
            }
            const map = await callExtension(
                'probe_vacancy_form',
                { vacancyId, profileId: this.activeProfileId, maxSteps: 8 },
                35000
            );
            if (map) {
                await saveVacancyFormMap({ ...map, steps: map.steps_json });
            }
            await this.refreshDisplay();
            return map;
        },

        async bulkProbeVacancies(vacancyIds) {
            if (!this.isExtensionConnected) {
                throw new Error('Connect the AutoOffer Chrome extension to run bulk form probes.');
            }
            const results = await callExtension(
                'bulk_probe_forms',
                { vacancyIds, profileId: this.activeProfileId, maxSteps: 8 },
                90000
            );
            await this.refreshDisplay();
            return results;
        },

        async upsertVacancyStatus(vacancyId, newStatus) {
            if (!newStatus) return;
            const profileId = this.activeProfile?.profile_id || (await ensureDefaultProfile()).id;
            const existing = this.applicationsByVacancy.get(vacancyId);
            if (existing) {
                await setApplicationStatus(existing.id, newStatus);
                if (this.isExtensionConnected) {
                    await callExtension('update_application', { id: existing.id, status: newStatus }).catch((err) => {
                            logger.warn('appStore.upsertVacancyStatus', 'Extension sync failed; saved locally', err);
                            this.notify(`Status saved locally, but extension sync failed: ${err.message}`, 'warning', 6000);
                    });
                }
            } else {
                const defaultResumeId = this.profileResumes[0]?.id || null;
                if (this.isExtensionConnected) {
                    const created = await callExtension('create_application', {
                        profile_id: profileId,
                        vacancy_id: vacancyId,
                        resume_id: defaultResumeId,
                        status: newStatus,
                    });
                    await db.applications.put(created);
                } else {
                    const id = await createApplication({ profile_id: profileId, vacancy_id: vacancyId, resume_id: defaultResumeId });
                    if (newStatus !== 'Applied') await setApplicationStatus(id, newStatus);
                }
            }
            await this.refreshDisplay();
        },

        async updateApplicationStatusAndNotes(appId, { status, notes } = {}) {
            if (status) await setApplicationStatus(appId, status);
            if (notes !== undefined) await db.applications.update(appId, { notes: notes || null });
            if (this.isExtensionConnected) {
                await callExtension('update_application', { id: appId, ...(status ? { status } : {}), ...(notes !== undefined ? { notes } : {}) }).catch((err) => {
                        logger.warn('appStore.updateApplicationStatusAndNotes', 'Extension sync failed; updated locally', err);
                        this.notify(`Changes saved locally, but extension sync failed: ${err.message}`, 'warning', 6000);
                });
            }
            await this.refreshDisplay();
        },

        async loadPlatforms() {
            if (this.isExtensionConnected) {
                try {
                    const remote = await callExtension('get_platforms');
                    if (Array.isArray(remote) && remote.length) {
                        await db.transaction('rw', db.platforms_dict, async () => {
                            for (const p of remote) {
                                const byCode = await db.platforms_dict.where('code').equals(p.code).first();
                                if (byCode && byCode.id !== p.id) {
                                    await db.platforms_dict.update(byCode.id, {
                                        name: p.name,
                                        url: p.url,
                                        permission_status: p.permission_status,
                                        last_checked_at: p.last_checked_at,
                                    });
                                } else {
                                    await db.platforms_dict.put(p);
                                }
                            }
                        });
                    }
            } catch (err) {
                logger.warn('appStore.loadPlatforms', 'Extension platform load failed; using local cache', err);
            }
        }
        this.platforms = await db.platforms_dict.toArray();
        },

        async loadSelectors() {
            if (this.isExtensionConnected) {
                try {
                    const data = await callExtension('get_selectors');
                    if (Array.isArray(data?.selectors)) {
                        await db.selectors.clear();
                        if (data.selectors.length) await db.selectors.bulkPut(data.selectors);
                        this.selectors = data.selectors;
                        this.selectorTasks = data.tasks || (await db.selector_tasks_dict.toArray());
                        this.selectorElementTypes = data.elementTypes || (await db.selector_element_types_dict.toArray());
                        return;
                    }
                } catch (err) {
                    logger.warn('appStore.loadSelectors', 'Extension selector load failed; using local cache', err);
                }
            }
            const [sels, tasks, elems] = await Promise.all([
                db.selectors.toArray(),
                db.selector_tasks_dict.toArray(),
                db.selector_element_types_dict.toArray(),
            ]);
            this.selectors = sels;
            this.selectorTasks = tasks;
            this.selectorElementTypes = elems;
        },

        async saveSelectorEntry(id, selectorString) {
            if (this.isExtensionConnected) {
                const saved = await callExtension('save_selector', { id, selectorString });
                if (saved) await db.selectors.put(saved);
            } else {
                await saveSelectorManual(id, selectorString);
            }
            await this.loadSelectors();
        },

        async rollbackSelectorEntry(id) {
            let ok = false;
            if (this.isExtensionConnected) {
                const res = await callExtension('rollback_selector', { id });
                ok = Boolean(res?.rolledBack);
            } else {
                ok = await rollbackSelector(id);
            }
            await this.loadSelectors();
            return ok;
        },

        async shareSelectorEntry(row) {
            if (!row?.id || !row.selector_string?.trim()) {
                throw new Error('Selector string cannot be empty.');
            }
            if (this.isExtensionConnected) {
                return callExtension('share_selector', { id: row.id });
            }
            const base = (this.settings.server_base_url || 'http://localhost:8080').replace(/\/+$/, '');
            const creds = await ensureBackendDeviceCredentials(base);
            return requestJson(
                `${creds.baseUrl}/api/selectors`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Device-Id': creds.pseudonymousId,
                        Authorization: `Bearer ${creds.token}`,
                    },
                    body: JSON.stringify({
                        platformId: row.platform_id,
                        taskId: row.task_id,
                        elementTypeId: row.element_type_id,
                        urlPattern: row.url_pattern || null,
                        kind: row.selector_kind || 'css',
                        selectorString: row.selector_string,
                    }),
                },
                { timeoutMs: 5000, notifyOnError: false }
            );
        },

        async syncRegistryFromServer() {
            if (this.isExtensionConnected) {
                const res = await callExtension('manual_sync_registry');
                await Promise.all([this.loadPlatforms(), this.loadSelectors()]);
                return res;
            }
            const base = (this.settings.server_base_url || 'http://localhost:8080').replace(/\/+$/, '');
            const [whitelist, boot, selectors] = await Promise.all([
                requestJson(`${base}/api/registry/whitelist`, {}, { timeoutMs: 5000, notifyOnError: false }),
                requestJson(`${base}/api/dictionaries/bootstrap`, {}, { timeoutMs: 5000, notifyOnError: false }).catch(() => null),
                requestJson(`${base}/api/registry/selectors`, {}, { timeoutMs: 5000, notifyOnError: false }),
            ]);
            const idByCode = new Map((boot?.platforms || []).map((p) => [p.code, p.id]));
            const now = nowIso();
            if (Array.isArray(whitelist)) {
                await db.transaction('rw', db.platforms_dict, async () => {
                    for (const r of whitelist) {
                        const code = r.platformCode ?? r.platform_code;
                        if (!code) continue;
                        const perm = r.permissionStatus ?? r.permission_status ?? 'none';
                        const existing = await db.platforms_dict.where('code').equals(code).first();
                        if (existing) {
                            await db.platforms_dict.update(existing.id, {
                                name: r.name || existing.name,
                                url: r.url || existing.url,
                                permission_status: perm,
                                last_checked_at: now,
                            });
                        } else {
                            await db.platforms_dict.add({
                                id: idByCode.get(code) || newId(),
                                name: r.name || code,
                                code,
                                url: r.url || `https://${code}`,
                                permission_status: perm,
                                last_checked_at: now,
                            });
                        }
                    }
                });
            }
            const platformsMap = new Map((await db.platforms_dict.toArray()).map((p) => [p.code, p.id]));
            const tasksMap = new Map((await db.selector_tasks_dict.toArray()).map((t) => [t.code, t.id]));
            const elemMap = new Map((await db.selector_element_types_dict.toArray()).map((e) => [e.code, e.id]));
            const mapped = [];
            for (const r of Array.isArray(selectors) ? selectors : []) {
                const platform_id = platformsMap.get(r.platformCode ?? r.platform_code);
                const task_id = tasksMap.get(r.taskCode ?? r.task_code);
                const element_type_id = elemMap.get(r.elementTypeCode ?? r.element_type_code);
                if (!platform_id || !task_id || !element_type_id) continue;
                mapped.push({
                    platform_id,
                    task_id,
                    element_type_id,
                    url_pattern: r.urlPattern ?? r.url_pattern ?? null,
                    selector_kind: r.selectorKind ?? r.selector_kind ?? 'css',
                    selector_string: r.selectorString ?? r.selector_string,
                    version: r.version ?? 1,
                });
            }
            const selectorsApplied = await applyRegistrySelectors(mapped);
            await Promise.all([this.loadPlatforms(), this.loadSelectors()]);
            return { whitelistSynced: true, selectorsApplied };
        },

        async loadProfiles() {
            if (this.isExtensionConnected) {
                try {
                    this.profiles = await callExtension('get_profiles');
                    this.ensureSelectedProfile();
                    await Promise.all([this.loadResumes(), this.loadCoverLetters()]);
                    return;
            } catch (err) {
                logger.warn('appStore.loadProfiles', 'Extension profile load failed; using local cache', err);
            }
        }
        await ensureDefaultProfile();
            const rows = await db.user_profiles.toArray();
            const out = [];
            for (const row of rows) {
                const pData = await db.personal_data.where('profile_id').equals(row.id).first();
                const resume = await db.resumes.where('profile_id').equals(row.id).first();
                const prefs = await db.search_preferences.where('profile_id').equals(row.id).first();
                const skillRows = resume?.skill_ids?.length ? await db.skills.bulkGet(resume.skill_ids) : [];
                out.push({
                    profile_id: row.id,
                    profile_name: row.name,
                    is_default: row.is_default,
                    first_name: pData?.first_name || '',
                    last_name: pData?.last_name || '',
                    email: pData?.email || '',
                    phone: pData?.phone || '',
                    location: pData?.location || '',
                    links: pData ? [pData.github, pData.linkedin, pData.website].filter(Boolean).join(', ') : '',
                    headline: resume?.title || '',
                    skills: skillRows.filter(Boolean).map((s) => s.name).join(', '),
                    roles: (prefs?.roles || []).join(', '),
                    locations: (prefs?.locations || []).join(', '),
                    keywords: (prefs?.keywords || []).join(', '),
                });
            }
            this.profiles = out;
            this.ensureSelectedProfile();
            await Promise.all([this.loadResumes(), this.loadCoverLetters()]);
        },

        ensureSelectedProfile() {
            if (this.activeProfileId && this.profiles.some((p) => p.profile_id === this.activeProfileId)) {
                localStorage.setItem('ao_active_profile_id', this.activeProfileId);
                return;
            }
            const storedId = localStorage.getItem('ao_active_profile_id');
            if (storedId && this.profiles.some((p) => p.profile_id === storedId)) {
                this.activeProfileId = storedId;
                return;
            }
            const def = this.profiles.find((p) => p.is_default) || this.profiles[0];
            this.activeProfileId = def?.profile_id || null;
            if (this.activeProfileId) {
                localStorage.setItem('ao_active_profile_id', this.activeProfileId);
            }
        },

        async setActiveProfile(profileId) {
            this.activeProfileId = profileId || null;
            if (this.activeProfileId) {
                localStorage.setItem('ao_active_profile_id', this.activeProfileId);
            } else {
                localStorage.removeItem('ao_active_profile_id');
            }
            this.activeResumeId = null;
            await Promise.all([
                this.loadResumes(),
                this.loadCoverLetters(),
                this.loadCustomAnswers(this.activeProfileId),
            ]);
        },

        getProfileApplyDefaults(profileId) {
            if (!profileId) return {};
            try {
                const all = JSON.parse(localStorage.getItem('ao_profile_apply_defaults') || '{}');
                return (all && typeof all[profileId] === 'object' && all[profileId]) ? all[profileId] : {};
            } catch {
                return {};
            }
        },

        saveProfileApplyDefaults(profileId, patch = {}) {
            if (!profileId) return {};
            try {
                const all = JSON.parse(localStorage.getItem('ao_profile_apply_defaults') || '{}');
                const nextForProfile = { ...(all[profileId] || {}), ...patch };
                all[profileId] = nextForProfile;
                localStorage.setItem('ao_profile_apply_defaults', JSON.stringify(all));
                return nextForProfile;
            } catch {
                return {};
            }
        },

        clearProfileApplyDefaults(profileId, keys = []) {
            if (!profileId || !Array.isArray(keys) || !keys.length) return;
            try {
                const all = JSON.parse(localStorage.getItem('ao_profile_apply_defaults') || '{}');
                if (!all[profileId]) return;
                for (const k of keys) delete all[profileId][k];
                localStorage.setItem('ao_profile_apply_defaults', JSON.stringify(all));
            } catch {
                // ignore storage errors
            }
        },

        async saveProfile(payload) {
            if (this.isExtensionConnected) {
                const saved = await callExtension('save_profile', { profile: payload });
                this.activeProfileId = saved.profile_id;
            } else {
                const now = nowIso();
                let profileId = payload.profile_id || null;
                if (!profileId) {
                    if (payload.create_new) {
                        profileId = newId();
                        await db.user_profiles.add({ id: profileId, name: payload.profile_name || 'New Profile', is_default: payload.is_default ? 1 : 0, created_at: now, updated_at: now });
                    } else {
                        profileId = (await ensureDefaultProfile()).id;
                    }
                } else {
                    await db.user_profiles.update(profileId, { name: payload.profile_name, updated_at: now });
                }
                if (payload.is_default) await setDefaultProfile(profileId);
                const { github, linkedin, website } = parseProfileLinks(payload.links);
                const personal = { first_name: payload.first_name, last_name: payload.last_name, email: payload.email, phone: payload.phone || null, location: payload.location || null, github, linkedin, website, updated_at: now };
                const existingP = await db.personal_data.where('profile_id').equals(profileId).first();
                if (existingP) await db.personal_data.update(existingP.id, personal);
                else await db.personal_data.add({ id: newId(), profile_id: profileId, ...personal, created_at: now });

                const rolesArr = toStringArray(payload.roles);
                const locsArr = toStringArray(payload.locations);
                const kwArr = toStringArray(payload.keywords);
                const existingPrefs = await db.search_preferences.where('profile_id').equals(profileId).first();
                if (rolesArr.length > 0) {
                    if (existingPrefs) await db.search_preferences.update(existingPrefs.id, { roles: rolesArr, locations: locsArr, keywords: kwArr, updated_at: now });
                    else await db.search_preferences.add({ id: newId(), profile_id: profileId, roles: rolesArr, locations: locsArr, keywords: kwArr, urls: [], platform_ids: [], page_limit: 2, updated_at: now });
                } else if (existingPrefs) {
                    await db.search_preferences.delete(existingPrefs.id);
                }
                this.activeProfileId = profileId;
            }
            if (this.activeProfileId) {
                localStorage.setItem('ao_active_profile_id', this.activeProfileId);
            }
            await this.loadProfiles();
            await this.refreshDisplay();
        },

        async removeProfile(profileId) {
            if (this.isExtensionConnected) await callExtension('delete_profile', { profileId });
            else {
                await deleteProfileCascade(profileId);
                await ensureDefaultProfile();
            }
            if (localStorage.getItem('ao_active_profile_id') === profileId) {
                localStorage.removeItem('ao_active_profile_id');
            }
            try {
                const all = JSON.parse(localStorage.getItem('ao_profile_apply_defaults') || '{}');
                if (all[profileId]) {
                    delete all[profileId];
                    localStorage.setItem('ao_profile_apply_defaults', JSON.stringify(all));
                }
            } catch {
                // ignore storage errors
            }
            this.activeProfileId = null;
            this.activeResumeId = null;
            await this.loadProfiles();
            await this.refreshDisplay();
        },

        async loadResumes() {
            if (!this.activeProfileId) {
                this.profileResumes = [];
                this.activeResumeId = null;
                return;
            }
            if (this.isExtensionConnected) {
                try {
                    const list = await callExtension('get_resumes', { profileId: this.activeProfileId });
                    this.profileResumes = list;
                    if (!this.activeResumeId || !list.some((r) => r.id === this.activeResumeId)) {
                        this.activeResumeId = list[0]?.id || null;
                    }
                    return;
                } catch (err) {
                    logger.warn('appStore.loadResumes', 'Extension resume load failed; using local cache', err);
                }
            }
            const rows = await db.resumes.where('profile_id').equals(this.activeProfileId).toArray();
            rows.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
            const out = [];
            for (const r of rows) {
                const skillRows = r.skill_ids?.length ? await db.skills.bulkGet(r.skill_ids) : [];
                out.push({ ...r, skills: skillRows.filter(Boolean).map((s) => s.name) });
            }
            this.profileResumes = out;
            if (!this.activeResumeId || !out.some((r) => r.id === this.activeResumeId)) {
                this.activeResumeId = out[0]?.id || null;
            }
        },

        async saveResume(payload, pendingFile) {
            const profileId = payload.profile_id || this.activeProfileId || (await ensureDefaultProfile()).id;
            this.activeProfileId = profileId;
            const targetFileName = pendingFile?.file_name ? String(pendingFile.file_name).trim().toLowerCase() : null;
            const targetTitle = payload.title ? String(payload.title).trim().toLowerCase() : null;
            const duplicates = this.profileResumes.filter((r) => r.profile_id === profileId && r.id !== payload.id);
            if (targetFileName && duplicates.some((r) => r.file_name && r.file_name.trim().toLowerCase() === targetFileName)) {
                throw new Error(`A resume with file "${pendingFile.file_name}" already exists for this profile.`);
            }
            if (!payload.id && targetTitle && duplicates.some((r) => r.title && r.title.trim().toLowerCase() === targetTitle)) {
                throw new Error(`A resume named "${payload.title}" already exists for this profile.`);
            }
            if (this.isExtensionConnected) {
                const saved = await callExtension('save_resume', { resume: { ...payload, profile_id: profileId, ...(pendingFile || {}) } });
                this.activeResumeId = saved.id;
            } else {
                const now = nowIso();
                const existing = payload.id ? await db.resumes.get(payload.id) : null;
                const skillIds = [];
                for (const s of payload.skills) skillIds.push(await getOrCreateByName('skills', s));
                let file_name = existing?.file_name || null;
                let mime_type = existing?.mime_type || null;
                let file_data = existing?.file_data || null;
                if (pendingFile?.clear_file) {
                    file_name = null; mime_type = null; file_data = null;
                } else if (pendingFile?.file_data_b64) {
                    file_name = pendingFile.file_name;
                    mime_type = pendingFile.mime_type;
                    file_data = base64ToBlob(pendingFile.file_data_b64, mime_type);
                }
                const rec = {
                    id: payload.id || newId(),
                    profile_id: profileId,
                    title: payload.title,
                    summary: payload.summary || null,
                    plain_text: payload.plain_text,
                    skill_ids: skillIds,
                    file_name,
                    mime_type,
                    created_at: existing?.created_at || now,
                    updated_at: now,
                };
                if (file_data) rec.file_data = file_data;
                await db.resumes.put(rec);
                this.activeResumeId = rec.id;
            }
            await this.loadResumes();
            await this.refreshDisplay();
        },

        async removeResume(resumeId) {
            if (this.isExtensionConnected) await callExtension('delete_resume', { resumeId });
            else await deleteResume(resumeId);
            this.activeResumeId = null;
            await this.loadResumes();
            await this.refreshDisplay();
        },

        async loadCoverLetters() {
            if (!this.activeProfileId) {
                this.profileCoverLetters = [];
                return;
            }
            if (this.isExtensionConnected) {
                try {
                    const list = await callExtension('get_cover_letters', { profileId: this.activeProfileId });
                    this.profileCoverLetters = Array.isArray(list)
                        ? list.toSorted((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
                        : [];
                    return;
                } catch (err) {
                    logger.warn('appStore.loadCoverLetters', 'Extension cover letters load failed; using local cache', err);
                }
            }
            const rows = await db.cover_letters.where('profile_id').equals(this.activeProfileId).toArray();
            rows.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
            this.profileCoverLetters = rows;
        },

        async removeCoverLetter(coverLetterId) {
            await db.transaction('rw', [db.cover_letters, db.applications], async () => {
                await db.applications.where('cover_letter_id').equals(coverLetterId).modify({ cover_letter_id: null });
                await db.cover_letters.delete(coverLetterId);
            });
            await this.loadCoverLetters();
            await this.refreshDisplay();
        },

        async renameResumeFile(resumeId, newFileName) {
            const cleanName = String(newFileName || '').trim();
            if (!resumeId || !cleanName) throw new Error('File name cannot be empty.');
            const target = this.profileResumes.find((r) => r.id === resumeId) || (await db.resumes.get(resumeId));
            if (!target) throw new Error('Resume not found.');
            const duplicates = this.profileResumes.filter((r) => r.profile_id === target.profile_id && r.id !== resumeId);
            if (duplicates.some((r) => r.file_name && r.file_name.trim().toLowerCase() === cleanName.toLowerCase())) {
                throw new Error(`A resume with file "${cleanName}" already exists for this profile.`);
            }
            if (this.isExtensionConnected) {
                let skillNames = Array.isArray(target.skills) ? target.skills : [];
                if (!skillNames.length && Array.isArray(target.skill_ids) && target.skill_ids.length) {
                    const rows = await db.skills.bulkGet(target.skill_ids);
                    skillNames = rows.filter(Boolean).map((s) => s.name);
                }
                await callExtension('save_resume', {
                    resume: {
                        id: target.id,
                        profile_id: target.profile_id,
                        title: target.title,
                        summary: target.summary || null,
                        plain_text: target.plain_text,
                        skills: skillNames,
                        file_name: cleanName,
                        mime_type: target.mime_type || 'application/pdf',
                    },
                });
            }
            await db.resumes.update(resumeId, { file_name: cleanName, updated_at: nowIso() });
            await this.loadResumes();
            await this.refreshDisplay();
            return cleanName;
        },

        async attachFileToResume(resumeId, profileId, pendingFile) {
            const targetProfileId = profileId || this.activeProfileId || (await ensureDefaultProfile()).id;
            let existing = resumeId ? await db.resumes.get(resumeId) : null;
            if (!existing && this.isExtensionConnected) {
                const list = await callExtension('get_resumes', { profileId: targetProfileId }).catch(() => []);
                existing = (resumeId ? list.find((r) => r.id === resumeId) : null) || list[0] || null;
            }
            let skillNames = [];
            if (Array.isArray(existing?.skills) && existing.skills.length) {
                skillNames = existing.skills;
            } else if (Array.isArray(existing?.skill_ids) && existing.skill_ids.length) {
                const rows = await db.skills.bulkGet(existing.skill_ids);
                skillNames = rows.filter(Boolean).map((s) => s.name);
            }
            await this.saveResume(
                {
                    id: existing?.id || newId(),
                    profile_id: targetProfileId,
                    title: existing?.title || pendingFile.file_name.replace(/\.[^.]+$/, '').slice(0, 150) || 'Uploaded Resume',
                    summary: existing?.summary || null,
                    plain_text: existing?.plain_text || `Attached resume file: ${pendingFile.file_name}`,
                    skills: skillNames,
                },
                pendingFile
            );
            return this.activeResumeId;
        },

        async loadJobs() {
            if (this.isExtensionConnected) {
                try {
                    const remoteJobs = await callExtension('get_jobs');
                    const plainJobs = Array.isArray(remoteJobs) ? structuredClone(remoteJobs) : [];
                    await db.automation_jobs.clear();
                    if (plainJobs.length) await db.automation_jobs.bulkPut(plainJobs);
                    this.jobs = plainJobs;
                    return;
                } catch (err) {
                    logger.warn('appStore.loadJobs', 'Extension jobs load failed; using local cache', err);
                }
            }
            this.jobs = await db.automation_jobs.toArray();
        },

        async saveJob(job) {
            const plainJob = structuredClone(deepToRaw(job));
            if (this.isExtensionConnected) {
                const saved = await callExtension('save_job', { job: plainJob });
                await db.automation_jobs.put(structuredClone(saved));
            } else {
                await db.automation_jobs.put(plainJob);
            }
            await this.loadJobs();
            await this.refreshDisplay();
        },

        async removeJob(id) {
            if (this.isExtensionConnected) await callExtension('delete_job', { id });
            await db.automation_jobs.delete(id);
            await this.loadJobs();
        },

        async loadSettings() {
            if (this.isExtensionConnected) {
                try {
                    const remote = await callExtension('get_settings');
                    for (const [k, v] of Object.entries(remote)) {
                        await setSetting(k, v).catch((err) => logger.warn('appStore.loadSettings', `Skipped setting ${k}`, err));
                    }
                } catch (err) {
                    logger.warn('appStore.loadSettings', 'Extension settings load failed; using local cache', err);
                }
            }
            const fallbackServerUrl = (typeof window !== 'undefined' && window.location?.protocol === 'https:')
                ? PROD_SERVER_URL
                : LOCAL_SERVER_URL;
            this.settings = {
                server_base_url: (await getSetting('server_base_url')) || fallbackServerUrl,
                private_use_only: Boolean(await getSetting('private_use_only')),
                use_backend_ai: (await getSetting('use_backend_ai')) !== false,
                auto_sync_pwa_on_grab: (await getSetting('auto_sync_pwa_on_grab')) !== false,
                submission_mode: (await getSetting('submission_mode')) || 'semi_automated',
                autoapply_speed_preset: (await getSetting('autoapply_speed_preset')) || 'balanced',
                autoapply_field_delay_ms: Number((await getSetting('autoapply_field_delay_ms')) ?? 40),
                autoapply_pre_submit_delay_ms: Number((await getSetting('autoapply_pre_submit_delay_ms')) ?? 150),
                autoapply_next_vacancy_delay_ms: Number((await getSetting('autoapply_next_vacancy_delay_ms')) ?? 400),
                autoapply_page_timeout_ms: Number((await getSetting('autoapply_page_timeout_ms')) ?? 12000),
                autoapply_require_zero_unknown_fields: (await getSetting('autoapply_require_zero_unknown_fields')) !== false,
            };
            await this.loadAiConfigs();
        },

        async updateSetting(key, value) {
            this.settings[key] = value;
            await saveSingleSetting(key, value, this.isExtensionConnected);
        },

        async loadAiConfigs() {
            if (this.isExtensionConnected) {
                try {
                    this.aiConfigs = await callExtension('get_ai_configurations');
                    const c = await callExtension('get_ai_consent');
                    this.aiConsent = { consented: Boolean(c?.consented), givenAt: c?.givenAt || null };
                    return;
                } catch (err) {
                    logger.warn('appStore.loadAiConfigs', 'Extension AI config load failed; using local cache', err);
                }
            }
            const rows = await db.ai_configurations.toArray();
            rows.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
            this.aiConfigs = rows.map((c) => ({
                id: c.id,
                provider_name: c.provider_name,
                api_endpoint: c.api_endpoint || null,
                model_name: c.model_name,
                is_active: c.is_active,
                has_api_key: Boolean(c.api_key_enc),
            }));
            this.aiConsent = {
                consented: await hasAiConsent(),
                givenAt: await getSetting('ai_consent_given_at'),
            };
            await this.loadAiHistory();
        },

        async loadAiHistory() {
            if (this.isExtensionConnected) {
                try {
                    const remote = await callExtension('get_ai_history', { limit: 100 });
                    if (Array.isArray(remote)) {
                        this.aiHistory = remote;
                        return;
                    }
                } catch (err) {
                    logger.warn('appStore.loadAiHistory', 'Extension AI history load failed; using local cache', err);
                }
            }
            this.aiHistory = await listAiCallHistory({ limit: 100 });
        },

        async recordAiCall(entry) {
            const saved = await saveAiCallHistoryEntry(entry);
            if (this.isExtensionConnected) {
                await callExtension('save_ai_history', { entry: saved }).catch((err) => {
                    logger.warn('appStore.recordAiCall', 'Extension AI history sync failed', err);
                });
            }
            await this.loadAiHistory();
            return saved;
        },

        async submitAiFeedback(item, rating) {
            await updateAiHistoryFeedback(item.id, rating);
            if (this.isExtensionConnected) {
                await callExtension('update_ai_history_feedback', { id: item.id, rating }).catch(() => {});
            }
            await this.loadAiHistory();
        },

        async clearAiHistory() {
            await clearAiCallHistory();
            if (this.isExtensionConnected) {
                await callExtension('clear_ai_history').catch(() => {});
            }
            this.aiHistory = [];
        },

        async saveAiConfig(cfg) {
            if (this.isExtensionConnected) {
                this.aiConfigs = await callExtension('save_ai_configuration', { config: cfg });
            } else {
                const id = await saveAiConfiguration(cfg);
                if (cfg.is_active) await setActiveAiConfiguration(id);
                await this.loadAiConfigs();
            }
        },

        async activateAiConfig(id) {
            if (this.isExtensionConnected) this.aiConfigs = await callExtension('set_active_ai_configuration', { id });
            else {
                await setActiveAiConfiguration(id);
                await this.loadAiConfigs();
            }
        },

        async removeAiConfig(id) {
            if (this.isExtensionConnected) this.aiConfigs = await callExtension('delete_ai_configuration', { id });
            else {
                await deleteAiConfiguration(id);
                await this.loadAiConfigs();
            }
        },

        async saveManualVacancy(payload) {
            const cleanUrl = String(payload.url || '').trim();
            let host = null;
            try {
                host = new URL(cleanUrl).hostname.replace(/^www\./, '').toLowerCase();
            } catch {
                throw new Error('A valid http(s) vacancy URL is required.');
            }

            let platform_id = payload.platform_id || null;
            if (!platform_id && host) {
                const matchedPlat = this.platforms.find((p) => host === p.code || host.endsWith('.' + p.code));
                if (matchedPlat) platform_id = matchedPlat.id;
            }
            const source_host = platform_id ? null : host;

            const cleanCompany = String(payload.company_name || '').trim().slice(0, 255);
            const localCompanyId = cleanCompany ? await getOrCreateByName('companies_dict', cleanCompany) : null;

            const cleanSkills = [...new Set(toStringArray(payload.skills))];
            const localSkillIds = [];
            for (const sk of cleanSkills) {
                localSkillIds.push(await getOrCreateByName('skills', sk));
            }

            const desc = payload.description != null ? String(payload.description).trim() : '';
            const record = {
                id: payload.id || newId(),
                platform_id,
                source_host,
                position_id: payload.position_id || null,
                full_position_name: String(payload.full_position_name || '').trim().slice(0, 255),
                company_id: localCompanyId,
                address: String(payload.address || '').trim() || null,
                region_id: null,
                country_id: null,
                city_id: null,
                salary_from: payload.salary_from ?? null,
                salary_to: payload.salary_to ?? null,
                currency_id: payload.currency_id || null,
                level_id: payload.level_id || null,
                work_format_id: payload.work_format_id || null,
                employment_type_id: payload.employment_type_id || null,
                url: cleanUrl,
                description: desc || null,
                posted_at: payload.posted_at || null,
                sync_level: 'none',
                source: payload.source || 'manual',
                status: desc ? 'complete' : 'new',
                skill_ids: localSkillIds,
            };

            const wasBlacklistedLocally = await isUrlBlacklisted(cleanUrl);
            let unblacklistedRemote = false;

            if (this.isExtensionConnected) {
                const saved = await callExtension('save_vacancy', {
                    vacancy: {
                        ...record,
                        company_name: cleanCompany,
                        skills: cleanSkills,
                    },
                });
                unblacklistedRemote = Boolean(saved?.unblacklisted);
                if (wasBlacklistedLocally) {
                    await removeBlacklistByUrl(cleanUrl);
                }
                await mirrorVacanciesToLocalDb([
                    {
                        ...saved,
                        company_id: localCompanyId,
                        company_name: cleanCompany || null,
                        skill_ids: localSkillIds,
                    },
                ]);
            } else {
                await saveVacancy(record, { source: record.source });
            }

            await this.loadBlacklist();
            await this.refreshDisplay();
            return { id: record.id, unblacklisted: Boolean(wasBlacklistedLocally || unblacklistedRemote) };
        },

        async removeApplication(appId) {
            if (this.isExtensionConnected) {
                await callExtension('delete_application', { id: appId });
            }
            await deleteApplication(appId);
            await this.refreshDisplay();
        },

        async clearDrafts({ profileId = null, deleteDraftCoverLetters = false } = {}) {
            let res;
            if (this.isExtensionConnected) {
                res = await callExtension('clear_draft_applications', { profileId, deleteDraftCoverLetters });
            }
            const localRes = await clearDraftApplications(profileId, { deleteDraftCoverLetters });
            await this.refreshDisplay();
            return res || localRes;
        },

        async bulkDeleteVacancies(vacancyIds, { blacklist = true, deleteDrafts = true } = {}) {
            let res;
            if (this.isExtensionConnected) {
                res = await callExtension('bulk_delete_vacancies', { vacancyIds, blacklist, deleteDrafts }, 10000);
            }
            const localRes = await deleteVacanciesBulk(vacancyIds, { blacklist, deleteDrafts });
            await this.loadBlacklist();
            await this.refreshDisplay();
            return res || localRes;
        },

        async loadBlacklist() {
            if (this.isExtensionConnected) {
                try {
                    const remote = await callExtension('get_blacklist');
                    const plain = Array.isArray(remote) ? structuredClone(remote) : [];
                    await db.vacancy_blacklist.clear();
                    if (plain.length) await db.vacancy_blacklist.bulkPut(plain);
                    this.blacklist = plain.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
                    return;
                } catch (err) {
                    logger.warn('appStore.loadBlacklist', 'Extension blacklist load failed; using local cache', err);
                }
            }
            const local = await db.vacancy_blacklist.toArray();
            this.blacklist = local.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
        },

        async addBlacklistUrls(items) {
            if (this.isExtensionConnected) {
                await callExtension('add_to_blacklist', { items });
            }
            const added = await addVacanciesToBlacklist(items);
            await this.loadBlacklist();
            return added;
        },

        async removeBlacklistItem(id) {
            if (this.isExtensionConnected) {
                await callExtension('remove_from_blacklist', { id });
            }
            await removeBlacklistEntry(id);
            await this.loadBlacklist();
        },

        async clearAllBlacklist() {
            if (this.isExtensionConnected) {
                await callExtension('clear_blacklist');
            }
            await clearVacancyBlacklist();
            await this.loadBlacklist();
        },

        async loadAutoApplyJobs() {
            if (this.isExtensionConnected) {
                try {
                    const remote = await callExtension('get_autoapply_jobs');
                    const plain = Array.isArray(remote) ? structuredClone(remote) : [];
                    await db.autoapply_jobs.clear();
                    if (plain.length) await db.autoapply_jobs.bulkPut(plain);
                    this.autoapplyJobs = plain;
                    return;
                } catch (err) {
                    logger.warn('appStore.loadAutoApplyJobs', 'Extension AutoApply jobs load failed; using local cache', err);
                }
            }
            const local = await db.autoapply_jobs.toArray();
            this.autoapplyJobs = local.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
        },

        async createAutoApplyJob(jobPayload, { startImmediately = true } = {}) {
            if (!this.isExtensionConnected) {
                throw new Error('Extension must be connected to create or run AutoApply jobs.');
            }
            const plain = structuredClone(deepToRaw(jobPayload));
            const saved = await callExtension('save_autoapply_job', { job: plain, startImmediately }, 10000);
            if (saved) await db.autoapply_jobs.put(structuredClone(saved));
            await this.loadAutoApplyJobs();
            return saved;
        },

        async startAutoApplyJob(jobId) {
            await callExtension('start_autoapply_job', { jobId });
            await this.loadAutoApplyJobs();
        },

        async pauseAutoApplyJob(jobId) {
            await callExtension('pause_autoapply_job', { jobId });
            await this.loadAutoApplyJobs();
        },

        async cancelAutoApplyJob(jobId) {
            await callExtension('cancel_autoapply_job', { jobId });
            await this.loadAutoApplyJobs();
        },

        async deleteAutoApplyJob(jobId) {
            if (this.isExtensionConnected) {
                await callExtension('delete_autoapply_job', { jobId });
            }
            await db.autoapply_jobs.delete(jobId);
            await this.loadAutoApplyJobs();
        },

        async retryOrSkipAutoApplyItem(jobId, vacancyId, mode, { runImmediately = false } = {}) {
            await callExtension('retry_or_skip_autoapply_item', { jobId, vacancyId, mode, runImmediately });
            await this.loadAutoApplyJobs();
        },

        async saveFormSelectorMapping(targetUrl, elementCode, selectorString) {
            return callExtension('save_form_selector_mapping', { targetUrl, elementCode, selectorString });
        },

        async removeVacancy(vacancyId) {
            if (this.isExtensionConnected) {
                await callExtension('delete_vacancy', { id: vacancyId });
            }
            const existsLocally = await db.local_vacancies.get(vacancyId);
            if (existsLocally) {
                await deleteVacancy(vacancyId);
            }
            await this.refreshDisplay();
        },

        async clearVacancies() {
            if (this.isExtensionConnected) {
                try {
                    await callExtension('clear_vacancies');
                } catch (err) {
                    logger.warn('appStore.clearVacancies', 'Failed clearing vacancies in extension', err);
                    this.notify(`Could not clear extension vacancies: ${err.message}. Cleared local PWA cache only.`, 'warning', 6000);
                }
            }
            const rows = await db.local_vacancies.toArray();
            let skipped = 0;
            for (const r of rows) {
                try {
                    await deleteVacancy(r.id);
                } catch (err) {
                    logger.warn('appStore.clearVacancies', 'Kept vacancy with linked application', { id: r.id, error: err?.message });
                    skipped++;
                }
            }
            await this.refreshDisplay();
            return skipped;
        },

        requestAiConsent(endpointLabel) {
            return new Promise((resolve) => {
                this.consentRequest = { endpointLabel, resolve };
            });
        },

        async resolveAiConsent(accepted) {
            if (!this.consentRequest) return;
            const { resolve } = this.consentRequest;
            if (accepted) {
                await recordAiConsent('1.0');
                if (this.isExtensionConnected) {
                    await callExtension('set_ai_consent', { version: '1.0' }).catch((err) => {
                            logger.warn('appStore.resolveAiConsent', 'Failed syncing AI consent to extension', err);
                    });
                }
                await this.loadAiConfigs();
            }
            this.consentRequest = null;
            resolve(accepted);
        },
    },
});
