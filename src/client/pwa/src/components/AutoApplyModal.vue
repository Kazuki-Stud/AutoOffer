<template>
    <div
        v-if="open"
        class="ao-overlay-modal"
        open
        role="dialog"
        aria-modal="true"
        aria-labelledby="autoapply-modal-title"
        @mousedown.self="$emit('close')"
    >
        <div ref="modalCard" class="ao-modal-card ai-modal-card" tabindex="-1">
            <div class="ao-modal-header">
                <div>
                    <h2 id="autoapply-modal-title" class="ao-modal-title">
                        AutoApply Batch ({{ effectiveVacancyIds.length }} Selected)
                    </h2>
                    <span class="status-msg">Runs sequentially in a single dedicated extension tab</span>
                </div>
                <button class="ao-modal-close" type="button" aria-label="Close" @click="$emit('close')">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                        <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                </button>
            </div>

            <form class="ai-modal-body" @submit.prevent="onSubmit">
                <div v-if="!store.isExtensionConnected" class="ao-error-banner" style="margin-bottom: 0;">
                    <span>Extension is disconnected. Pair or reload the AutoOffer Chrome extension to navigate external job sites and autofill forms.</span>
                </div>

                <div class="profile-grid">
                    <div class="form-field full-width">
                        <label for="aa-title">Batch Title</label>
                        <input id="aa-title" v-model="form.title" type="text" maxlength="255" required />
                    </div>
                    <div class="form-field">
                        <label for="aa-profile">Candidate Profile</label>
                        <select id="aa-profile" v-model="form.profile_id" class="form-select" @change="onProfileChange">
                            <option v-for="p in store.profiles" :key="p.profile_id" :value="p.profile_id">
                                {{ p.profile_name || `${p.first_name} ${p.last_name}`.trim() || 'Default Profile' }}
                            </option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="aa-resume">Default Resume Variant</label>
                        <select id="aa-resume" v-model="form.resume_id" class="form-select">
                            <option value="">None / Text Only</option>
                            <option v-for="r in profileResumes" :key="r.id" :value="r.id">
                                {{ r.title }}{{ r.file_name ? ` (${r.file_name})` : '' }}
                            </option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="aa-scope">Field Fill Scope</label>
                        <select id="aa-scope" v-model="form.field_fill_scope" class="form-select">
                            <option value="all_possible">All Possible Fields</option>
                            <option value="required_only">Required Fields Only</option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="aa-cover">Cover Letter Mode</label>
                        <select id="aa-cover" v-model="form.cover_letter_mode" class="form-select">
                            <option value="local_template">Local Template</option>
                            <option value="generate_ai">Generate with AI</option>
                            <option value="none">None</option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="aa-submit-mode">Submission Mode</label>
                        <select id="aa-submit-mode" v-model="form.submission_mode" class="form-select">
                            <option value="step_through">Step-Through (Review &amp; Confirm Each)</option>
                            <option value="auto_when_clean">Auto-Submit When Clean</option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="aa-speed">Speed &amp; Greediness</label>
                        <select id="aa-speed" v-model="form.speed_preset" class="form-select" @change="applyPreset">
                            <option value="greedy">Greedy / Instant (0ms)</option>
                            <option value="balanced">Balanced</option>
                            <option value="careful">Careful</option>
                            <option value="custom">Custom Timings</option>
                        </select>
                    </div>
                </div>

                <div v-if="form.speed_preset === 'custom'" class="profile-grid">
                    <div class="form-field">
                        <label for="aa-d-field">Field Delay (ms)</label>
                        <input id="aa-d-field" v-model.number="form.fieldDelayMs" type="number" min="0" max="5000" />
                    </div>
                    <div class="form-field">
                        <label for="aa-d-presub">Pre-Submit Settle (ms)</label>
                        <input id="aa-d-presub" v-model.number="form.preSubmitDelayMs" type="number" min="0" max="5000" />
                    </div>
                    <div class="form-field">
                        <label for="aa-d-next">Next Vacancy Delay (ms)</label>
                        <input id="aa-d-next" v-model.number="form.nextVacancyDelayMs" type="number" min="0" max="15000" />
                    </div>
                    <div class="form-field">
                        <label for="aa-d-timeout">Event Wait Timeout (ms)</label>
                        <input id="aa-d-timeout" v-model.number="form.pageTimeoutMs" type="number" min="2000" max="60000" />
                    </div>
                </div>

                <div class="profile-grid">
                    <div class="form-field">
                        <label class="inline-check">
                            <input v-model="form.run_matcher" type="checkbox" />
                            <span>Evaluate match score if missing</span>
                        </label>
                    </div>
                    <div class="form-field">
                        <label class="inline-check">
                            <input v-model="form.skip_already_applied" type="checkbox" />
                            <span>Skip vacancies already Applied / Interview</span>
                        </label>
                    </div>
                    <div v-if="form.submission_mode === 'auto_when_clean' && form.field_fill_scope === 'all_possible'" class="form-field full-width">
                        <label class="inline-check">
                            <input v-model="form.require_zero_unknown_fields" type="checkbox" />
                            <span>Mark needs_attention if unknown fields remain (recommended)</span>
                        </label>
                    </div>
                </div>

                <div class="profile-grid">
                    <div class="form-field">
                        <label for="aa-exec-mode">Execution Schedule</label>
                        <select id="aa-exec-mode" v-model="form.execution_mode" class="form-select">
                            <option value="immediate">Execute Immediately</option>
                            <option value="scheduled">Schedule for Later</option>
                        </select>
                    </div>
                    <div v-if="form.execution_mode === 'scheduled'" class="form-field">
                        <label for="aa-sched-at">Scheduled Date &amp; Time</label>
                        <input id="aa-sched-at" v-model="form.scheduled_at" type="datetime-local" required />
                    </div>
                </div>

                <div v-if="conflicts.length" class="upload-panel">
                    <div class="ai-match-header">
                        <strong>Existing Drafts / Saved Work Detected ({{ conflicts.length }})</strong>
                        <select v-model="form.draft_resolution" class="form-select ao-select-compact" aria-label="Apply resolution to all conflicts" @change="applyGlobalResolution">
                            <option value="use_previous">Use Previous (+ Fill Missing)</option>
                            <option value="use_new">Use New (Overwrite)</option>
                            <option value="skip">Skip &amp; Review Later</option>
                        </select>
                    </div>
                    <div class="aa-conflicts-list">
                        <div v-for="c in conflicts" :key="c.vacancyId" class="aa-conflict-row">
                            <div class="aa-conflict-info">
                                <strong>{{ c.title }}</strong>
                                <div class="job-row-meta">
                                    Has: {{ c.hasParts.join(', ') }} · Missing: {{ c.missingParts.length ? c.missingParts.join(', ') : 'None' }}
                                </div>
                            </div>
                            <select v-model="perVacancyResolution[c.vacancyId]" class="form-select ao-select-compact" :aria-label="`Resolution for ${c.title}`">
                                <option value="use_previous">Use Previous (+ Fill Missing)</option>
                                <option value="use_new">Use New (Overwrite)</option>
                                <option value="skip">Skip &amp; Review Later</option>
                            </select>
                        </div>
                    </div>
                </div>

                <div v-if="needsRemoteAiConsent" class="consent-box">
                    Remote AI provider is active and GDPR consent has not been granted yet. You will be asked to confirm consent before this job is created/scheduled.
                </div>

                <div v-if="errorMsg" class="vacancy-form-error" role="alert">{{ errorMsg }}</div>

                <div class="ao-modal-footer-actions">
                    <button type="button" class="secondary-btn" @click="$emit('close')">Cancel</button>
                    <button type="submit" class="primary-btn" :disabled="submitting || !store.isExtensionConnected || !effectiveVacancyIds.length">
                        {{ submitting ? 'Creating...' : (form.execution_mode === 'scheduled' ? 'Schedule AutoApply' : 'Start AutoApply') }}
                    </button>
                </div>
            </form>
        </div>
    </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { db } from '../../../extension/database/database.js';
import { isRemoteAiEndpoint } from '../../../extension/aiClient.js';
import { SPEED_PRESET_TIMINGS } from '../../../extension/database/repository.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';

const props = defineProps({
    open: { type: Boolean, default: false },
    vacancyIds: { type: Array, default: () => [] },
});
const emit = defineEmits(['close', 'created']);

const store = useAppStore();
const modalCard = ref(null);
const profileResumes = ref([]);
const conflicts = ref([]);
const perVacancyResolution = reactive({});
const submitting = ref(false);
const errorMsg = ref('');

const form = reactive({
    title: '',
    profile_id: '',
    resume_id: '',
    field_fill_scope: 'all_possible',
    cover_letter_mode: 'local_template',
    submission_mode: 'step_through',
    speed_preset: 'balanced',
    fieldDelayMs: 40,
    preSubmitDelayMs: 150,
    nextVacancyDelayMs: 400,
    pageTimeoutMs: 12000,
    run_matcher: false,
    skip_already_applied: true,
    require_zero_unknown_fields: true,
    execution_mode: 'immediate',
    scheduled_at: '',
    draft_resolution: 'use_previous',
});

const effectiveVacancyIds = computed(() =>
    (props.vacancyIds || []).filter((id) => perVacancyResolution[id] !== 'skip')
);

const activeAiConfig = computed(() => store.aiConfigs.find((c) => c.is_active) || store.aiConfigs[0] || null);
const usesAi = computed(() => form.cover_letter_mode === 'generate_ai' || form.run_matcher);
const needsRemoteAiConsent = computed(() => {
    if (!usesAi.value || !activeAiConfig.value) return false;
    return isRemoteAiEndpoint(activeAiConfig.value.provider_name, activeAiConfig.value.api_endpoint) && !store.aiConsent.consented;
});

function applyPreset() {
    const p = SPEED_PRESET_TIMINGS[form.speed_preset];
    if (!p) return;
    form.fieldDelayMs = p.fieldDelayMs;
    form.preSubmitDelayMs = p.preSubmitDelayMs;
    form.nextVacancyDelayMs = p.nextVacancyDelayMs;
    form.pageTimeoutMs = p.pageTimeoutMs;
}

function applyGlobalResolution() {
    for (const c of conflicts.value) {
        perVacancyResolution[c.vacancyId] = form.draft_resolution;
    }
}

async function onProfileChange() {
    if (!form.profile_id) {
        profileResumes.value = [];
        form.resume_id = '';
        return;
    }
    const rows = await db.resumes.where('profile_id').equals(form.profile_id).toArray();
    rows.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
    profileResumes.value = rows;
    form.resume_id = rows[0]?.id || '';
    await scanConflicts();
}

async function scanConflicts() {
    const out = [];
    const coverLetters = await db.cover_letters.toArray();
    const vacMap = new Map(store.vacancies.map((v) => [v.id, v]));

    for (const vid of props.vacancyIds || []) {
        const vac = vacMap.get(vid);
        if (!vac) continue;
        const app = store.allApplications.find((a) => a.profile_id === form.profile_id && a.vacancy_id === vid);
        const cl = coverLetters.find((c) => c.profile_id === form.profile_id && c.vacancy_id === vid);
        const match = store.matchByVacancy.get(vid);

        const hasParts = [];
        const missingParts = [];
        if (app) hasParts.push(`Application (${app.status})`);
        if (app?.resume_id) {
            const res = store.resumesMap.get(app.resume_id);
            hasParts.push(`Resume: ${res?.title || 'Saved'}`);
        } else {
            missingParts.push('Resume');
        }
        if (cl?.plain_text?.trim()) {
            hasParts.push('Cover Letter');
        } else if (form.cover_letter_mode !== 'none') {
            missingParts.push('Cover Letter');
        }
        if (match?.score != null) {
            hasParts.push(`Match (${match.score}%)`);
        } else if (form.run_matcher) {
            missingParts.push('Match Score');
        }

        if (app || cl?.plain_text?.trim()) {
            out.push({
                vacancyId: vid,
                title: vac.full_position_name || 'Untitled Vacancy',
                hasParts,
                missingParts,
            });
            if (!perVacancyResolution[vid]) perVacancyResolution[vid] = form.draft_resolution;
        }
    }
    conflicts.value = out;
}

watch(
    () => [props.open, props.vacancyIds],
    async ([isOpen]) => {
        if (!isOpen) return;
        errorMsg.value = '';
        Object.keys(perVacancyResolution).forEach((k) => delete perVacancyResolution[k]);

        form.title = `AutoApply (${(props.vacancyIds || []).length} vacancies)`;
        form.profile_id = store.activeProfile?.profile_id || store.profiles[0]?.profile_id || '';
        form.speed_preset = store.settings.autoapply_speed_preset || 'balanced';
        form.fieldDelayMs = Number(store.settings.autoapply_field_delay_ms ?? 40);
        form.preSubmitDelayMs = Number(store.settings.autoapply_pre_submit_delay_ms ?? 150);
        form.nextVacancyDelayMs = Number(store.settings.autoapply_next_vacancy_delay_ms ?? 400);
        form.pageTimeoutMs = Number(store.settings.autoapply_page_timeout_ms ?? 12000);
        form.require_zero_unknown_fields = store.settings.autoapply_require_zero_unknown_fields !== false;

        const defaultSched = new Date(Date.now() + 30 * 60000);
        const tzOffset = defaultSched.getTimezoneOffset() * 60000;
        form.scheduled_at = new Date(defaultSched.getTime() - tzOffset).toISOString().slice(0, 16);

        await onProfileChange();
        await nextTick();
        modalCard.value?.focus();
    },
    { immediate: true }
);

async function onSubmit() {
    errorMsg.value = '';
    if (!effectiveVacancyIds.value.length) {
        errorMsg.value = 'No vacancies remaining after skipping conflicts.';
        return;
    }
    if (form.execution_mode === 'scheduled') {
        const ts = Date.parse(form.scheduled_at);
        if (Number.isNaN(ts) || ts <= Date.now() + 5000) {
            errorMsg.value = 'Please choose a future date and time for scheduled execution.';
            return;
        }
    }

    if (needsRemoteAiConsent.value) {
        const label = activeAiConfig.value?.api_endpoint || activeAiConfig.value?.provider_name || 'AI Provider';
        const accepted = await store.requestAiConsent(label);
        if (!accepted) {
            errorMsg.value = 'GDPR AI consent is required at creation/scheduling time when AI generation or matching is enabled.';
            return;
        }
    }

    submitting.value = true;
    try {
        const job = await store.createAutoApplyJob(
            {
                title: form.title.trim() || `AutoApply (${effectiveVacancyIds.value.length})`,
                profile_id: form.profile_id,
                resume_id: form.resume_id || null,
                vacancy_ids: effectiveVacancyIds.value,
                execution_mode: form.execution_mode,
                scheduled_at: form.execution_mode === 'scheduled' ? new Date(form.scheduled_at).toISOString() : null,
                field_fill_scope: form.field_fill_scope,
                cover_letter_mode: form.cover_letter_mode,
                submission_mode: form.submission_mode,
                run_matcher: form.run_matcher,
                skip_already_applied: form.skip_already_applied,
                require_zero_unknown_fields: form.require_zero_unknown_fields,
                draft_resolution: form.draft_resolution,
                per_vacancy_resolution: { ...perVacancyResolution },
                timings: {
                    preset: form.speed_preset,
                    custom: form.speed_preset === 'custom',
                    fieldDelayMs: Number(form.fieldDelayMs) || 0,
                    preSubmitDelayMs: Number(form.preSubmitDelayMs) || 0,
                    nextVacancyDelayMs: Number(form.nextVacancyDelayMs) || 0,
                    pageTimeoutMs: Number(form.pageTimeoutMs) || 12000,
                },
            },
            { startImmediately: form.execution_mode === 'immediate' }
        );
        store.notify(
            form.execution_mode === 'scheduled'
                ? `Scheduled "${job.title}".`
                : `Started AutoApply batch "${job.title}".`,
            'success'
        );
        emit('created', job);
        emit('close');
    } catch (err) {
        logger.error('AutoApplyModal.onSubmit', err);
        errorMsg.value = err.message || 'Could not create AutoApply job.';
    } finally {
        submitting.value = false;
    }
}

function onKey(e) {
    if (e.key === 'Escape' && props.open) emit('close');
}
onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => window.removeEventListener('keydown', onKey));
</script>
