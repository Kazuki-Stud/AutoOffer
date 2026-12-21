<template>
    <div class="pwa-card">
        <div class="card-header-bar">
            <div>
                <h2>Form Probe &amp; Field Mapping</h2>
                <span class="status-msg">
                    Dry-run wizard inspector (never submits) · Apply URL:
                    <a
                        v-if="safeApplyUrl"
                        :href="safeApplyUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="vacancy-link"
                    >
                        {{ safeApplyUrl }}
                    </a>
                    <span v-else>Same as posting URL</span>
                </span>
            </div>
            <div class="header-actions">
                <span v-if="formMap" class="ao-pill" :data-status="formMap.status === 'complete' ? 'complete' : 'basic'">
                    {{ formMap.status }} · {{ formMap.total_steps }} step{{ formMap.total_steps === 1 ? '' : 's' }} ({{ formMap.stopped_reason || 'done' }})
                </span>
                <button
                    type="button"
                    class="primary-btn btn-xs"
                    :disabled="probing || !store.isExtensionConnected"
                    @click="runProbe"
                >
                    {{ probing ? 'Probing...' : (formMap ? 'Re-probe Form (Dry-Run)' : 'Probe Form (Dry-Run)') }}
                </button>
            </div>
        </div>

        <div v-if="!formMap" class="status-msg">
            No form map cached yet. Click <strong>Probe Form (Dry-Run)</strong> (with extension connected) to discover apply URLs, iframes, wizard steps, and required/optional fields without submitting.
        </div>

        <div v-else class="form-map-steps">
            <div v-for="step in parsedSteps" :key="step.stepIndex" class="aa-batch-card">
                <div class="selector-explorer-head">
                    <strong>Step {{ step.stepIndex }}</strong>
                    <div class="ai-history-badges">
                        <span class="vacancy-meta-pill">{{ step.fields?.length || 0 }} fields</span>
                        <span v-if="step.hasNextButton" class="vacancy-source-badge">Next Step Button</span>
                        <span v-if="step.hasTerminalSubmit" class="ao-pill" data-status="complete">Final Submit Reached</span>
                    </div>
                </div>

                <div v-if="!step.fields?.length" class="status-msg">
                    {{ step.note || 'No visible form controls detected on this step.' }}
                    <span v-if="step.pageUrl"> ({{ step.pageUrl }})</span>
                </div>

                <div v-else class="aa-items-list">
                    <div v-for="(fld, fIdx) in step.fields" :key="`${step.stepIndex}-${fIdx}`" class="aa-unknown-field-row">
                        <div class="aa-unknown-field-info">
                            <div>
                                <strong>{{ fld.label || fld.name || fld.selector }}</strong>
                                <span
                                    class="ao-pill"
                                    :data-status="fld.required ? 'basic' : 'complete'"
                                    style="margin-left: 6px;"
                                >
                                    {{ fld.required ? 'Required' : 'Optional' }}
                                </span>
                                <span class="vacancy-meta-pill" style="margin-left: 6px;">{{ fld.type || fld.tag }}</span>
                            </div>
                            <div class="job-row-meta">
                                Selector: <code>{{ fld.selector }}</code>
                                <span v-if="fld.options?.length">
                                    · Options: {{ fld.options.slice(0, 5).map((o) => o.label || o.value).join(', ') }}
                                </span>
                            </div>
                            <div class="job-row-meta">
                                Will insert: <strong>{{ resolvePreviewValue(fld) }}</strong>
                            </div>
                        </div>

                        <div class="aa-unknown-map-actions">
                            <input
                                v-model="draftAnswers[fieldKey(step.stepIndex, fIdx)]"
                                type="text"
                                class="inline-notes-input"
                                :aria-label="`Custom answer for ${fld.label || fld.selector}`"
                                :placeholder="fld.options?.length ? 'Option label/value...' : 'Save reusable answer...'"
                            />
                            <button
                                type="button"
                                class="secondary-btn btn-xs"
                                @click="saveFieldAnswer(step.stepIndex, fIdx, fld)"
                            >
                                Save Answer
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { matchCustomAnswer } from '../../../extension/formHelpers.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';
import { isSafeHttpUrl } from '../utils/helpers.js';

const props = defineProps({
    vacancy: { type: Object, default: null },
    profileId: { type: String, default: '' },
});

const store = useAppStore();
const probing = ref(false);
const draftAnswers = reactive({});

const formMap = computed(() => (props.vacancy?.id ? store.formMapsByVacancy.get(props.vacancy.id) || null : null));
const safeApplyUrl = computed(() => {
    const raw = formMap.value?.apply_url || props.vacancy?.apply_url;
    return raw && isSafeHttpUrl(raw) ? raw : null;
});

const parsedSteps = computed(() => {
    if (!formMap.value?.steps_json) return [];
    try {
        const arr = JSON.parse(formMap.value.steps_json);
        return Array.isArray(arr) ? arr : [];
    } catch {
        return [];
    }
});

function fieldKey(stepIdx, fIdx) {
    return `${stepIdx}:${fIdx}`;
}

function resolvePreviewValue(fld) {
    const profile = store.profiles.find((p) => p.profile_id === props.profileId) || store.activeProfile || {};
    const customMatch = matchCustomAnswer(fld.label || fld.name || '', store.customAnswers);
    if (customMatch?.answer_value) return `${customMatch.answer_value} (custom rule)`;
    if (fld.mappedTo && !fld.mappedTo.startsWith('custom_answer:')) {
        if (fld.mappedTo === 'resume_upload') return 'Active resume attachment';
        if (fld.mappedTo === 'cover_letter') return 'Tailored cover letter';
        if (profile[fld.mappedTo]) return `${profile[fld.mappedTo]} (profile.${fld.mappedTo})`;
        return `Profile: ${fld.mappedTo}`;
    }
    return fld.answerPreview || '— (unmapped)';
}

async function runProbe() {
    if (!props.vacancy?.id) return;
    probing.value = true;
    try {
        const res = await store.probeVacancyForm(props.vacancy.id);
        store.notify(`Probe complete: ${res.total_steps} step(s), stopped (${res.stopped_reason}).`, 'success');
    } catch (err) {
        logger.error('FormMapPanel.runProbe', err);
        store.notify(`Form probe failed: ${err.message}`, 'error', 6000);
    } finally {
        probing.value = false;
    }
}

async function saveFieldAnswer(stepIdx, fIdx, fld) {
    const key = fieldKey(stepIdx, fIdx);
    const val = (draftAnswers[key] || '').trim();
    if (!val) {
        store.notify('Enter an answer value to save.', 'warning');
        return;
    }
    const fieldType = ['select', 'radio', 'checkbox', 'textarea', 'number', 'date'].includes(fld.type)
        ? fld.type
        : 'text';
    try {
        await store.saveCustomAnswer({
            profile_id: props.profileId || store.activeProfileId,
            question_pattern: fld.label || fld.name || fld.selector,
            field_type: fieldType,
            answer_value: val,
        });
        draftAnswers[key] = '';
        store.notify('Saved reusable custom answer.', 'success');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

watch(
    () => props.vacancy?.id,
    (id) => {
        if (id) store.loadFormMap(id).catch(() => {});
    },
    { immediate: true }
);
</script>
