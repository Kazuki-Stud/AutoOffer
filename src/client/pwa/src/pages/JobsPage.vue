<template>
    <div class="pwa-view">
        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>{{ editingJobId ? `Edit Job: ${form.title}` : 'Create Automation Job' }}</h2>
            </div>
            <div class="profile-grid">
                <div class="form-field">
                    <label for="job-title">Job Title</label>
                    <input id="job-title" v-model="form.title" type="text" placeholder="e.g. Frontend React Search" />
                </div>
                <div class="form-field">
                    <label for="job-profile">Profile to Use</label>
                    <select id="job-profile" v-model="form.profile_id" class="form-select">
                        <option v-for="p in store.profiles" :key="p.profile_id" :value="p.profile_id">{{ p.profile_name }}</option>
                    </select>
                </div>
                <div class="form-field full-width">
                    <label>Target Platforms</label>
                    <div class="chips-grid">
                        <button
                        v-for="p in store.platforms"
                        :key="p.id"
                        type="button"
                        class="platform-chip"
                        :class="{ selected: selectedUrls.has(platformUrl(p)) }"
                        @click="togglePlatform(platformUrl(p))"
                        >
                        {{ p.name || p.code }}{{ p.permission_status === 'granted' ? '' : ' · Manual' }}
                    </button>
                </div>
            </div>
            <div class="form-field full-width">
                <label for="job-roles">Target Roles</label>
                <input id="job-roles" v-model="form.roles" type="text" placeholder="Frontend Developer, React, TypeScript" />
            </div>
            <div class="form-field">
                <label for="job-locations">Locations</label>
                <input id="job-locations" v-model="form.locations" type="text" placeholder="Remote, Vilnius, Berlin" />
            </div>
            <div class="form-field">
                <label for="job-keywords">Keywords</label>
                <input id="job-keywords" v-model="form.keywords" type="text" placeholder="TypeScript, REST, Docker" />
            </div>
            <div class="form-field">
                <label for="job-fields">Fields Extraction</label>
                <select id="job-fields" v-model="form.fields_mode" class="form-select">
                    <option value="all">All Fields — Title, URL &amp; Details</option>
                    <option value="minimum">Minimum Fields — Title &amp; URL</option>
                </select>
            </div>
                <div class="form-field">
                    <label for="job-limit">Page Limit</label>
                    <input id="job-limit" v-model.number="form.limit" type="number" min="1" max="50" />
                </div>
                <div class="form-field full-width">
                    <label class="inline-check">
                        <input v-model="form.collect_and_apply" type="checkbox" />
                        <span>Collect &amp; AutoApply in one run (automatically apply to collected non-blacklisted vacancies)</span>
                    </label>
                </div>
            </div>
            <div class="profile-actions-bar">
                <button type="button" class="primary-btn" :disabled="saving" aria-label="Save Job" @click="onSave">
                    {{ saving ? 'Saving...' : 'Save' }}
                </button>
                <button v-if="editingJobId" type="button" class="secondary-btn" aria-label="Cancel Edit" @click="resetForm">Cancel</button>
                <span class="status-msg">{{ statusMsg }}</span>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Saved Automation Jobs</h2>
            </div>
            <div class="jobs-list">
                <div v-if="store.loading && !store.jobs.length" class="ao-skeleton"></div>
                <div v-else-if="!store.jobs.length" class="status-msg">
                    No saved automation jobs yet. Create one above and run it from the Extension popup.
                </div>
                <div v-for="j in store.jobs" :key="j.id" class="job-row-card">
                    <div>
                        <strong>{{ j.title || 'Untitled Job' }}</strong>
                        <div class="job-row-meta">
                            Sites: {{ (j.websites || '').split('\n').filter(Boolean).length }} · Roles: {{ j.roles || 'From profile' }} · Pages: {{ j.limit || 2 }}{{ j.collect_and_apply ? ' · Collect & AutoApply' : '' }}
                        </div>
                    </div>
                    <div class="job-row-actions">
                        <button type="button" class="secondary-btn" @click="editJob(j)">Edit</button>
                        <button
                            type="button"
                            class="vacancy-icon-btn vacancy-icon-btn--danger"
                            aria-label="Delete job"
                            title="Delete job"
                            @click="deleteJob(j)"
                        >
                            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                <line x1="10" y1="11" x2="10" y2="17" />
                                <line x1="14" y1="11" x2="14" y2="17" />
                            </svg>
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>AutoApply Queue &amp; Scheduled Batches</h2>
                <div class="header-actions">
                    <button
                        type="button"
                        class="vacancy-icon-btn"
                        aria-label="Refresh Queue"
                        title="Refresh Queue"
                        @click="store.loadAutoApplyJobs()"
                    >
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <polyline points="23 4 23 10 17 10" />
                            <polyline points="1 20 1 14 7 14" />
                            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                        </svg>
                    </button>
                </div>
            </div>
            <div v-if="!store.autoapplyJobs.length" class="status-msg">
                No AutoApply batches yet. Select multiple vacancies on the Vacancies page and click AutoApply.
            </div>
            <div v-else class="jobs-list">
                <div v-for="batch in store.autoapplyJobs" :key="batch.id" class="aa-batch-card">
                    <div class="job-row-card" style="border: none; padding: 0; background: transparent;">
                        <div>
                            <strong>{{ batch.title }}</strong>
                            <span class="ao-pill" :data-status="batch.status === 'completed' ? 'complete' : 'basic'" style="margin-left: 8px;">
                                {{ batch.status }}
                            </span>
                            <div class="job-row-meta">
                                {{ batchSummary(batch) }}
                                <span v-if="batch.execution_mode === 'scheduled' && batch.scheduled_at">
                                    · Scheduled: {{ formatDateTime(batch.scheduled_at) }}
                                </span>
                            </div>
                        </div>
                        <div class="job-row-actions">
                            <button
                                v-if="batch.status === 'scheduled' || batch.status === 'paused'"
                                type="button"
                                class="primary-btn btn-xs"
                                @click="store.startAutoApplyJob(batch.id)"
                            >
                                {{ batch.status === 'paused' ? 'Resume' : 'Run Now' }}
                            </button>
                            <button
                                v-if="batch.status === 'running'"
                                type="button"
                                class="secondary-btn btn-xs"
                                @click="store.pauseAutoApplyJob(batch.id)"
                            >
                                Pause
                            </button>
                            <button
                                v-if="['running', 'paused', 'scheduled'].includes(batch.status)"
                                type="button"
                                class="secondary-btn btn-xs"
                                @click="store.cancelAutoApplyJob(batch.id)"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                class="secondary-btn btn-xs"
                                @click="toggleBatchExpand(batch.id)"
                            >
                                {{ expandedBatches.has(batch.id) ? 'Hide' : 'Details' }}
                            </button>
                            <button
                                type="button"
                                class="vacancy-icon-btn vacancy-icon-btn--danger"
                                aria-label="Delete batch"
                                title="Delete batch"
                                @click="deleteAutoApplyBatch(batch)"
                            >
                                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                    <line x1="10" y1="11" x2="10" y2="17" />
                                    <line x1="14" y1="11" x2="14" y2="17" />
                                </svg>
                            </button>
                        </div>
                    </div>

                    <div v-if="expandedBatches.has(batch.id)" class="aa-items-list">
                        <div v-for="it in batch.items || []" :key="it.vacancy_id" class="aa-item-row">
                            <div class="aa-item-head">
                                <div>
                                    <strong>{{ vacancyTitle(it.vacancy_id) }}</strong>
                                    <span class="ao-pill" :data-status="it.status === 'applied' ? 'complete' : 'basic'" style="margin-left: 6px;">
                                        {{ it.status }}
                                    </span>
                                    <span v-if="it.attention_reason" class="aa-attention-badge">
                                        {{ formatAttentionReason(it.attention_reason) }}
                                    </span>
                                </div>
                                <div class="job-row-actions">
                                    <button
                                        v-if="it.status === 'awaiting_review' && batch.dedicated_tab_id"
                                        type="button"
                                        class="primary-btn btn-xs"
                                        @click="focusAutoApplyTab(batch.id)"
                                    >
                                        Focus Tab
                                    </button>
                                    <a
                                        v-if="vacancyUrl(it.vacancy_id)"
                                        :href="vacancyUrl(it.vacancy_id)"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="secondary-btn btn-xs ao-nav-link"
                                    >
                                        Open Tab
                                    </a>
                                    <button
                                        v-if="['needs_attention', 'failed', 'skipped', 'awaiting_review'].includes(it.status)"
                                        type="button"
                                        class="secondary-btn btn-xs"
                                        @click="store.retryOrSkipAutoApplyItem(batch.id, it.vacancy_id, 'retry', { runImmediately: true })"
                                    >
                                        Retry
                                    </button>
                                    <button
                                        v-if="['pending', 'needs_attention', 'awaiting_review'].includes(it.status)"
                                        type="button"
                                        class="secondary-btn btn-xs"
                                        @click="store.retryOrSkipAutoApplyItem(batch.id, it.vacancy_id, 'skip')"
                                    >
                                        Skip
                                    </button>
                                </div>
                            </div>

                            <div class="job-row-meta">
                                Step: {{ formatStepLabel(it) }}
                                <span v-if="it.error"> · {{ it.error }}</span>
                            </div>

                            <div v-if="(it.actually_filled || []).length" class="skill-chips-row">
                                <span class="status-msg">Verified filled:</span>
                                <span v-for="f in it.actually_filled" :key="f" class="skill-chip matched">{{ f }}</span>
                            </div>

                            <div v-if="(it.missing_required || []).length" class="aa-unknown-fields-box">
                                <div class="ai-sub-label" style="margin-bottom: 0;">
                                    Missing Required Fields ({{ it.missing_required.length }}) — Resolve &amp; Click Retry
                                </div>
                                <div v-for="(mf, mIdx) in it.missing_required" :key="mIdx" class="aa-unknown-field-row">
                                    <div class="aa-unknown-field-info">
                                        <strong>{{ mf.descriptor || mf.labelText || mf.name || mf }}</strong>
                                        <span v-if="mf.suggestedSelector" class="job-row-meta">
                                            &lt;{{ mf.tag || 'input' }}{{ mf.type ? ` type="${mf.type}"` : '' }}&gt;
                                            · Selector: <code>{{ mf.suggestedSelector }}</code>
                                        </span>
                                    </div>
                                    <div class="aa-unknown-map-actions">
                                        <template v-if="mf.type === 'file'">
                                            <label class="secondary-btn btn-xs" style="cursor: pointer;">
                                                Attach PDF/DOCX to Resume
                                                <input
                                                    type="file"
                                                    accept=".pdf,.doc,.docx"
                                                    class="ao-hidden-input"
                                                    @change="attachMissingResumeFile(batch, $event)"
                                                />
                                            </label>
                                            <button
                                                v-if="mf.suggestedSelector"
                                                type="button"
                                                class="secondary-btn btn-xs"
                                                @click="saveSpecificFieldMapping(it.vacancy_id, 'form_resume_upload', mf.suggestedSelector)"
                                            >
                                                Map Resume Upload
                                            </button>
                                        </template>
                                        <template v-else-if="mf.type === 'checkbox'">
                                            <button
                                                type="button"
                                                class="primary-btn btn-xs"
                                                @click="saveMissingFieldAnswer(batch, mf, 'yes')"
                                            >
                                                Save: Checked (Yes)
                                            </button>
                                            <button
                                                type="button"
                                                class="secondary-btn btn-xs"
                                                @click="saveMissingFieldAnswer(batch, mf, 'no')"
                                            >
                                                Save: Unchecked
                                            </button>
                                        </template>
                                        <template v-else>
                                            <input
                                                v-model="missingAnswerDrafts[`${batch.id}:${it.vacancy_id}:${mIdx}`]"
                                                type="text"
                                                class="inline-notes-input"
                                                :aria-label="`Custom answer for ${mf.descriptor || 'required field'}`"
                                                placeholder="Reusable answer..."
                                            />
                                            <button
                                                type="button"
                                                class="primary-btn btn-xs"
                                                @click="saveMissingFieldAnswer(batch, mf, missingAnswerDrafts[`${batch.id}:${it.vacancy_id}:${mIdx}`], `${batch.id}:${it.vacancy_id}:${mIdx}`)"
                                            >
                                                Save Answer
                                            </button>
                                            <select
                                                v-if="mf.suggestedSelector"
                                                v-model="missingMapChoices[`${batch.id}:${it.vacancy_id}:${mIdx}`]"
                                                class="form-select ao-select-compact"
                                                aria-label="Map missing field selector"
                                            >
                                                <option value="">Map selector...</option>
                                                <option v-for="opt in FORM_SELECTOR_TARGETS" :key="opt.code" :value="opt.code">
                                                    {{ opt.label }}
                                                </option>
                                            </select>
                                            <button
                                                v-if="mf.suggestedSelector"
                                                type="button"
                                                class="secondary-btn btn-xs"
                                                :disabled="!missingMapChoices[`${batch.id}:${it.vacancy_id}:${mIdx}`]"
                                                @click="saveMissingSelectorMapping(batch.id, it.vacancy_id, mIdx, mf.suggestedSelector)"
                                            >
                                                Save Selector
                                            </button>
                                        </template>
                                    </div>
                                </div>
                            </div>

                            <div v-if="(it.unmapped_fields || []).length" class="aa-unknown-fields-box">
                                <div class="ai-match-header">
                                    <div class="ai-sub-label" style="margin-bottom: 0;">Logged Unknown Fields ({{ it.unmapped_fields.length }}) — Map Selector for Future Runs</div>
                                    <button
                                        type="button"
                                        class="primary-btn btn-xs"
                                        :disabled="repairingItemKey === `${batch.id}:${it.vacancy_id}`"
                                        @click="askAiToMapFields(batch.id, it)"
                                    >
                                        {{ repairingItemKey === `${batch.id}:${it.vacancy_id}` ? 'Analyzing...' : 'Ask AI to Map Fields' }}
                                    </button>
                                </div>
                                <div v-if="aiFieldProposals[`${batch.id}:${it.vacancy_id}`]?.length" class="selector-diff-card">
                                    <div class="ai-sub-label">AI Proposed Selector Mappings (Old vs. New)</div>
                                    <div v-for="(prop, pIdx) in aiFieldProposals[`${batch.id}:${it.vacancy_id}`]" :key="pIdx" class="aa-unknown-field-row">
                                        <div>
                                            <strong>{{ prop.target }}</strong>
                                            <div class="diff-line diff-line--removed">- (unmapped)</div>
                                            <div class="diff-line diff-line--added">+ {{ prop.selector }}</div>
                                        </div>
                                        <button
                                            type="button"
                                            class="primary-btn btn-xs"
                                            @click="saveAiProposedSelector(it.vacancy_id, prop)"
                                        >
                                            Save Selector
                                        </button>
                                    </div>
                                </div>
                                <div v-for="(uf, uIdx) in it.unmapped_fields" :key="uIdx" class="aa-unknown-field-row">
                                    <div class="aa-unknown-field-info">
                                        <strong>{{ uf.descriptor || uf.name || uf.id || uf.tag }}</strong>
                                        <span class="job-row-meta">
                                            &lt;{{ uf.tag }}{{ uf.type ? ` type="${uf.type}"` : '' }}&gt;
                                            {{ uf.required ? '· Required' : '· Optional' }}
                                            · Selector: <code>{{ uf.suggestedSelector }}</code>
                                        </span>
                                    </div>
                                    <div class="aa-unknown-map-actions">
                                        <select
                                            v-model="selectorMapChoices[`${batch.id}:${it.vacancy_id}:${uIdx}`]"
                                            class="form-select ao-select-compact"
                                            aria-label="Target form field mapping"
                                        >
                                            <option value="">Map to field...</option>
                                            <option v-for="opt in FORM_SELECTOR_TARGETS" :key="opt.code" :value="opt.code">
                                                {{ opt.label }}
                                            </option>
                                        </select>
                                        <button
                                            type="button"
                                            class="secondary-btn btn-xs"
                                            :disabled="!selectorMapChoices[`${batch.id}:${it.vacancy_id}:${uIdx}`]"
                                            @click="saveLoggedSelectorMapping(batch.id, it.vacancy_id, uIdx, uf.suggestedSelector)"
                                        >
                                            Save Selector
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Saved Custom Form Answers</h2>
            </div>
            <div v-if="!store.customAnswers.length" class="status-msg">
                No custom form answers saved yet. Probe any vacancy form to map recurring questions once and reuse them across applications.
            </div>
            <div v-else class="jobs-list">
                <div v-for="ans in store.customAnswers" :key="ans.id" class="job-row-card">
                    <div>
                        <strong>{{ ans.question_pattern }}</strong>
                        <div class="job-row-meta">
                            Answer: <strong>{{ ans.answer_value }}</strong> · Type: {{ ans.field_type }}
                        </div>
                    </div>
                    <button
                        type="button"
                        class="vacancy-icon-btn vacancy-icon-btn--danger"
                        aria-label="Delete rule"
                        title="Delete rule"
                        @click="store.removeCustomAnswer(ans.id)"
                    >
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            <line x1="10" y1="11" x2="10" y2="17" />
                            <line x1="14" y1="11" x2="14" y2="17" />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { onMounted, onUnmounted, reactive, ref, watchEffect } from 'vue';
import { newId, nowIso } from '../../../extension/database/repository.js';
import { repairSelectorsWithClientAi } from '../../../extension/aiClient.js';
import { callBackendAiTask } from '../services/backendAiClient.js';
import { callExtension } from '../services/bridge.js';
import { fileToBase64, formatDateTime, isSafeHttpUrl, toStringArray } from '../utils/helpers.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';

const store = useAppStore();
const editingJobId = ref(null);
const selectedUrls = ref(new Set());
const statusMsg = ref('');
const saving = ref(false);
const expandedBatches = ref(new Set());
const selectorMapChoices = reactive({});
const missingAnswerDrafts = reactive({});
const missingMapChoices = reactive({});
const aiFieldProposals = reactive({});
const repairingItemKey = ref('');

const FORM_SELECTOR_TARGETS = [
    { code: 'form_full_name', label: 'Full Name' },
    { code: 'form_first_name', label: 'First Name' },
    { code: 'form_last_name', label: 'Last Name' },
    { code: 'form_email', label: 'Email' },
    { code: 'form_phone', label: 'Phone' },
    { code: 'form_location', label: 'Location' },
    { code: 'form_website', label: 'Website' },
    { code: 'form_github', label: 'GitHub' },
    { code: 'form_linkedin', label: 'LinkedIn' },
    { code: 'form_telegram', label: 'Telegram' },
    { code: 'form_resume_upload', label: 'Resume Upload' },
    { code: 'form_cover_letter', label: 'Cover Letter' },
    { code: 'form_submit', label: 'Submit Button' },
];

const form = reactive({
    title: '',
    profile_id: '',
    roles: '',
    locations: '',
    keywords: '',
    fields_mode: 'all',
    limit: 2,
    collect_and_apply: false,
});

watchEffect(() => {
    if (!form.profile_id && store.activeProfileId) form.profile_id = store.activeProfileId;
});

function platformUrl(p) {
    return p.url || `https://${p.code}`;
}

function togglePlatform(url) {
    const next = new Set(selectedUrls.value);
    if (next.has(url)) next.delete(url);
    else next.add(url);
    selectedUrls.value = next;
}

function resetForm() {
    editingJobId.value = null;
    form.title = '';
    form.roles = '';
    form.locations = '';
    form.keywords = '';
    form.fields_mode = 'all';
    form.limit = 2;
    selectedUrls.value = new Set();
    form.collect_and_apply = false;
}

function editJob(j) {
    editingJobId.value = j.id;
    form.title = j.title || '';
    form.profile_id = j.profile_id || store.activeProfileId || '';
    form.roles = j.roles || '';
    form.locations = j.locations || '';
    form.keywords = j.keywords || '';
    form.fields_mode = j.fields_mode || 'all';
    form.limit = j.limit || 2;
    selectedUrls.value = new Set((j.websites || '').split('\n').map((s) => s.trim()).filter(Boolean));
    form.collect_and_apply = Boolean(j.collect_and_apply);
}

async function onSave() {
    const websites = Array.from(selectedUrls.value).join('\n');
    const prof = store.profiles.find((p) => p.profile_id === form.profile_id);
    const effectiveRoles = toStringArray(form.roles.trim() || prof?.roles || prof?.skills || '');
    if (!store.platforms.length) {
        statusMsg.value = 'No platforms are loaded yet. Sync registry in the extension popup or refresh the app.';
        return;
    }
    if (!websites) return (statusMsg.value = 'Select at least one target platform chip above.');
    if (!effectiveRoles.length) {
        statusMsg.value = 'Provide at least one target role here or configure Target Roles on the selected profile.';
        return;
    }
    if (!Number.isInteger(form.limit) || form.limit < 1 || form.limit > 50) {
        statusMsg.value = 'Page limit must be a whole number between 1 and 50.';
        return;
    }

    saving.value = true;
    try {
        await store.saveJob({
                id: editingJobId.value || newId(),
                title: form.title.trim() || 'Custom Job',
                websites,
                roles: form.roles.trim(),
                locations: form.locations.trim(),
                keywords: form.keywords.trim(),
                profile_id: form.profile_id,
                fields_mode: form.fields_mode,
                limit: form.limit,
                collect_and_apply: Boolean(form.collect_and_apply),
                status: 'ready',
                created_at: nowIso(),
        });
        resetForm();
        statusMsg.value = 'Job saved.';
        store.notify('Automation job saved.', 'success');
    } catch (err) {
        logger.error('JobsPage.onSave', err);
        statusMsg.value = err.message;
        store.notify(err.message, 'error');
    } finally {
        saving.value = false;
    }
}

async function deleteJob(j) {
    if (!confirm(`Delete job "${j.title}"?`)) return;
    try {
        await store.removeJob(j.id);
        store.notify('Automation job deleted.', 'info');
    } catch (err) {
        logger.error('JobsPage.deleteJob', err);
        store.notify(err.message, 'error');
    }
}

function toggleBatchExpand(id) {
    const next = new Set(expandedBatches.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    expandedBatches.value = next;
}

let queuePollTimer = null;

watchEffect(() => {
    for (const b of store.autoapplyJobs) {
        if (b.status === 'running' || b.status === 'paused') {
            if (!expandedBatches.value.has(b.id)) {
                const next = new Set(expandedBatches.value);
                next.add(b.id);
                expandedBatches.value = next;
            }
        }
    }
});

onMounted(() => {
    store.loadAutoApplyJobs();
    queuePollTimer = setInterval(() => {
        if (store.isExtensionConnected && store.autoapplyJobs.some((j) => j.status === 'running')) {
            store.loadAutoApplyJobs();
        }
    }, 1500);
});

onUnmounted(() => {
    if (queuePollTimer) clearInterval(queuePollTimer);
});

function formatStepLabel(it) {
    if (it.status === 'awaiting_review') {
        return 'Waiting for your Confirm & Submit (or Skip) in the opened AutoApply tab';
    }
    const labels = {
        preflight: 'Preflight checks',
        matcher: 'Evaluating AI match',
        cover_letter: 'Preparing cover letter',
        navigation: 'Navigating dedicated tab to posting',
        form_wait: 'Waiting for application form DOM',
        captcha: 'Checking for Captcha',
        autofill: 'Filling application fields',
        verify_fill: 'Verifying filled values in DOM',
        required_check: 'Checking required & unknown fields',
        submit: 'Submitting form',
        record_app: 'Recording application',
    };
    const key = it.failed_step || it.current_step;
    return key ? (labels[key] || key) : 'Queued';
}

async function focusAutoApplyTab(jobId) {
    try {
        await callExtension('focus_autoapply_tab', { jobId });
    } catch (err) {
        store.notify(err.message, 'warning');
    }
}

function batchSummary(batch) {
    const items = batch.items || [];
    const applied = items.filter((i) => i.status === 'applied').length;
    const review = items.filter((i) => i.status === 'awaiting_review').length;
    const attn = items.filter((i) => i.status === 'needs_attention').length;
    const skipped = items.filter((i) => i.status === 'skipped').length;
    const reviewPart = review ? ` · ${review} awaiting review` : '';
    return `${applied}/${items.length} applied${reviewPart} · ${attn} needs attention · ${skipped} skipped · ${batch.submission_mode}`;
}

function formatAttentionReason(reason) {
    const map = {
        captcha: 'Captcha',
        missing_required: 'Missing Required',
        unknown_fields: 'Unknown Fields',
        fill_mismatch: 'Fill Mismatch',
        uncertain_submit: 'Uncertain Submit',
        error: 'Runtime Error',
    };
    return map[reason] || reason;
}

function vacancyTitle(vid) {
    return store.vacancies.find((v) => v.id === vid)?.full_position_name || vid;
}

function vacancyUrl(vid) {
    const u = store.vacancies.find((v) => v.id === vid)?.url;
    return u && isSafeHttpUrl(u) ? u : null;
}

async function saveLoggedSelectorMapping(batchId, vacancyId, idx, selectorString) {
    const elementCode = selectorMapChoices[`${batchId}:${vacancyId}:${idx}`];
    const url = vacancyUrl(vacancyId);
    if (!elementCode || !url || !selectorString) return;
    try {
        await store.saveFormSelectorMapping(url, elementCode, selectorString);
        store.notify(`Saved selector "${selectorString}" for ${elementCode}.`, 'success');
    } catch (err) {
        logger.error('JobsPage.saveLoggedSelectorMapping', err);
        store.notify(err.message, 'error');
    }
}

async function saveSpecificFieldMapping(vacancyId, elementCode, selectorString) {
    const url = vacancyUrl(vacancyId);
    if (!elementCode || !url || !selectorString) return;
    try {
        await store.saveFormSelectorMapping(url, elementCode, selectorString);
        store.notify(`Saved selector "${selectorString}" for ${elementCode}.`, 'success');
    } catch (err) {
        logger.error('JobsPage.saveSpecificFieldMapping', err);
        store.notify(err.message, 'error');
    }
}

async function saveMissingSelectorMapping(batchId, vacancyId, idx, selectorString) {
    const elementCode = missingMapChoices[`${batchId}:${vacancyId}:${idx}`];
    await saveSpecificFieldMapping(vacancyId, elementCode, selectorString);
}

async function saveMissingFieldAnswer(batch, mf, rawValue, draftKey = null) {
    const val = String(rawValue ?? '').trim();
    if (!val) {
        store.notify('Enter an answer value to save.', 'warning');
        return;
    }
    const pattern = mf?.descriptor || mf?.labelText || mf?.name || mf?.id || String(mf);
    const rawType = (mf?.type || mf?.tag || 'text').toLowerCase();
    const fieldType = ['select', 'radio', 'checkbox', 'textarea', 'number', 'date'].includes(rawType)
        ? rawType
        : 'text';
    try {
        await store.saveCustomAnswer({
            profile_id: batch.profile_id || store.activeProfileId,
            question_pattern: pattern,
            field_type: fieldType,
            answer_value: val,
        });
        if (draftKey) missingAnswerDrafts[draftKey] = '';
        store.notify(`Saved reusable answer for "${pattern}". Click Retry to re-fill.`, 'success');
    } catch (err) {
        logger.error('JobsPage.saveMissingFieldAnswer', err);
        store.notify(err.message, 'error');
    }
}

async function attachMissingResumeFile(batch, event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
        store.notify(`File "${file.name}" exceeds the 10 MB limit.`, 'error');
        return;
    }
    try {
        const file_data_b64 = await fileToBase64(file);
        await store.attachFileToResume(batch.resume_id, batch.profile_id, {
            file_name: file.name,
            mime_type: file.type || 'application/pdf',
            file_data_b64,
            clear_file: false,
        });
        store.notify(`Attached "${file.name}" to your resume. Click Retry to upload it.`, 'success');
    } catch (err) {
        logger.error('JobsPage.attachMissingResumeFile', err);
        store.notify(err.message, 'error');
    }
}

async function askAiToMapFields(batchId, item) {
    const key = `${batchId}:${item.vacancy_id}`;
    const url = vacancyUrl(item.vacancy_id);
    const host = url ? new URL(url).hostname : 'unknown';
    repairingItemKey.value = key;
    try {
        const snippet = JSON.stringify(item.unmapped_fields || []);
        const useBackend = store.settings.use_backend_ai !== false && !store.settings.private_use_only;
        let proposals = [];
        let modelUsed = '';
        if (useBackend) {
            const res = await callBackendAiTask(store.settings.server_base_url, '/api/ai/selector-help', {
                platformCode: host,
                failingFields: (item.unmapped_fields || []).map((f) => f.descriptor || f.name || f.tag),
                currentSelectors: {},
                domSnippet: snippet,
            });
            proposals = res?.structuredOutput?.proposals || [];
            modelUsed = res?.modelUsed || 'backend-ai';
            await store.recordAiCall({
                id: res.callId,
                task_type: 'selector_help',
                execution_path: 'backend',
                model_used: modelUsed,
                template_code: 'selector_repair',
                user_prompt: `Map ${item.unmapped_fields?.length || 0} form fields on ${host}`,
                target_id: item.vacancy_id,
                response_text: res.responseText,
            });
        } else {
            const res = await repairSelectorsWithClientAi({
                platformCode: host,
                failingFields: (item.unmapped_fields || []).map((f) => f.descriptor || f.name || f.tag),
                currentSelectors: {},
                domSnippet: snippet,
                requestConsentFn: () => store.requestAiConsent('Client AI Provider'),
            });
            proposals = res.proposals || [];
            modelUsed = res.model;
            await store.recordAiCall({
                task_type: 'selector_help',
                execution_path: 'client_direct',
                model_used: modelUsed,
                template_code: 'selector_repair',
                user_prompt: `Map ${item.unmapped_fields?.length || 0} form fields on ${host}`,
                target_id: item.vacancy_id,
                response_text: JSON.stringify(proposals),
            });
        }
        aiFieldProposals[key] = proposals;
        store.notify(`AI proposed ${proposals.length} selector mapping(s) via ${modelUsed}.`, 'info');
    } catch (err) {
        logger.error('JobsPage.askAiToMapFields', err);
        store.notify(err.message, 'error');
    } finally {
        repairingItemKey.value = '';
    }
}

async function saveAiProposedSelector(vacancyId, prop) {
    const url = vacancyUrl(vacancyId);
    if (!url || !prop?.target || !prop?.selector) return;
    try {
        await store.saveFormSelectorMapping(url, prop.target, prop.selector);
        store.notify(`Saved selector "${prop.selector}" for ${prop.target}.`, 'success');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

async function deleteAutoApplyBatch(batch) {
    if (!confirm(`Delete AutoApply batch "${batch.title}"?`)) return;
    try {
        await store.deleteAutoApplyJob(batch.id);
        store.notify('AutoApply batch deleted.', 'info');
    } catch (err) {
        logger.error('JobsPage.deleteAutoApplyBatch', err);
        store.notify(err.message, 'error');
    }
}
</script>
