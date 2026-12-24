<template>
    <div class="pwa-view">
        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Storage &amp; Device Metrics</h2>
            </div>
            <div class="metrics-grid">
                <div class="metric-box">
                    <span class="metric-label">Stored Information Weight</span>
                    <span class="metric-value">{{ store.storageWeight.formatted }}</span>
                </div>
                <div class="metric-box">
                    <span class="metric-label">Stored Vacancies Count</span>
                    <span class="metric-value">{{ store.vacancies.length }}</span>
                </div>
                <div class="metric-box">
                    <span class="metric-label">Sync Connection Status</span>
                    <span class="metric-value">{{ store.syncStatusText }}</span>
                </div>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Display &amp; Accessibility Preferences</h2>
            </div>
            <div class="sync-form-grid">
                <div class="form-field">
                    <label for="display-theme">Color Scheme</label>
                    <select id="display-theme" :value="store.theme" class="form-select" @change="store.setTheme($event.target.value)">
                        <option value="dark">Dark Theme</option>
                        <option value="light">Light Theme</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="display-scale">Interface Text Scale</label>
                    <select id="display-scale" :value="String(store.uiScale)" class="form-select" @change="store.setUiScale($event.target.value)">
                        <option value="100">100% — Default</option>
                        <option value="110">110% — Large</option>
                        <option value="120">120% — Extra Large</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="display-density">Layout Density</label>
                    <select id="display-density" :value="store.uiDensity" class="form-select" @change="store.setUiDensity($event.target.value)">
                        <option value="comfortable">Comfortable</option>
                        <option value="compact">Compact</option>
                    </select>
                </div>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>AI Assistant Configuration</h2>
            </div>
            <p class="status-msg ao-hint-text">
                API keys are encrypted at rest with a non-extractable device key, excluded from JSON backups, and never sent to the AutoOffer backend.
            </p>
            <div class="sync-form-grid">
                <div class="form-field">
                    <label for="ai-provider">AI Provider Mode</label>
                    <select id="ai-provider" v-model="aiForm.provider_name" class="form-select" @change="onProviderChange">
                        <option value="openai">OpenAI-Compatible HTTPS Endpoint</option>
                        <option value="gemini">Google Gemini AI</option>
                        <option value="local">Local Model — Ollama / LM Studio</option>
                        <option value="local_cosine">Offline Local Similarity · No LLM</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="ai-preset">Preset Model</label>
                    <select id="ai-preset" v-model="selectedPreset" class="form-select" :disabled="aiForm.provider_name === 'local_cosine'" @change="onPresetChange">
                        <option v-for="m in presetModels" :key="m" :value="m">{{ m }}</option>
                        <option v-if="aiForm.provider_name !== 'local_cosine'" value="__custom__">Custom model name...</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="ai-model">Model Name</label>
                    <input id="ai-model" v-model="aiForm.model_name" type="text" :disabled="aiForm.provider_name === 'local_cosine'" />
                </div>
                <div class="form-field full-width">
                    <label for="ai-endpoint">API Endpoint URL</label>
                    <input id="ai-endpoint" v-model="aiForm.api_endpoint" type="url" :disabled="aiForm.provider_name === 'local_cosine'" />
                </div>
                <div class="form-field">
                    <label for="ai-key">API Key</label>
                    <input id="ai-key" v-model="aiForm.api_key" type="password" autocomplete="new-password" :disabled="aiForm.provider_name === 'local_cosine'" />
                </div>
                <div class="form-field">
                    <label>Activation</label>
                    <label class="inline-check">
                        <input v-model="aiForm.is_active" type="checkbox" />
                        <span>Set as active AI configuration</span>
                    </label>
                </div>
            </div>
            <div class="sync-actions-bar">
                <button type="button" class="primary-btn" :disabled="savingAi" aria-label="Save AI Configuration" @click="saveAiConfig">
                    {{ savingAi ? 'Saving...' : 'Save' }}
                </button>
                <span class="status-msg">{{ aiStatus }}</span>
            </div>
            <div class="ai-configs-list">
                <div v-if="!store.aiConfigs.length" class="status-msg">No saved AI provider configurations yet.</div>
                <div v-for="cfg in store.aiConfigs" :key="cfg.id" class="ai-config-row" :class="{ active: cfg.is_active }">
                    <div>
                        <strong>{{ cfg.provider_name }} · {{ cfg.model_name }}{{ cfg.is_active ? ' · Active' : '' }}</strong>
                        <div class="job-row-meta">{{ cfg.api_endpoint || 'Offline Cosine' }} · Key: {{ cfg.has_api_key ? 'Encrypted locally' : 'None' }}</div>
                    </div>
                    <div class="job-row-actions">
                        <button v-if="!cfg.is_active" type="button" class="secondary-btn btn-xs" @click="store.activateAiConfig(cfg.id)">Activate</button>
                        <button
                            type="button"
                            class="vacancy-icon-btn vacancy-icon-btn--danger"
                            aria-label="Delete AI configuration"
                            title="Delete"
                            @click="store.removeAiConfig(cfg.id)"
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

            <div class="sync-form-grid ao-section-spaced">
                <div class="form-field">
                    <label for="ai-pref-formality">Response Formality</label>
                    <select
                        id="ai-pref-formality"
                        :value="store.aiPreferences.formality"
                        class="form-select"
                        @change="store.setAiPreferences({ formality: $event.target.value })"
                    >
                        <option value="formal">Formal</option>
                        <option value="balanced">Balanced</option>
                        <option value="concise">Concise</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="ai-pref-length">Response Length</label>
                    <select
                        id="ai-pref-length"
                        :value="store.aiPreferences.responseLength"
                        class="form-select"
                        @change="store.setAiPreferences({ responseLength: $event.target.value })"
                    >
                        <option value="short">Short</option>
                        <option value="medium">Medium</option>
                        <option value="detailed">Detailed</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="ai-pref-level">Technical Depth</label>
                    <select
                        id="ai-pref-level"
                        :value="store.aiPreferences.technicalLevel"
                        class="form-select"
                        @change="store.setAiPreferences({ technicalLevel: $event.target.value })"
                    >
                        <option value="junior">Junior</option>
                        <option value="middle">Middle</option>
                        <option value="senior">Senior</option>
                        <option value="lead">Lead / Architect</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="ai-pref-lang">Preferred Response Language</label>
                    <select
                        id="ai-pref-lang"
                        :value="store.aiPreferences.language"
                        class="form-select"
                        @change="store.setAiPreferences({ language: $event.target.value })"
                    >
                        <option value="en">English (en)</option>
                        <option value="lt">Lithuanian (lt)</option>
                        <option value="ru">Russian (ru)</option>
                        <option value="auto">Auto-detect from input</option>
                    </select>
                </div>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <div>
                    <h2>Server &amp; Vacancy Sync</h2>
                    <span class="status-msg">Pull public vacancies and platform rules directly without needing an extension</span>
                </div>
                <span class="sync-status-indicator" :class="store.syncStatusType">{{ store.syncStatusText }}</span>
            </div>

            <div class="sync-form-grid">
                <div class="form-field">
                    <label>Server Environment</label>
                    <div class="server-env-switch" role="group" aria-label="Server environment">
                        <button
                            id="srv-env-prod"
                            type="button"
                            class="server-env-btn"
                            :class="{ active: isProdServer }"
                            @click="selectServerEnv('prod')"
                        >
                            Production
                        </button>
                        <button
                            id="srv-env-local"
                            type="button"
                            class="server-env-btn"
                            :class="{ active: !isProdServer }"
                            @click="selectServerEnv('local')"
                        >
                            Local Dev
                        </button>
                    </div>
                </div>

                <div class="form-field">
                    <label for="sync-fields">Data Scope / Fields</label>
                    <select id="sync-fields" v-model="syncOpts.fieldsMode" class="form-select">
                        <option value="all">All Fields — Descriptions &amp; Metadata</option>
                        <option value="minimum">Minimum Fields — Titles &amp; Links</option>
                    </select>
                </div>
            </div>

            <div class="sync-actions-bar">
                <button type="button" class="primary-btn" :disabled="syncingServer" aria-label="Sync Vacancies from Server" @click="syncFromServer">
                    {{ syncingServer ? 'Syncing...' : 'Sync' }}
                </button>
                <button type="button" class="clear-button" @click="clearDraftsFromSettings">Clear Drafts</button>
                <button type="button" class="clear-button" @click="clearStored">Clear Vacancies</button>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Privacy &amp; AI Routing</h2>
            </div>
            <div class="sync-form-grid">
                <div class="form-field">
                    <label for="sub-mode">Submission Mode</label>
                    <select id="sub-mode" :value="store.settings.submission_mode" class="form-select" @change="store.updateSetting('submission_mode', $event.target.value)">
                        <option value="semi_automated">Semi-Automated · Highlight &amp; Confirm</option>
                        <option value="manual">Manual Only</option>
                    </select>
                </div>
                <div class="form-field full-width">
                    <label class="inline-check">
                        <input type="checkbox" :checked="store.settings.private_use_only" @change="store.updateSetting('private_use_only', $event.target.checked)" />
                        <span>Private use only — keep all vacancies and URLs on this device</span>
                    </label>
                </div>
                <div class="form-field full-width">
                    <label class="inline-check">
                        <input
                            id="use-backend-ai-toggle"
                            type="checkbox"
                            :checked="store.settings.use_backend_ai && !store.settings.private_use_only"
                            :disabled="store.settings.private_use_only"
                            @change="store.updateSetting('use_backend_ai', $event.target.checked)"
                        />
                        <span>Use AutoOffer Backend AI Orchestrator (server-owned keys, Markdown RAG &amp; ClickHouse tools; uncheck to avoid the backend server and use Client-Direct BYOK / Offline Cosine only)</span>
                    </label>
                </div>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Extension Sync &amp; Local Backups</h2>
            </div>
            <div class="sync-form-grid">
                <div class="form-field">
                    <label for="ext-id">Chrome Extension ID</label>
                    <input id="ext-id" v-model="store.extensionId" type="text" placeholder="Extension ID" @change="onExtIdChange" />
                </div>
                <div class="form-field">
                    <label for="sync-role">Extension Filter by Role</label>
                    <input id="sync-role" v-model="syncOpts.role" type="text" />
                </div>
                <div class="form-field">
                    <label for="sync-date">Extension Filter by Date</label>
                    <select id="sync-date" v-model="syncOpts.dateRange" class="form-select">
                        <option value="all">All Available Dates</option>
                        <option value="today">Today Only</option>
                        <option value="7days">Last 7 Days</option>
                        <option value="30days">Last 30 Days</option>
                    </select>
                </div>
                <div class="form-field full-width">
                    <label class="inline-check">
                        <input type="checkbox" :checked="store.settings.auto_sync_pwa_on_grab" @change="store.updateSetting('auto_sync_pwa_on_grab', $event.target.checked)" />
                        <span>Auto-sync grabbed vacancies with PWA when extension finishes</span>
                    </label>
                </div>
            </div>
            <div class="sync-actions-bar">
                <button type="button" class="secondary-btn" :disabled="syncing || !store.extensionId" aria-label="Sync from Extension" @click="syncData">
                    {{ syncing ? 'Syncing...' : 'Sync' }}
                </button>
                <button type="button" class="secondary-btn" aria-label="Export Local Backup" @click="exportLocalBackup">Export</button>
                <button type="button" class="secondary-btn" aria-label="Import Backup" @click="backupFileInput?.click()">
                    Import
                </button>
                <input
                ref="backupFileInput"
                type="file"
                accept="application/json"
                class="ao-hidden-input"
                tabindex="-1"
                aria-hidden="true"
                @change="onImportBackup"
                />
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>AutoApply Timing &amp; Greediness</h2>
            </div>
            <p class="status-msg ao-hint-text">
                Form readiness and submission confirmation are event-driven (DOM MutationObserver &amp; browser navigation events). These timings control field pacing and safety timeouts.
            </p>
            <div class="sync-form-grid">
                <div class="form-field">
                    <label for="aa-set-preset">Speed Preset</label>
                    <select
                        id="aa-set-preset"
                        :value="store.settings.autoapply_speed_preset"
                        class="form-select"
                        @change="onSpeedPresetChange($event.target.value)"
                    >
                        <option value="greedy">Greedy / Instant (0ms delays)</option>
                        <option value="balanced">Balanced (Recommended)</option>
                        <option value="careful">Careful (Slow SPAs)</option>
                        <option value="custom">Custom</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="aa-set-field-delay">Between-Field Delay (ms)</label>
                    <input
                        id="aa-set-field-delay"
                        type="number"
                        min="0"
                        max="5000"
                        :value="store.settings.autoapply_field_delay_ms"
                        @change="onTimingNumberChange('autoapply_field_delay_ms', $event.target.value, 0, 5000)"
                    />
                </div>
                <div class="form-field">
                    <label for="aa-set-presub-delay">Pre-Submit Settle Delay (ms)</label>
                    <input
                        id="aa-set-presub-delay"
                        type="number"
                        min="0"
                        max="5000"
                        :value="store.settings.autoapply_pre_submit_delay_ms"
                        @change="onTimingNumberChange('autoapply_pre_submit_delay_ms', $event.target.value, 0, 5000)"
                    />
                </div>
                <div class="form-field">
                    <label for="aa-set-next-delay">Next Vacancy Swap Delay (ms)</label>
                    <input
                        id="aa-set-next-delay"
                        type="number"
                        min="0"
                        max="15000"
                        :value="store.settings.autoapply_next_vacancy_delay_ms"
                        @change="onTimingNumberChange('autoapply_next_vacancy_delay_ms', $event.target.value, 0, 15000)"
                    />
                </div>
                <div class="form-field">
                    <label for="aa-set-timeout">Event Wait Timeout (ms)</label>
                    <input
                        id="aa-set-timeout"
                        type="number"
                        min="2000"
                        max="60000"
                        :value="store.settings.autoapply_page_timeout_ms"
                        @change="onTimingNumberChange('autoapply_page_timeout_ms', $event.target.value, 2000, 60000)"
                    />
                </div>
                <div class="form-field">
                    <label>Unknown Fields Guard</label>
                    <label class="inline-check">
                        <input
                            type="checkbox"
                            :checked="store.settings.autoapply_require_zero_unknown_fields"
                            @change="store.updateSetting('autoapply_require_zero_unknown_fields', $event.target.checked)"
                        />
                        <span>Require 0 unknown fields for auto-submit</span>
                    </label>
                </div>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Vacancy URL Blacklist (Exact Match)</h2>
            </div>
            <p class="status-msg ao-hint-text">
                Automated scraping skips any vacancy whose URL matches an entry here character-for-character. Manually adding a URL removes it from this blacklist.
            </p>
            <div class="blacklist-toolbar">
                <div class="search-input-wrap">
                    <input v-model="blacklistSearch" type="text" aria-label="Filter blacklisted URLs" placeholder="Filter blocked URLs or titles..." />
                </div>
                <div class="blacklist-add-row">
                    <input v-model="newBlacklistUrl" type="url" aria-label="URL to blacklist" placeholder="https://example.com/jobs/123" />
                    <button type="button" class="secondary-btn" @click="addManualBlacklist">Block URL</button>
                    <button v-if="store.blacklist.length" type="button" class="clear-button" aria-label="Clear Blacklist" @click="clearBlacklist">Clear</button>
                </div>
            </div>
            <div v-if="!filteredBlacklist.length" class="status-msg ao-section-spaced">
                {{ store.blacklist.length ? 'No blacklisted URLs match your filter.' : 'No blacklisted vacancy URLs.' }}
            </div>
            <div v-else class="blacklist-list ao-section-spaced">
                <div v-for="entry in filteredBlacklist" :key="entry.id" class="blacklist-row">
                    <div class="blacklist-info">
                        <strong v-if="entry.title">{{ entry.title }}</strong>
                        <div class="blacklist-url">{{ entry.url }}</div>
                        <div class="job-row-meta">Blocked {{ formatDate(entry.created_at) }}</div>
                    </div>
                    <button type="button" class="secondary-btn btn-xs" @click="store.removeBlacklistItem(entry.id)">
                        Unblock
                    </button>
                </div>
            </div>
        </div>

        <HotwordsChart />
    </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { LOCAL_SERVER_URL, PROD_SERVER_URL, SPEED_PRESET_TIMINGS } from '../../../extension/database/repository.js';
import HotwordsChart from '../components/HotwordsChart.vue';
import { AI_MODEL_PRESETS } from '../models/constants.js';
import { exportLocalBackup, importLocalBackup } from '../services/bridge.js';
import { useAppStore } from '../stores/appStore.js';
import { formatDate, isSafeHttpUrl } from '../utils/helpers.js';

const store = useAppStore();
const backupFileInput = ref(null);
const aiStatus = ref('');
const savingAi = ref(false);
const syncing = ref(false);
const syncingServer = ref(false);
const selectedPreset = ref('gpt-4o-mini');

const isProdServer = computed(() =>
    (store.settings.server_base_url || '').replace(/\/+$/, '') === PROD_SERVER_URL
);
const aiForm = reactive({
    provider_name: 'openai',
    model_name: 'gpt-4o-mini',
    api_endpoint: 'https://api.openai.com/v1/chat/completions',
    api_key: '',
    is_active: true,
});
const syncOpts = reactive({ role: 'all', dateRange: 'all', fieldsMode: 'all' });

const presetModels = computed(() => AI_MODEL_PRESETS[aiForm.provider_name] || AI_MODEL_PRESETS.openai);

function onProviderChange() {
    const models = presetModels.value;
    selectedPreset.value = models[0];
    aiForm.model_name = models[0];
    if (aiForm.provider_name === 'openai') aiForm.api_endpoint = 'https://api.openai.com/v1/chat/completions';
    else if (aiForm.provider_name === 'gemini') aiForm.api_endpoint = 'https://generativelanguage.googleapis.com/v1beta';
    else if (aiForm.provider_name === 'local') aiForm.api_endpoint = 'http://localhost:11434/v1/chat/completions';
    else {
        aiForm.api_endpoint = '';
        aiForm.api_key = '';
    }
}

function onPresetChange() {
    aiForm.model_name = selectedPreset.value === '__custom__' ? '' : selectedPreset.value;
}

async function saveAiConfig() {
    if (!aiForm.model_name.trim()) {
        aiStatus.value = 'Model name is required. Choose a preset or enter a custom model identifier.';
        return;
    }
    if (aiForm.provider_name !== 'local_cosine' && !isSafeHttpUrl(aiForm.api_endpoint)) {
        aiStatus.value = `Invalid AI endpoint "${aiForm.api_endpoint || ''}". Enter a full URL starting with https:// or http://.`;
        return;
    }
    if ((aiForm.provider_name === 'openai' || aiForm.provider_name === 'gemini') && !aiForm.api_key.trim()) {
        aiStatus.value = `An API key is required for ${aiForm.provider_name}. Paste your key or switch to Local Model / Offline Local Similarity.`;
        return;
    }
    savingAi.value = true;
    try {
        await store.saveAiConfig({
                provider_name: aiForm.provider_name,
                api_endpoint: aiForm.api_endpoint.trim() || null,
                api_key: aiForm.api_key.trim(),
                model_name: aiForm.model_name.trim(),
                is_active: aiForm.is_active ? 1 : 0,
        });
        aiForm.api_key = '';
        aiStatus.value = 'AI configuration saved. Key encrypted locally.';
        store.notify('AI configuration saved.', 'success');
    } catch (err) {
        aiStatus.value = `Could not save AI configuration: ${err.message}`;
        store.notify(aiStatus.value, 'error', 6000);
    } finally {
        savingAi.value = false;
    }
}

async function onExtIdChange() {
    const clean = store.extensionId.trim();
    if (clean && !/^[a-p]{32}$/.test(clean)) {
        store.notify(
        `Extension ID "${clean}" looks invalid (expected 32 lowercase letters a–p from chrome://extensions).`,
            'warning',
            6000
        );
    }
    localStorage.setItem('autooffer_extension_id', clean);
    await store.runExtensionSync();
}

async function selectServerEnv(env) {
    const url = env === 'prod' ? PROD_SERVER_URL : LOCAL_SERVER_URL;
    try {
        await store.updateSetting('server_base_url', url);
        store.notify(`Switched to ${env === 'prod' ? 'Production' : 'Local Dev'} server (${url}).`, 'success');
    } catch (err) {
        store.notify(`Could not save server setting: ${err.message}`, 'error', 6000);
    }
}

async function syncFromServer() {
    syncingServer.value = true;
    try {
        await store.syncVacanciesFromServer({ fieldsMode: syncOpts.fieldsMode });
    } catch {
        // notification already emitted by store
    } finally {
        syncingServer.value = false;
    }
}

async function onImportBackup(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
        await importLocalBackup(file);
        await Promise.all([store.loadSettings(), store.loadProfiles(), store.loadJobs(), store.refreshDisplay()]);
        store.notify(`Imported backup from "${file.name}" into local IndexedDB.`, 'success');
    } catch (err) {
        store.notify(`Backup import failed: ${err.message}`, 'error', 6000);
    }
}

async function syncData() {
    syncing.value = true;
    try {
        await store.manualSyncFromExtension(syncOpts);
    } finally {
        syncing.value = false;
    }
}

const blacklistSearch = ref('');
const newBlacklistUrl = ref('');

const filteredBlacklist = computed(() => {
    const q = blacklistSearch.value.trim().toLowerCase();
    if (!q) return store.blacklist;
    return store.blacklist.filter((b) => `${b.url || ''} ${b.title || ''}`.toLowerCase().includes(q));
});

async function onSpeedPresetChange(preset) {
    await store.updateSetting('autoapply_speed_preset', preset);
    const vals = SPEED_PRESET_TIMINGS[preset];
    if (vals) {
        await store.updateSetting('autoapply_field_delay_ms', vals.fieldDelayMs);
        await store.updateSetting('autoapply_pre_submit_delay_ms', vals.preSubmitDelayMs);
        await store.updateSetting('autoapply_next_vacancy_delay_ms', vals.nextVacancyDelayMs);
        await store.updateSetting('autoapply_page_timeout_ms', vals.pageTimeoutMs);
    }
    store.notify(`AutoApply speed preset set to ${preset}.`, 'success');
}

async function onTimingNumberChange(key, raw, min, max) {
    const n = Math.round(Number(raw));
    if (!Number.isInteger(n) || n < min || n > max) {
        store.notify(`Value must be an integer between ${min} and ${max}.`, 'error');
        return;
    }
    await store.updateSetting('autoapply_speed_preset', 'custom');
    await store.updateSetting(key, n);
}

async function addManualBlacklist() {
    const url = newBlacklistUrl.value.trim();
    if (!isSafeHttpUrl(url)) {
        store.notify('Enter a valid http(s) URL to blacklist.', 'error');
        return;
    }
    let host = null;
    try { host = new URL(url).hostname; } catch {}
    const added = await store.addBlacklistUrls([{ url, source_host: host }]);
    newBlacklistUrl.value = '';
    store.notify(added ? 'URL added to exact blacklist.' : 'URL is already blacklisted.', 'info');
}

async function clearBlacklist() {
    if (!confirm(`Unblock all ${store.blacklist.length} blacklisted URLs?`)) return;
    await store.clearAllBlacklist();
    store.notify('Vacancy blacklist cleared.', 'info');
}

async function clearDraftsFromSettings() {
    if (!confirm('Delete all Draft applications for the active profile?')) return;
    const includeLetters = confirm('Also delete saved draft cover letters linked exclusively to those drafts?');
    const profId = store.activeProfile?.profile_id || store.activeProfileId || null;
    const res = await store.clearDrafts({ profileId: profId, deleteDraftCoverLetters: includeLetters });
    store.notify(`Cleared ${res?.deletedApplications ?? 0} draft application(s).`, 'info');
}

async function clearStored() {
    const skipped = await store.clearVacancies();
    store.notify(
        skipped ? `Cleared un-applied vacancies; ${skipped} kept due to linked applications.` : 'All stored vacancies cleared.',
        'info'
    );
}
</script>
