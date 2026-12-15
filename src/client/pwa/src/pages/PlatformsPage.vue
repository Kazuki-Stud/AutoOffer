<template>
    <div class="pwa-view">
        <div class="pwa-card">
            <div class="card-header-bar">
                <div>
                    <h2>Job Platforms &amp; Whitelist Registry</h2>
                    <span class="status-msg">{{ store.sourceTagLabel }}</span>
                </div>
                <div class="header-actions">
                    <span class="tag-status">{{ store.platforms.length }} platforms</span>
                    <button type="button" class="primary-btn" :disabled="syncing" @click="syncRegistry">
                        {{ syncing ? 'Syncing...' : 'Sync Registry from Server' }}
                    </button>
                </div>
            </div>

            <div class="platforms-summary-grid">
                <div v-for="p in store.platforms" :key="p.id" class="platform-summary-card">
                    <div class="platform-summary-head">
                        <strong>{{ p.name }}</strong>
                        <span class="ao-pill" :data-status="p.permission_status === 'granted' ? 'complete' : 'basic'">
                            {{ p.permission_status || 'none' }}
                        </span>
                    </div>
                    <div class="job-row-meta">{{ p.code }} · {{ p.url }}</div>
                    <div class="job-row-meta">
                        Active selectors: {{ selectorCountForPlatform(p.id) }}
                    </div>
                </div>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <div>
                    <h2>Stored Website &amp; Form Selectors</h2>
                    <span class="status-msg">Inspect, edit, roll back, or share CSS/XPath selectors stored locally</span>
                </div>
                <span class="tag-status">{{ filteredSelectors.length }} selector{{ filteredSelectors.length === 1 ? '' : 's' }}</span>
            </div>

            <div class="filters-grid">
                <div class="filter-field">
                    <label for="sel-filter-platform">Platform</label>
                    <select id="sel-filter-platform" v-model="platformFilter" class="form-select">
                        <option value="">All Platforms</option>
                        <option v-for="p in store.platforms" :key="p.id" :value="p.id">{{ p.name || p.code }}</option>
                    </select>
                </div>
                <div class="filter-field">
                    <label for="sel-filter-task">Task</label>
                    <select id="sel-filter-task" v-model="taskFilter" class="form-select">
                        <option value="">All Tasks</option>
                        <option v-for="t in store.selectorTasks" :key="t.id" :value="t.id">{{ t.name || t.code }}</option>
                    </select>
                </div>
                <div class="filter-field">
                    <label for="sel-filter-source">Source</label>
                    <select id="sel-filter-source" v-model="sourceFilter" class="form-select">
                        <option value="">All Sources</option>
                        <option value="registry">registry</option>
                        <option value="seed">seed</option>
                        <option value="heuristic">heuristic</option>
                        <option value="manual">manual</option>
                    </select>
                </div>
                <div class="filter-field">
                    <label for="sel-filter-search">Search Selector / URL</label>
                    <input
                        id="sel-filter-search"
                        v-model="searchQuery"
                        type="text"
                        placeholder="e.g. jcs-JobTitle, form_email..."
                    />
                </div>
            </div>

            <div v-if="!filteredSelectors.length" class="empty-state ao-section-spaced">
                <h3>No Selectors Match Filters</h3>
                <p>Adjust filters above or click Sync Registry from Server to fetch approved selectors.</p>
            </div>

            <div v-else class="selectors-explorer-list ao-section-spaced">
                <article v-for="row in filteredSelectors" :key="row.id" class="selector-explorer-card">
                    <div class="selector-explorer-head">
                        <div class="ai-history-badges">
                            <strong>{{ platformLabel(row.platform_id) }}</strong>
                            <span class="vacancy-meta-pill">{{ taskLabel(row.task_id) }}</span>
                            <span class="vacancy-meta-pill">{{ elementLabel(row.element_type_id) }}</span>
                            <span class="vacancy-source-badge">{{ row.selector_kind }} · v{{ row.version }} · {{ row.source }}</span>
                            <span v-if="row.is_active" class="ao-pill" data-status="complete">active</span>
                            <span v-else class="ao-pill" data-status="basic">inactive</span>
                        </div>
                        <span class="vacancy-date">
                            Failures: {{ row.validation_failures || 0 }} · {{ formatDateTime(row.updated_at) }}
                        </span>
                    </div>

                    <div v-if="row.url_pattern" class="job-row-meta">URL Pattern: <code>{{ row.url_pattern }}</code></div>

                    <div v-if="editingId === row.id" class="selector-edit-row">
                        <input
                            v-model="editingValue"
                            type="text"
                            class="inline-notes-input"
                            aria-label="Edit selector string"
                        />
                        <button type="button" class="primary-btn btn-xs" @click="saveEdit(row.id)">Save</button>
                        <button type="button" class="secondary-btn btn-xs" @click="cancelEdit">Cancel</button>
                    </div>
                    <div v-else class="selector-code-box">
                        <code>{{ row.selector_string }}</code>
                    </div>

                    <div v-if="row.previous_selector_string" class="job-row-meta">
                        Previous (v{{ row.previous_version ?? '?' }}): <code>{{ row.previous_selector_string }}</code>
                    </div>

                    <div class="selector-explorer-actions">
                        <button
                            v-if="editingId !== row.id"
                            type="button"
                            class="secondary-btn btn-xs"
                            @click="startEdit(row)"
                        >
                            Edit Selector
                        </button>
                        <button
                            v-if="row.previous_selector_string"
                            type="button"
                            class="secondary-btn btn-xs"
                            @click="doRollback(row.id)"
                        >
                            Rollback to Previous
                        </button>
                        <button
                            type="button"
                            class="secondary-btn btn-xs"
                            :disabled="sharingId === row.id"
                            @click="doShare(row)"
                        >
                            {{ sharingId === row.id ? 'Submitting...' : 'Share to Community Review' }}
                        </button>
                    </div>
                </article>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';
import { formatDateTime } from '../utils/helpers.js';

const store = useAppStore();
const platformFilter = ref('');
const taskFilter = ref('');
const sourceFilter = ref('');
const searchQuery = ref('');
const syncing = ref(false);
const editingId = ref(null);
const editingValue = ref('');
const sharingId = ref(null);

const platformById = computed(() => new Map(store.platforms.map((p) => [p.id, p])));
const taskById = computed(() => new Map(store.selectorTasks.map((t) => [t.id, t])));
const elementById = computed(() => new Map(store.selectorElementTypes.map((e) => [e.id, e])));

function platformLabel(id) {
    const p = platformById.value.get(id);
    return p ? p.name || p.code : 'Unknown Platform';
}

function taskLabel(id) {
    const t = taskById.value.get(id);
    return t ? t.name || t.code : 'Unknown Task';
}

function elementLabel(id) {
    const e = elementById.value.get(id);
    return e ? e.name || e.code : 'Unknown Element';
}

function selectorCountForPlatform(platformId) {
    return store.selectors.filter((s) => s.platform_id === platformId && s.is_active).length;
}

const filteredSelectors = computed(() => {
    const q = searchQuery.value.trim().toLowerCase();
    return [...store.selectors]
        .filter((s) => {
            if (platformFilter.value && s.platform_id !== platformFilter.value) return false;
            if (taskFilter.value && s.task_id !== taskFilter.value) return false;
            if (sourceFilter.value && s.source !== sourceFilter.value) return false;
            if (!q) return true;
            const hay = `${s.selector_string || ''} ${s.url_pattern || ''} ${platformLabel(s.platform_id)} ${elementLabel(s.element_type_id)}`.toLowerCase();
            return hay.includes(q);
        })
        .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
});

function startEdit(row) {
    editingId.value = row.id;
    editingValue.value = row.selector_string || '';
}

function cancelEdit() {
    editingId.value = null;
    editingValue.value = '';
}

async function saveEdit(id) {
    try {
        await store.saveSelectorEntry(id, editingValue.value);
        cancelEdit();
        store.notify('Selector updated locally (previous version saved for rollback).', 'success');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

async function doRollback(id) {
    try {
        const ok = await store.rollbackSelectorEntry(id);
        store.notify(ok ? 'Rolled back selector to previous version.' : 'No previous selector version available.', ok ? 'info' : 'warning');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

async function doShare(row) {
    sharingId.value = row.id;
    try {
        await store.shareSelectorEntry(row);
        store.notify('Selector submitted to backend community review queue.', 'success');
    } catch (err) {
        logger.error('PlatformsPage.doShare', err);
        store.notify(`Could not submit selector: ${err.message}`, 'error', 6000);
    } finally {
        sharingId.value = null;
    }
}

async function syncRegistry() {
    syncing.value = true;
    try {
        const res = await store.syncRegistryFromServer();
        store.notify(`Whitelist synced; ${res?.selectorsApplied ?? 0} selector update(s) applied.`, 'success');
    } catch (err) {
        logger.error('PlatformsPage.syncRegistry', err);
        store.notify(`Registry sync failed: ${err.message}`, 'error', 6000);
    } finally {
        syncing.value = false;
    }
}

onMounted(() => {
    store.loadPlatforms();
    store.loadSelectors();
});
</script>
