<template>
    <div class="pwa-view">
        <div class="pwa-card">
            <div class="vacancy-detail-header">
                <router-link to="/vacancies" class="secondary-btn ao-nav-link">
                    ← Back to Vacancies
                </router-link>
                <div v-if="vacancy" class="vacancy-detail-actions">
                    <button type="button" class="secondary-btn" @click="editModalOpen = true">
                        Edit
                    </button>
                    <button type="button" class="clear-button" @click="confirmDelete">
                        Delete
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
import VacancyFormModal from '../components/VacancyFormModal.vue';
import { APPLICATION_STATUSES } from '../models/constants.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';
import { formatDate, isSafeHttpUrl } from '../utils/helpers.js';

const route = useRoute();
const router = useRouter();
const store = useAppStore();

const fallbackVacancy = ref(null);
const editModalOpen = ref(false);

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
        return;
    }
    if (!store.vacancies.some((v) => v.id === vacancyId.value)) {
        fallbackVacancy.value = (await db.local_vacancies.get(vacancyId.value).catch(() => null)) || null;
    } else {
        fallbackVacancy.value = null;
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
