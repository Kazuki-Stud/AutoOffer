<template>
    <div class="pwa-view">
        <div class="pwa-card">
            <div class="vacancy-detail-header">
                <router-link to="/vacancies" class="secondary-btn ao-nav-link" aria-label="Back to Vacancies">
                    ← Back
                </router-link>
                <div v-if="vacancy" class="vacancy-detail-actions">
                    <button type="button" class="secondary-btn" @click="editModalOpen = true">
                        Edit
                    </button>
                    <button
                        type="button"
                        class="vacancy-icon-btn vacancy-icon-btn--danger"
                        aria-label="Delete vacancy"
                        title="Delete vacancy"
                        @click="confirmDelete"
                    >
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            <line x1="10" y1="11" x2="10" y2="17" />
                            <line x1="14" y1="11" x2="14" y2="17" />
                        </svg>
                    </button>
                    <a
                        v-if="safeUrl"
                        class="secondary-btn ao-nav-link"
                        :href="safeUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Open Original
                    </a>
                    <router-link :to="`/apply/${vacancy.id}`" class="primary-btn ao-nav-link">
                        Review &amp; Apply
                    </router-link>
                </div>
            </div>
        </div>

        <div v-if="store.loading && !vacancy" class="pwa-card">
            <div class="ao-skeleton"></div>
        </div>

        <div v-else-if="!vacancy" class="pwa-card empty-state">
            <h2>Vacancy Not Found</h2>
            <p>This vacancy may have been deleted or has not been synced to this device yet.</p>
            <router-link to="/vacancies" class="primary-btn ao-nav-link">Back to Vacancies</router-link>
        </div>

        <template v-else>
            <div class="pwa-card vacancy-detail-hero">
                <div class="vacancy-detail-title-row">
                    <div>
                        <h2 class="vacancy-detail-title">{{ vacancy.full_position_name || 'Untitled Vacancy' }}</h2>
                        <div class="vacancy-company-row">
                            <span class="vacancy-company">{{ companyLabel || 'Company not specified' }}</span>
                        </div>
                    </div>
                    <div class="vacancy-detail-status-box">
                        <span class="vacancy-source-badge">{{ sourceLabel }}</span>
                        <select
                            class="form-select ao-select-compact vacancy-status-select"
                            :value="existingApp?.status || ''"
                            aria-label="Application status"
                            @change="store.upsertVacancyStatus(vacancy.id, $event.target.value)"
                        >
                            <option value="">Not Applied</option>
                            <option v-for="st in APPLICATION_STATUSES" :key="st" :value="st">{{ st }}</option>
                        </select>
                    </div>
                </div>

                <div v-if="badges.length" class="vacancy-badges-row">
                    <span v-for="badge in badges" :key="badge.text" class="vacancy-meta-pill" :class="badge.cls">
                        {{ badge.text }}
                    </span>
                </div>

                <div v-if="salaryLabel" class="vacancy-salary">
                    {{ salaryLabel }}
                </div>

                <div class="ao-modal-meta-grid">
                    <div v-for="m in metaItems" :key="m.label" class="ao-modal-meta-item">
                        <span class="ao-modal-meta-label">{{ m.label }}</span>
                        <span class="ao-modal-meta-value">{{ m.value }}</span>
                    </div>
                </div>
            </div>

            <div v-if="skills.length" class="pwa-card">
                <div class="card-header-bar">
                    <h2>Detected &amp; Tagged Skills</h2>
                    <span class="tag-status">{{ skills.length }} skill{{ skills.length === 1 ? '' : 's' }}</span>
                </div>
                <div class="skill-chips-row">
                    <span v-for="sk in skills" :key="sk" class="skill-chip-sm">{{ sk }}</span>
                </div>
            </div>

            <div class="pwa-card">
                <div class="card-header-bar">
                    <h2>Job Description</h2>
                </div>
                <div class="vacancy-detail-description">
                    <p v-for="(line, idx) in descLines" :key="idx">{{ line }}</p>
                </div>
            </div>

            <FormMapPanel :vacancy="vacancy" :profile-id="store.activeProfileId || ''" />

            <div class="pwa-card">
                <div class="card-header-bar">
                    <div>
                        <h2>Collected Fields &amp; Selector Diagnostics</h2>
                        <span class="status-msg">Exact fields stored in local_vacancies</span>
                    </div>
                    <div class="header-actions">
                        <span class="ao-pill" :data-status="vacancy.status === 'complete' ? 'complete' : 'basic'">
                            status: {{ vacancy.status || 'new' }} · source: {{ vacancy.source || 'auto' }}
                        </span>
                        <button type="button" class="secondary-btn btn-xs" @click="showRawJson = !showRawJson">
                            {{ showRawJson ? 'Hide Raw JSON' : 'Show Raw JSON' }}
                        </button>
                        <button type="button" class="secondary-btn btn-xs" aria-label="Copy JSON" @click="copyRawJson">
                            Copy
                        </button>
                    </div>
                </div>

                <dl class="collected-fields-detail-grid">
                    <div
                        v-for="row in collectedFieldRows"
                        :key="row.key"
                        class="collected-field-detail-item"
                        :class="{ 'is-missing': !row.captured }"
                    >
                        <dt>{{ row.label }}</dt>
                        <dd>{{ row.value }}</dd>
                    </div>
                </dl>

                <pre v-if="showRawJson" class="collected-raw-json">{{ rawJsonText }}</pre>
            </div>
        </template>

        <VacancyFormModal
            :open="editModalOpen"
            :vacancy="vacancy"
            @close="editModalOpen = false"
            @saved="reloadFromDb"
        />
    </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { db } from '../../../extension/database/database.js';
import FormMapPanel from '../components/FormMapPanel.vue';
import VacancyFormModal from '../components/VacancyFormModal.vue';
import { APPLICATION_STATUSES } from '../models/constants.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';
import { formatDate, formatDateTime, isSafeHttpUrl } from '../utils/helpers.js';

const route = useRoute();
const router = useRouter();
const store = useAppStore();

const fallbackVacancy = ref(null);
const editModalOpen = ref(false);
const showRawJson = ref(false);
const resolvedRefs = ref({ position: null, region: null, country: null, city: null });

const vacancyId = computed(() =>
    typeof route.params.vacancyId === 'string' ? route.params.vacancyId.trim() : ''
);

const vacancy = computed(() => {
    if (!vacancyId.value) return null;
    return store.vacancies.find((v) => v.id === vacancyId.value) || fallbackVacancy.value || null;
});

async function reloadFromDb() {
    if (!vacancyId.value) {
        fallbackVacancy.value = null;
        resolvedRefs.value = { position: null, region: null, country: null, city: null };
        return;
    }
    let current = store.vacancies.find((v) => v.id === vacancyId.value) || null;
    if (!current) {
        fallbackVacancy.value = (await db.local_vacancies.get(vacancyId.value).catch(() => null)) || null;
        current = fallbackVacancy.value;
    } else {
        fallbackVacancy.value = null;
    }
    if (current) {
        const [pos, reg, ctr, cty] = await Promise.all([
            current.position_id ? db.positions_dict.get(current.position_id).catch(() => null) : null,
            current.region_id ? db.regions_dict.get(current.region_id).catch(() => null) : null,
            current.country_id ? db.countries_dict.get(current.country_id).catch(() => null) : null,
            current.city_id ? db.cities_dict.get(current.city_id).catch(() => null) : null,
        ]);
        resolvedRefs.value = {
            position: pos?.name || null,
            region: reg?.name || null,
            country: ctr?.name || null,
            city: cty?.name || null,
        };
    }
}

watch(vacancyId, () => {
    reloadFromDb();
}, { immediate: true });

const companyLabel = computed(() => (vacancy.value ? store.resolveCompanyLabel(vacancy.value) : null));
const sourceLabel = computed(() => (vacancy.value ? store.resolveSourceLabel(vacancy.value) : 'Direct'));
const safeUrl = computed(() => (vacancy.value && isSafeHttpUrl(vacancy.value.url) ? vacancy.value.url : null));
const existingApp = computed(() => (vacancy.value ? store.applicationsByVacancy.get(vacancy.value.id) : null));
const skills = computed(() => (vacancy.value ? store.extractVacancySkills(vacancy.value) : []));

const descLines = computed(() =>
    String(vacancy.value?.description || 'No full description stored locally.')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
);

const workFormat = computed(() => {
    const item = vacancy.value;
    if (!item) return null;
    if (item.work_format_id) {
        const row = store.workFormatsMap.get(item.work_format_id);
        if (row?.name) return row.name === 'Offline' ? 'On-site' : row.name;
    }
    const hay = `${item.full_position_name || ''} ${item.address || ''} ${(item.description || '').slice(0, 1500)}`;
    if (/\bhybrid\b/i.test(hay)) return 'Hybrid';
    if (/\b(?:remote|work from home|wfh|distributed|telecommute)\b/i.test(hay)) return 'Remote';
    if (/\b(?:on[- ]?site|in[- ]?office|offline)\b/i.test(hay)) return 'On-site';
    return null;
});

const levelLabel = computed(() => {
    const item = vacancy.value;
    if (!item) return null;
    if (item.level_id) {
        const row = store.levelsMap.get(item.level_id);
        if (row?.name) return row.name;
    }
    const title = item.full_position_name || '';
    if (/\b(?:intern|internship)\b/i.test(title)) return 'Intern';
    if (/\b(?:junior|jr\.?|entry[- ]?level)\b/i.test(title)) return 'Junior';
    if (/\b(?:middle|mid[- ]?level)\b/i.test(title)) return 'Middle';
    if (/\b(?:senior|sr\.?|staff|principal)\b/i.test(title)) return 'Senior';
    if (/\blead\b/i.test(title)) return 'Lead';
    return null;
});

const employmentLabel = computed(() => {
    const item = vacancy.value;
    if (!item) return null;
    if (item.employment_type_id) {
        const row = store.employmentTypesMap.get(item.employment_type_id);
        if (row?.name) return row.name;
    }
    const hay = `${item.full_position_name || ''} ${(item.description || '').slice(0, 1500)}`;
    if (/\bfull[- ]?time\b/i.test(hay)) return 'Full-time';
    if (/\bpart[- ]?time\b/i.test(hay)) return 'Part-time';
    if (/\b(?:contract|contractor|freelance|b2b)\b/i.test(hay)) return 'Contract';
    return null;
});

const salaryLabel = computed(() => {
    const item = vacancy.value;
    if (!item) return null;
    if (item.salary_from != null || item.salary_to != null) {
        const code = item.currency_id ? (store.currenciesMap.get(item.currency_id)?.code || '') : '';
        const from = item.salary_from;
        const to = item.salary_to;
        if (from != null && to != null) return `${from}–${to}${code ? ` ${code}` : ''}`;
        if (from != null) return `From ${from}${code ? ` ${code}` : ''}`;
        return `Up to ${to}${code ? ` ${code}` : ''}`;
    }
    const hay = `${item.full_position_name || ''} ${(item.description || '').slice(0, 1200)}`;
    const m = hay.match(/(?:[$€£]\s?\d{2,3}[,\s]?\d{3}|\b\d{2,3}\s?k\s?(?:USD|EUR|GBP)?\b)/i);
    return m ? m[0].trim() : null;
});

const badges = computed(() => {
    const out = [];
    if (workFormat.value) {
        out.push({ text: workFormat.value, cls: workFormat.value === 'Remote' ? 'vacancy-meta-pill--accent' : '' });
    }
    if (levelLabel.value) out.push({ text: levelLabel.value, cls: '' });
    if (employmentLabel.value) out.push({ text: employmentLabel.value, cls: '' });
    const match = vacancy.value ? store.matchByVacancy.get(vacancy.value.id) : null;
    if (match?.score != null) out.push({ text: `${match.score}% Match`, cls: 'vacancy-meta-pill--accent' });
    return out;
});

const metaItems = computed(() => {
    if (!vacancy.value) return [];
    const match = store.matchByVacancy.get(vacancy.value.id);
    const items = [
        { label: 'Company', value: companyLabel.value || 'Not specified' },
        { label: 'Source Website', value: sourceLabel.value },
        { label: 'Posted Date', value: vacancy.value.posted_at ? formatDate(vacancy.value.posted_at) : 'Unavailable' },
        { label: 'Application Status', value: existingApp.value ? existingApp.value.status : 'Not Applied' },
    ];
    if (match?.score != null) items.push({ label: 'AI Match Score', value: `${match.score}%` });
    if (vacancy.value.address) items.push({ label: 'Location', value: vacancy.value.address });
    return items;
});

const collectedFieldRows = computed(() => {
    const v = vacancy.value;
    if (!v) return [];
    const plat = v.platform_id ? store.platformsMap.get(v.platform_id) : null;
    const dbSkills = Array.isArray(v.skill_ids)
        ? v.skill_ids.map((id) => store.skillsMap.get(id)).filter(Boolean)
        : [];
    const cur = v.currency_id ? store.currenciesMap.get(v.currency_id) : null;
    const storedLvl = v.level_id ? store.levelsMap.get(v.level_id)?.name : null;
    const storedFmt = v.work_format_id ? store.workFormatsMap.get(v.work_format_id)?.name : null;
    const storedEmp = v.employment_type_id ? store.employmentTypesMap.get(v.employment_type_id)?.name : null;
    const descLen = v.description ? v.description.trim().length : 0;

    return [
        { key: 'id', label: 'id', value: v.id, captured: Boolean(v.id) },
        { key: 'full_position_name', label: 'full_position_name (title selector)', value: v.full_position_name || 'Not captured', captured: Boolean(v.full_position_name) },
        { key: 'url', label: 'url (link selector)', value: v.url || 'Not captured', captured: Boolean(v.url) },
        { key: 'company', label: 'company_id (company selector)', value: companyLabel.value ? `${companyLabel.value} (${v.company_id})` : 'Not captured (null)', captured: Boolean(companyLabel.value) },
        { key: 'description', label: 'description (description selector)', value: descLen > 0 ? `Captured (${descLen} chars)` : 'Not captured (null)', captured: descLen > 0 },
        { key: 'posted_at', label: 'posted_at', value: v.posted_at ? `${formatDateTime(v.posted_at)} (${v.posted_at})` : 'Not captured (null)', captured: Boolean(v.posted_at) },
        { key: 'address', label: 'address (location)', value: v.address || 'Not captured (null)', captured: Boolean(v.address) },
        { key: 'platform_id', label: 'platform_id', value: plat ? `${plat.name} (${plat.code})` : (v.platform_id || 'null'), captured: Boolean(v.platform_id) },
        { key: 'source_host', label: 'source_host', value: v.source_host || 'null', captured: Boolean(v.source_host) },
        { key: 'position_id', label: 'position_id', value: resolvedRefs.value.position || v.position_id || 'null', captured: Boolean(v.position_id) },
        { key: 'geo', label: 'region / country / city', value: resolvedRefs.value.city || resolvedRefs.value.country || resolvedRefs.value.region || 'null', captured: Boolean(v.city_id || v.country_id || v.region_id) },
        { key: 'salary', label: 'salary_from / salary_to / currency', value: (v.salary_from != null || v.salary_to != null) ? `${v.salary_from ?? '—'} to ${v.salary_to ?? '—'} ${cur?.code || v.currency_id || ''}`.trim() : 'Not captured (null)', captured: v.salary_from != null || v.salary_to != null },
        { key: 'level_id', label: 'level_id (stored / inferred)', value: storedLvl ? `${storedLvl} (stored)` : (levelLabel.value ? `${levelLabel.value} (inferred from text)` : 'Not captured'), captured: Boolean(storedLvl || levelLabel.value) },
        { key: 'work_format_id', label: 'work_format_id (stored / inferred)', value: storedFmt ? `${storedFmt} (stored)` : (workFormat.value ? `${workFormat.value} (inferred from text)` : 'Not captured'), captured: Boolean(storedFmt || workFormat.value) },
        { key: 'employment_type_id', label: 'employment_type_id (stored / inferred)', value: storedEmp ? `${storedEmp} (stored)` : (employmentLabel.value ? `${employmentLabel.value} (inferred from text)` : 'Not captured'), captured: Boolean(storedEmp || employmentLabel.value) },
        { key: 'skill_ids', label: 'skill_ids (stored / detected)', value: dbSkills.length ? `${dbSkills.join(', ')} (stored)` : (skills.value.length ? `${skills.value.join(', ')} (detected from text)` : 'None'), captured: dbSkills.length > 0 || skills.value.length > 0 },
        { key: 'source', label: 'source', value: v.source || 'auto', captured: true },
        { key: 'status', label: 'status', value: v.status || 'new', captured: v.status === 'complete' },
        { key: 'sync_level', label: 'sync_level', value: v.sync_level || 'none', captured: true },
        { key: 'created_at', label: 'created_at', value: v.created_at ? formatDateTime(v.created_at) : '—', captured: Boolean(v.created_at) },
        { key: 'updated_at', label: 'updated_at', value: v.updated_at ? formatDateTime(v.updated_at) : '—', captured: Boolean(v.updated_at) },
    ];
});

const rawJsonText = computed(() => (vacancy.value ? JSON.stringify(vacancy.value, null, 2) : ''));

async function copyRawJson() {
    if (!rawJsonText.value) return;
    try {
        await navigator.clipboard.writeText(rawJsonText.value);
        store.notify('Raw vacancy JSON copied to clipboard.', 'success');
    } catch (err) {
        store.notify(`Could not copy JSON: ${err.message}`, 'error');
    }
}

async function confirmDelete() {
    if (!vacancy.value) return;
    const label = vacancy.value.full_position_name || 'this vacancy';
    if (!confirm(`Delete "${label}"?`)) return;
    try {
        await store.removeVacancy(vacancy.value.id);
        store.notify('Vacancy deleted.', 'info');
        await router.push('/vacancies');
    } catch (err) {
        logger.error('VacancyDetailPage.confirmDelete', err);
        store.notify(err.message, 'error', 6000);
    }
}
</script>
