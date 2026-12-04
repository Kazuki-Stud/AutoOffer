<template>
    <div class="pwa-view">
        <div class="pwa-card">
            <div class="card-header-bar">
                <div>
                    <h2>AI Call History &amp; Audit Log</h2>
                    <span class="status-msg">Track every AI call: model used, task, prompt instructions, diff &amp; response</span>
                </div>
                <div class="header-actions">
                    <span class="tag-status">{{ filteredHistory.length }} call{{ filteredHistory.length === 1 ? '' : 's' }}</span>
                    <button
                        v-if="store.aiHistory.length"
                        type="button"
                        class="clear-button btn-xs"
                        @click="clearAllHistory"
                    >
                        Clear Local Log
                    </button>
                </div>
            </div>

            <div class="view-controls-bar">
                <div class="search-input-wrap">
                    <input
                        v-model="searchQuery"
                        type="text"
                        aria-label="Filter AI history"
                        placeholder="Search prompt, model, or response..."
                        autocomplete="off"
                    />
                </div>
                <select v-model="taskFilter" class="form-select ao-select-compact" aria-label="Filter by AI task">
                    <option value="">All Tasks</option>
                    <option value="match">Matching</option>
                    <option value="cv_tailor">CV Tailoring</option>
                    <option value="cover_letter">Cover Letter</option>
                    <option value="selector_help">Selector Help</option>
                </select>
                <select v-model="pathFilter" class="form-select ao-select-compact" aria-label="Filter by execution path">
                    <option value="">All Paths</option>
                    <option value="backend">Backend Orchestrator</option>
                    <option value="client_direct">Client-Direct BYOK</option>
                    <option value="local_cosine">Offline Local Cosine</option>
                </select>
                <button
                    v-if="canFetchBackend"
                    type="button"
                    class="secondary-btn"
                    :disabled="loadingBackend"
                    @click="syncBackendHistory"
                >
                    {{ loadingBackend ? 'Loading...' : 'Refresh Server Log' }}
                </button>
            </div>

            <div v-if="!filteredHistory.length" class="empty-state ao-section-spaced">
                <h3>No AI Calls Recorded Yet</h3>
                <p>Run Matching, CV Tailoring, Cover Letter generation, or Selector Help to see full model, prompt, and diff telemetry here.</p>
            </div>

            <div v-else class="ai-history-list ao-section-spaced">
                <article v-for="item in filteredHistory" :key="item.id" class="ai-history-card">
                    <div class="ai-history-head">
                        <div class="ai-history-badges">
                            <span class="ao-pill" data-status="complete">{{ formatTask(item.task_type) }}</span>
                            <span class="vacancy-meta-pill">{{ item.model_used }}</span>
                            <span class="vacancy-source-badge">{{ formatPath(item.execution_path) }}</span>
                            <span v-if="item.fallback_used" class="aa-attention-badge">Fallback</span>
                            <span v-if="item.template_code" class="vacancy-meta-pill">Template: {{ item.template_code }}</span>
                        </div>
                        <span class="vacancy-date">{{ formatDateTime(item.created_at) }}</span>
                    </div>

                    <div v-if="item.user_prompt" class="ai-history-prompt">
                        <strong>Prompt / Instructions:</strong> {{ item.user_prompt }}
                    </div>

                    <div v-if="item.diff_summary" class="ai-history-diff-note">
                        <strong>Diff / Drift:</strong> {{ item.diff_summary }}
                    </div>

                    <pre class="ai-history-response">{{ item.response_text }}</pre>

                    <div class="ai-history-foot">
                        <div class="ai-history-telemetry">
                            <span v-if="item.latency_ms">{{ item.latency_ms }} ms</span>
                            <span v-if="item.prompt_tokens || item.completion_tokens">
                                · {{ item.prompt_tokens + item.completion_tokens }} tokens
                            </span>
                            <span v-if="Number(item.estimated_cost_usd) > 0">
                                · ${{ Number(item.estimated_cost_usd).toFixed(5) }}
                            </span>
                            <span v-if="item.tools_used?.length">
                                · Tools: {{ item.tools_used.join(', ') }}
                            </span>
                            <span v-if="item.citations?.length">
                                · Sources: {{ item.citations.join(', ') }}
                            </span>
                        </div>
                        <div class="job-row-actions">
                            <button
                                type="button"
                                class="secondary-btn btn-xs"
                                :class="{ active: item.feedback_rating === 1 }"
                                aria-label="Thumbs up"
                                @click="rateItem(item, 1)"
                            >
                                👍
                            </button>
                            <button
                                type="button"
                                class="secondary-btn btn-xs"
                                :class="{ active: item.feedback_rating === -1 }"
                                aria-label="Thumbs down"
                                @click="rateItem(item, -1)"
                            >
                                👎
                            </button>
                        </div>
                    </div>
                </article>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { fetchBackendAiHistory, sendBackendAiFeedback } from '../services/backendAiClient.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';
import { formatDateTime } from '../utils/helpers.js';

const store = useAppStore();
const searchQuery = ref('');
const taskFilter = ref('');
const pathFilter = ref('');
const backendEntries = ref([]);
const loadingBackend = ref(false);

const canFetchBackend = computed(
    () => store.settings.use_backend_ai !== false && !store.settings.private_use_only
);

const combinedHistory = computed(() => {
    const byId = new Map();
    for (const r of store.aiHistory) {
        byId.set(r.id, r);
    }
    for (const b of backendEntries.value) {
        if (!byId.has(b.id)) {
            byId.set(b.id, {
                id: b.id,
                task_type: b.taskType,
                execution_path: 'backend',
                provider_name: b.providerName,
                model_used: b.modelUsed,
                template_code: b.templateCode,
                user_prompt: b.userAdditionalPrompt || '',
                response_text: b.responseText,
                citations: b.citations || [],
                tools_used: b.toolsUsed || [],
                prompt_tokens: b.promptTokens || 0,
                completion_tokens: b.completionTokens || 0,
                estimated_cost_usd: b.estimatedCostUsd || 0,
                latency_ms: b.latencyMs || 0,
                fallback_used: Boolean(b.fallbackUsed),
                feedback_rating: b.feedbackRating ?? null,
                created_at: b.createdAt,
            });
        }
    }
    return Array.from(byId.values()).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
});

const filteredHistory = computed(() => {
    const q = searchQuery.value.trim().toLowerCase();
    return combinedHistory.value.filter((item) => {
        if (taskFilter.value && item.task_type !== taskFilter.value) return false;
        if (pathFilter.value && item.execution_path !== pathFilter.value) return false;
        if (!q) return true;
        return `${item.model_used} ${item.template_code || ''} ${item.user_prompt || ''} ${item.response_text || ''}`
            .toLowerCase()
            .includes(q);
    });
});

function formatTask(t) {
    const map = {
        match: 'Match',
        cv_tailor: 'CV Tailor',
        cover_letter: 'Cover Letter',
        selector_help: 'Selector Help',
    };
    return map[t] || t;
}

function formatPath(p) {
    const map = {
        backend: 'Backend Server',
        client_direct: 'Client BYOK',
        local_cosine: 'Offline Cosine',
    };
    return map[p] || p;
}

async function syncBackendHistory() {
    if (!canFetchBackend.value) return;
    loadingBackend.value = true;
    try {
        const rows = await fetchBackendAiHistory(store.settings.server_base_url, { limit: 100 });
        if (Array.isArray(rows)) backendEntries.value = rows;
    } catch (err) {
        logger.warn('AiHistoryPage.syncBackendHistory', 'Backend AI history unavailable', err);
        store.notify(`Could not load backend AI history: ${err.message}`, 'warning');
    } finally {
        loadingBackend.value = false;
    }
}

async function rateItem(item, rating) {
    try {
        await store.submitAiFeedback(item, rating);
        if (item.execution_path === 'backend' && canFetchBackend.value) {
            await sendBackendAiFeedback(store.settings.server_base_url, item.id, rating).catch(() => {});
        }
        store.notify('Feedback recorded.', 'success');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

async function clearAllHistory() {
    if (!confirm('Clear all locally stored AI call history entries?')) return;
    await store.clearAiHistory();
    store.notify('Local AI call history cleared.', 'info');
}

onMounted(() => {
    store.loadAiHistory();
});
</script>
