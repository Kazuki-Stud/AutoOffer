<template>
    <div
        v-if="open"
        class="ao-overlay-modal"
        open
        role="dialog"
        aria-modal="true"
        aria-labelledby="vacancy-form-title"
        @mousedown.self="$emit('close')"
    >
        <div ref="modalCard" class="ao-modal-card" tabindex="-1">
            <div class="ao-modal-header">
                <h2 id="vacancy-form-title" class="ao-modal-title">
                    {{ isEditing ? 'Edit Vacancy' : 'Add Vacancy Manually' }}
                </h2>
                <button class="ao-modal-close" type="button" aria-label="Close" @click="$emit('close')">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                        <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                </button>
            </div>
            <form class="ai-modal-body" @submit.prevent="onSubmit">
                <div class="profile-grid">
                    <div class="form-field full-width">
                        <label for="vac-form-title">Position / Role Title *</label>
                        <input
                            id="vac-form-title"
                            v-model="form.full_position_name"
                            type="text"
                            maxlength="255"
                            placeholder="e.g. Senior Frontend Engineer"
                            required
                        />
                    </div>
                    <div class="form-field full-width">
                        <label for="vac-form-url">Posting URL *</label>
                        <input
                            id="vac-form-url"
                            v-model="form.url"
                            type="url"
                            maxlength="2048"
                            placeholder="https://example.com/jobs/123"
                            required
                        />
                    </div>
                    <div class="form-field">
                        <label for="vac-form-company">Company</label>
                        <input
                            id="vac-form-company"
                            v-model="form.company_name"
                            type="text"
                            maxlength="255"
                            placeholder="e.g. Acme Corp"
                        />
                    </div>
                    <div class="form-field">
                        <label for="vac-form-platform">Source Platform</label>
                        <select id="vac-form-platform" v-model="form.platform_id" class="form-select">
                            <option value="">Auto-detect from URL</option>
                            <option v-for="p in store.platforms" :key="p.id" :value="p.id">
                                {{ p.name || p.code }}
                            </option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="vac-form-address">Location / Address</label>
                        <input
                            id="vac-form-address"
                            v-model="form.address"
                            type="text"
                            placeholder="e.g. Remote or Vilnius, Lithuania"
                        />
                    </div>
                    <div class="form-field">
                        <label for="vac-form-posted">Posted Date</label>
                        <input id="vac-form-posted" v-model="form.posted_date" type="date" />
                    </div>
                    <div class="form-field">
                        <label for="vac-form-format">Work Format</label>
                        <select id="vac-form-format" v-model="form.work_format_id" class="form-select">
                            <option value="">Not specified</option>
                            <option v-for="w in workFormatsList" :key="w.id" :value="w.id">
                                {{ w.name === 'Offline' ? 'On-site' : w.name }}
                            </option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="vac-form-level">Experience Level</label>
                        <select id="vac-form-level" v-model="form.level_id" class="form-select">
                            <option value="">Not specified</option>
                            <option v-for="l in levelsList" :key="l.id" :value="l.id">
                                {{ l.name }}
                            </option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="vac-form-employment">Employment Type</label>
                        <select id="vac-form-employment" v-model="form.employment_type_id" class="form-select">
                            <option value="">Not specified</option>
                            <option v-for="e in employmentTypesList" :key="e.id" :value="e.id">
                                {{ e.name }}
                            </option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="vac-form-skills">Skills (comma-separated)</label>
                        <input
                            id="vac-form-skills"
                            v-model="form.skills"
                            type="text"
                            placeholder="TypeScript, Vue, PostgreSQL, Docker"
                        />
                    </div>
                    <div class="form-field">
                        <label for="vac-form-sal-from">Salary From</label>
                        <input
                            id="vac-form-sal-from"
                            v-model="form.salary_from"
                            type="number"
                            min="0"
                            step="any"
                            placeholder="e.g. 3000"
                        />
                    </div>
                    <div class="form-field">
                        <label for="vac-form-sal-to">Salary To &amp; Currency</label>
                        <div class="vacancy-salary-row">
                            <input
                                id="vac-form-sal-to"
                                v-model="form.salary_to"
                                type="number"
                                min="0"
                                step="any"
                                placeholder="e.g. 5000"
                                aria-label="Salary To"
                            />
                            <select
                                id="vac-form-currency"
                                v-model="form.currency_id"
                                class="form-select"
                                aria-label="Salary Currency"
                            >
                                <option value="">Currency</option>
                                <option v-for="c in currencies" :key="c.id" :value="c.id">
                                    {{ c.code }}
                                </option>
                            </select>
                        </div>
                    </div>
                    <div class="form-field full-width">
                        <label for="vac-form-desc">Job Description</label>
                        <textarea
                            id="vac-form-desc"
                            v-model="form.description"
                            rows="5"
                            placeholder="Paste or type role responsibilities and requirements..."
                        ></textarea>
                    </div>
                </div>
                <div v-if="errorMsg" class="vacancy-form-error" role="alert">{{ errorMsg }}</div>
                <div class="ao-modal-footer-actions">
                    <button type="button" class="secondary-btn" @click="$emit('close')">Cancel</button>
                    <button type="submit" class="primary-btn" :disabled="saving">
                        {{ saving ? 'Saving...' : (isEditing ? 'Save Changes' : 'Add Vacancy') }}
                    </button>
                </div>
            </form>
        </div>
    </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { db } from '../../../extension/database/database.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';
import { isSafeHttpUrl } from '../utils/helpers.js';

const props = defineProps({
    open: { type: Boolean, default: false },
    vacancy: { type: Object, default: null },
});
const emit = defineEmits(['close', 'saved']);

const store = useAppStore();
const modalCard = ref(null);
const currencies = ref([]);
const workFormatsList = ref([]);
const levelsList = ref([]);
const employmentTypesList = ref([]);
const saving = ref(false);
const errorMsg = ref('');

const form = reactive({
    full_position_name: '',
    url: '',
    company_name: '',
    platform_id: '',
    address: '',
    posted_date: '',
    work_format_id: '',
    level_id: '',
    employment_type_id: '',
    skills: '',
    salary_from: '',
    salary_to: '',
    currency_id: '',
    description: '',
});

const isEditing = computed(() => Boolean(props.vacancy?.id));

function populateForm(vac) {
    errorMsg.value = '';
    if (!vac) {
        form.full_position_name = '';
        form.url = '';
        form.company_name = '';
        form.platform_id = '';
        form.address = '';
        form.posted_date = '';
        form.work_format_id = '';
        form.level_id = '';
        form.employment_type_id = '';
        form.skills = '';
        form.salary_from = '';
        form.salary_to = '';
        form.currency_id = '';
        form.description = '';
        return;
    }
    const skillNames = Array.isArray(vac.skill_ids)
        ? vac.skill_ids.map((id) => store.skillsMap.get(id)).filter(Boolean)
        : [];
    form.full_position_name = vac.full_position_name || '';
    form.url = vac.url || '';
    form.company_name = store.resolveCompanyLabel(vac) || '';
    form.platform_id = vac.platform_id || '';
    form.address = vac.address || '';
    form.posted_date = vac.posted_at ? String(vac.posted_at).slice(0, 10) : '';
    form.work_format_id = vac.work_format_id || '';
    form.level_id = vac.level_id || '';
    form.employment_type_id = vac.employment_type_id || '';
    form.skills = skillNames.join(', ');
    form.salary_from = vac.salary_from != null ? String(vac.salary_from) : '';
    form.salary_to = vac.salary_to != null ? String(vac.salary_to) : '';
    form.currency_id = vac.currency_id || '';
    form.description = vac.description || '';
}

watch(
    () => [props.open, props.vacancy],
    async ([isOpen, vac]) => {
        if (!isOpen) return;
        populateForm(vac || null);
        if (!currencies.value.length) {
            const [curs, wfs, lvls, emps] = await Promise.all([
                db.currencies_dict.toArray().catch(() => []),
                db.work_formats_dict.toArray().catch(() => []),
                db.levels_dict.toArray().catch(() => []),
                db.employment_types_dict.toArray().catch(() => []),
            ]);
            currencies.value = curs;
            workFormatsList.value = wfs;
            levelsList.value = lvls;
            employmentTypesList.value = emps;
        }
        await nextTick();
        modalCard.value?.focus();
    },
    { immediate: true }
);

function parseOptionalNumber(raw) {
    if (raw === '' || raw === null || raw === undefined) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : NaN;
}

async function onSubmit() {
    errorMsg.value = '';
    const title = form.full_position_name.trim();
    const url = form.url.trim();
    if (!title) {
        errorMsg.value = 'Position / Role Title is required.';
        return;
    }
    if (!isSafeHttpUrl(url)) {
        errorMsg.value = 'Please enter a valid posting URL starting with http:// or https://.';
        return;
    }

    const salFrom = parseOptionalNumber(form.salary_from);
    const salTo = parseOptionalNumber(form.salary_to);
    if (Number.isNaN(salFrom) || Number.isNaN(salTo) || (salFrom != null && salFrom < 0) || (salTo != null && salTo < 0)) {
        errorMsg.value = 'Salary values must be non-negative numbers.';
        return;
    }
    if (salFrom != null && salTo != null && salFrom > salTo) {
        errorMsg.value = 'Salary From must be less than or equal to Salary To.';
        return;
    }
    if ((salFrom != null || salTo != null) && !form.currency_id) {
        errorMsg.value = 'Please select a currency when specifying salary.';
        return;
    }

    const postedAt = form.posted_date
        ? new Date(`${form.posted_date}T12:00:00.000Z`).toISOString()
        : null;

    saving.value = true;
    try {
        const saveResult = await store.saveManualVacancy({
            id: props.vacancy?.id || null,
            full_position_name: title,
            url,
            company_name: form.company_name.trim(),
            platform_id: form.platform_id || null,
            address: form.address.trim() || null,
            posted_at: postedAt,
            skills: form.skills,
            salary_from: salFrom,
            salary_to: salTo,
            currency_id: form.currency_id || null,
            description: form.description,
            source: props.vacancy?.source || 'manual',
            position_id: props.vacancy?.position_id || null,
            level_id: form.level_id || null,
            work_format_id: form.work_format_id || null,
            employment_type_id: form.employment_type_id || null,
        });
        if (saveResult?.unblacklisted) {
            store.notify(
                'Vacancy saved. Note: this exact URL was previously blacklisted and has been removed from the blacklist.',
                'info',
                6000
            );
        } else {
            store.notify(isEditing.value ? 'Vacancy updated.' : 'Vacancy added.', 'success');
        }
        emit('saved');
        emit('close');
    } catch (err) {
        logger.error('VacancyFormModal.onSubmit', err);
        errorMsg.value = err.message || 'Could not save vacancy.';
    } finally {
        saving.value = false;
    }
}

function onKey(e) {
    if (e.key === 'Escape' && props.open) emit('close');
}
onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => window.removeEventListener('keydown', onKey));
</script>
