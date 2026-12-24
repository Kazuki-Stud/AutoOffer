<template>
    <div class="pwa-view">
        <div class="pwa-card">
            <div class="card-header-bar">
                <div>
                    <h2>Registry Administrator Moderation Console</h2>
                    <span class="status-msg">Backend: {{ apiBase }} · Admin JWT kept strictly in sessionStorage</span>
                </div>
                <div v-if="adminToken" class="header-actions">
                    <span class="tag-status">Signed in: {{ adminUsername }}</span>
                    <button type="button" class="secondary-btn btn-xs" @click="showChangePw = !showChangePw">
                        Change Password
                    </button>
                    <button
                        type="button"
                        class="vacancy-icon-btn"
                        aria-label="Refresh All"
                        title="Refresh All"
                        @click="refreshAllAdminData"
                    >
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <polyline points="23 4 23 10 17 10" />
                            <polyline points="1 20 1 14 7 14" />
                            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                        </svg>
                    </button>
                    <button type="button" class="clear-button btn-xs" @click="logout">Sign Out</button>
                </div>
            </div>

            <form v-if="!adminToken" class="profile-grid" @submit.prevent="login">
                <div class="form-field">
                    <label for="admin-username">Admin Username</label>
                    <input id="admin-username" v-model="loginForm.username" type="text" autocomplete="username" required />
                </div>
                <div class="form-field">
                    <label for="admin-password">Admin Password</label>
                    <input id="admin-password" v-model="loginForm.password" type="password" autocomplete="current-password" required />
                </div>
                <div class="form-field full-width">
                    <div class="ai-letter-actions">
                        <button type="submit" class="primary-btn" :disabled="loggingIn">
                            {{ loggingIn ? 'Signing in...' : 'Sign In as Admin' }}
                        </button>
                        <span v-if="authError" class="status-msg">{{ authError }}</span>
                    </div>
                </div>
            </form>

            <div v-else>
                <form v-if="showChangePw" class="upload-panel ao-section-spaced" @submit.prevent="changePassword">
                    <strong>Update Admin Password</strong>
                    <div class="profile-grid">
                        <div class="form-field">
                            <label for="admin-cur-pw">Current Password</label>
                            <input id="admin-cur-pw" v-model="pwForm.currentPassword" type="password" autocomplete="current-password" required />
                        </div>
                        <div class="form-field">
                            <label for="admin-new-pw">New Password (min 10 chars)</label>
                            <input id="admin-new-pw" v-model="pwForm.newPassword" type="password" autocomplete="new-password" minlength="10" required />
                        </div>
                    </div>
                    <div class="ai-letter-actions">
                        <button type="submit" class="primary-btn btn-xs">Save New Password</button>
                        <button type="button" class="secondary-btn btn-xs" @click="showChangePw = false">Cancel</button>
                    </div>
                </form>

                <div class="quick-pills-row" role="tablist" aria-label="Admin moderation sections">
                    <button
                        v-for="tab in ADMIN_TABS"
                        :key="tab.id"
                        type="button"
                        role="tab"
                        :aria-selected="activeTab === tab.id ? 'true' : 'false'"
                        class="filter-pill"
                        :class="{ active: activeTab === tab.id }"
                        @click="activeTab = tab.id"
                    >
                        {{ tab.label }}
                    </button>
                </div>
            </div>
        </div>

        <template v-if="adminToken">
            <div v-if="activeTab === 'platforms'" class="pwa-card">
                <div class="card-header-bar">
                    <h2>Platform Whitelist &amp; Collection Permissions</h2>
                    <span class="tag-status">{{ platforms.length }} platforms</span>
                </div>

                <form class="upload-panel" @submit.prevent="createPlatform">
                    <strong>Register New Job Board / ATS Domain</strong>
                    <div class="profile-grid">
                        <div class="form-field">
                            <label for="new-plat-name">Platform Name *</label>
                            <input id="new-plat-name" v-model="newPlatform.name" type="text" placeholder="e.g. Demo Board" required />
                        </div>
                        <div class="form-field">
                            <label for="new-plat-code">Domain Code *</label>
                            <input id="new-plat-code" v-model="newPlatform.code" type="text" placeholder="e.g. demo-board.test" required />
                        </div>
                        <div class="form-field">
                            <label for="new-plat-url">Base URL *</label>
                            <input id="new-plat-url" v-model="newPlatform.url" type="url" placeholder="https://demo-board.test" required />
                        </div>
                        <div class="form-field">
                            <label for="new-plat-status">Initial Permission</label>
                            <select id="new-plat-status" v-model="newPlatform.permissionStatus" class="form-select">
                                <option value="none">none</option>
                                <option value="pending">pending</option>
                                <option value="granted">granted</option>
                            </select>
                        </div>
                        <div v-if="newPlatform.permissionStatus === 'granted'" class="form-field full-width">
                            <label for="new-plat-ref">Written Permission Reference *</label>
                            <input id="new-plat-ref" v-model="newPlatform.permissionReference" type="text" placeholder="Written permission #2026-11" required />
                        </div>
                    </div>
                    <div class="ai-letter-actions">
                        <button type="submit" class="primary-btn btn-xs" :disabled="creatingPlatform" aria-label="Register Platform">
                            {{ creatingPlatform ? 'Registering...' : 'Register' }}
                        </button>
                    </div>
                </form>

                <div class="jobs-list ao-section-spaced">
                    <div v-for="p in platforms" :key="p.id" class="aa-batch-card">
                        <div class="job-row-card" style="border: none; padding: 0; background: transparent;">
                            <div>
                                <strong>{{ p.name }}</strong>
                                <span class="ao-pill" :data-status="p.permissionStatus === 'granted' ? 'complete' : 'basic'" style="margin-left: 8px;">
                                    {{ p.permissionStatus }}
                                </span>
                                <div class="job-row-meta">
                                    {{ p.code }} · {{ p.url }}
                                    <span v-if="p.permissionReference"> · Ref: {{ p.permissionReference }}</span>
                                </div>
                            </div>
                            <div class="aa-unknown-map-actions">
                                <input
                                    v-model="permissionRefs[p.id]"
                                    type="text"
                                    class="inline-notes-input"
                                    aria-label="Permission reference"
                                    placeholder="Written permission reference..."
                                />
                                <button
                                    type="button"
                                    class="primary-btn btn-xs"
                                    @click="updatePermission(p, 'granted')"
                                >
                                    Grant
                                </button>
                                <button
                                    v-if="p.permissionStatus === 'granted'"
                                    type="button"
                                    class="clear-button btn-xs"
                                    @click="updatePermission(p, 'none')"
                                >
                                    Revoke &amp; Purge Text
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div v-if="activeTab === 'selectors'" class="pwa-card">
                <div class="card-header-bar">
                    <h2>Pending Selector Proposals</h2>
                    <span class="tag-status">{{ selectorQueue.length }} pending</span>
                </div>
                <div v-if="!selectorQueue.length" class="empty-state">
                    <h3>Queue is Empty</h3>
                    <p>No pending community selector proposals awaiting review.</p>
                </div>
                <div v-else class="jobs-list">
                    <div v-for="item in selectorQueue" :key="item.id" class="aa-batch-card">
                        <div class="selector-explorer-head">
                            <div class="ai-history-badges">
                                <strong>{{ item.platformCode }}</strong>
                                <span class="vacancy-meta-pill">{{ item.taskCode }}</span>
                                <span class="vacancy-meta-pill">{{ item.elementTypeCode }}</span>
                                <span class="vacancy-source-badge">{{ item.selectorKind }} · v{{ item.version }}</span>
                            </div>
                            <span class="vacancy-date">{{ formatDateTime(item.createdAt) }}</span>
                        </div>
                        <div class="diff-viewer">
                            <div class="diff-line diff-line--removed">
                                <span class="diff-sign">-</span>
                                <span>Active: {{ item.activeSelectorString || '(none)' }}</span>
                            </div>
                            <div class="diff-line diff-line--added">
                                <span class="diff-sign">+</span>
                                <span>Proposed: {{ item.proposedSelectorString }}</span>
                            </div>
                        </div>
                        <div class="aa-unknown-map-actions">
                            <input
                                v-model="reviewComments[item.id]"
                                type="text"
                                class="inline-notes-input"
                                aria-label="Review comment"
                                placeholder="Optional review comment..."
                            />
                            <button type="button" class="primary-btn btn-xs" @click="reviewSelector(item.id, 'approve')">
                                Approve
                            </button>
                            <button type="button" class="clear-button btn-xs" @click="reviewSelector(item.id, 'reject')">
                                Reject
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div v-if="activeTab === 'removals'" class="pwa-card">
                <div class="card-header-bar">
                    <h2>GDPR Art. 17 Removal Requests</h2>
                    <select v-model="removalStatusFilter" class="form-select ao-select-compact" aria-label="Filter removal requests" @change="loadRemovalRequests">
                        <option value="open">Open</option>
                        <option value="done">Done</option>
                        <option value="rejected">Rejected</option>
                    </select>
                </div>
                <div v-if="!removalRequests.length" class="empty-state">
                    <h3>No {{ removalStatusFilter }} Removal Requests</h3>
                    <p>No anonymous GDPR takedown tickets found for this status.</p>
                </div>
                <div v-else class="jobs-list">
                    <div v-for="req in removalRequests" :key="req.id" class="aa-batch-card">
                        <div class="job-row-card" style="border: none; padding: 0; background: transparent;">
                            <div>
                                <div class="blacklist-url">{{ req.targetUrl }}</div>
                                <div class="job-row-meta">
                                    Status: {{ req.status }} · Created {{ formatDateTime(req.createdAt) }}
                                    <span v-if="req.note"> · Note: {{ req.note }}</span>
                                </div>
                            </div>
                            <div v-if="req.status === 'open'" class="job-row-actions">
                                <button type="button" class="primary-btn btn-xs" aria-label="Approve and delete vacancy" @click="processRemoval(req.id, 'done')">
                                    Approve
                                </button>
                                <button type="button" class="clear-button btn-xs" @click="processRemoval(req.id, 'rejected')">
                                    Reject
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div v-if="activeTab === 'ops'" class="pwa-card">
                <div class="card-header-bar">
                    <h2>Verification, Markdown RAG &amp; ClickHouse ETL</h2>
                </div>

                <div class="profile-grid">
                    <div class="form-field">
                        <label for="verify-target">Entity Type to Verify</label>
                        <select id="verify-target" v-model="verifyForm.target" class="form-select">
                            <option value="companies">Company</option>
                            <option value="positions">Position</option>
                            <option value="skills">Skill</option>
                            <option value="vacancies">Vacancy</option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="verify-id">Entity UUID</label>
                        <input id="verify-id" v-model="verifyForm.id" type="text" placeholder="UUID..." />
                    </div>
                </div>
                <div class="profile-actions-bar">
                    <button type="button" class="primary-btn btn-xs" aria-label="Mark Verified" @click="verifyEntity">Verify</button>
                    <button type="button" class="secondary-btn btn-xs" aria-label="Re-index Markdown RAG KB" @click="reindexKb">Re-index KB</button>
                    <button
                        type="button"
                        class="vacancy-icon-btn"
                        aria-label="Refresh Global AI Analytics"
                        title="Refresh Global AI Analytics"
                        @click="loadGlobalAiAnalytics"
                    >
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <polyline points="23 4 23 10 17 10" />
                            <polyline points="1 20 1 14 7 14" />
                            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                        </svg>
                    </button>
                    <button type="button" class="secondary-btn btn-xs" aria-label="Run ClickHouse ETL" @click="triggerEtl">Run ETL</button>
                    <button type="button" class="secondary-btn btn-xs" aria-label="Rebuild Skill Mart" @click="rebuildMart">Rebuild Mart</button>
                </div>

                <div v-if="kbSummary" class="consent-box ao-section-spaced">
                    RAG KB Reindex: scanned {{ kbSummary.filesScanned }} files, updated {{ kbSummary.documentsUpdated }} documents, wrote {{ kbSummary.chunksWritten }} chunks.
                </div>

                <div v-if="globalAiAnalytics" class="metrics-grid ao-section-spaced">
                    <div class="metric-box">
                        <span class="metric-label">Total AI Calls</span>
                        <span class="metric-value">{{ globalAiAnalytics.totalCalls }}</span>
                    </div>
                    <div class="metric-box">
                        <span class="metric-label">Avg Latency</span>
                        <span class="metric-value">{{ Math.round(globalAiAnalytics.averageLatencyMs) }} ms</span>
                    </div>
                    <div class="metric-box">
                        <span class="metric-label">Est. Cost (USD)</span>
                        <span class="metric-value">${{ Number(globalAiAnalytics.totalEstimatedCostUsd || 0).toFixed(4) }}</span>
                    </div>
                </div>
            </div>
        </template>
    </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { requestJson } from '../services/httpClient.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';
import { formatDateTime } from '../utils/helpers.js';

const SESSION_JWT_KEY = 'ao_admin_jwt';
const SESSION_USER_KEY = 'ao_admin_username';

const ADMIN_TABS = [
    { id: 'platforms', label: 'Whitelist & Platforms' },
    { id: 'selectors', label: 'Selector Queue' },
    { id: 'removals', label: 'GDPR Removals' },
    { id: 'ops', label: 'Verification, AI & ETL' },
];

const store = useAppStore();
const adminToken = ref(sessionStorage.getItem(SESSION_JWT_KEY) || '');
const adminUsername = ref(sessionStorage.getItem(SESSION_USER_KEY) || '');
const activeTab = ref('platforms');
const loggingIn = ref(false);
const authError = ref('');
const showChangePw = ref(false);
const creatingPlatform = ref(false);

const loginForm = reactive({ username: '', password: '' });
const pwForm = reactive({ currentPassword: '', newPassword: '' });
const newPlatform = reactive({
    name: '',
    code: '',
    url: '',
    permissionStatus: 'none',
    permissionReference: '',
});

const platforms = ref([]);
const selectorQueue = ref([]);
const removalRequests = ref([]);
const removalStatusFilter = ref('open');
const permissionRefs = reactive({});
const reviewComments = reactive({});
const verifyForm = reactive({ target: 'vacancies', id: '' });
const kbSummary = ref(null);
const globalAiAnalytics = ref(null);

const apiBase = computed(() => (store.settings.server_base_url || 'http://localhost:8080').replace(/\/+$/, ''));

function adminHeaders() {
    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken.value}`,
    };
}

async function adminFetch(path, options = {}) {
    try {
        return await requestJson(
            `${apiBase.value}${path}`,
            {
                ...options,
                headers: {
                    ...adminHeaders(),
                    ...(options.headers || {}),
                },
            },
            { timeoutMs: 8000, notifyOnError: false }
        );
    } catch (err) {
        if (err?.status === 401 || err?.status === 403) {
            logout();
            authError.value = 'Admin session expired or unauthorized. Please sign in again.';
        }
        throw err;
    }
}

async function login() {
    authError.value = '';
    loggingIn.value = true;
    try {
        const res = await requestJson(
            `${apiBase.value}/api/admin/auth/login`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username: loginForm.username.trim(),
                    password: loginForm.password,
                }),
            },
            { timeoutMs: 6000, notifyOnError: false }
        );
        adminToken.value = res.token;
        adminUsername.value = res.username || loginForm.username.trim();
        sessionStorage.setItem(SESSION_JWT_KEY, adminToken.value);
        sessionStorage.setItem(SESSION_USER_KEY, adminUsername.value);
        loginForm.password = '';
        await refreshAllAdminData();
        store.notify('Signed in as administrator.', 'success');
    } catch (err) {
        authError.value = err.message || 'Login failed.';
        store.notify(authError.value, 'error');
    } finally {
        loggingIn.value = false;
    }
}

function logout() {
    adminToken.value = '';
    adminUsername.value = '';
    sessionStorage.removeItem(SESSION_JWT_KEY);
    sessionStorage.removeItem(SESSION_USER_KEY);
}

async function changePassword() {
    try {
        await adminFetch('/api/admin/auth/change-password', {
            method: 'POST',
            body: JSON.stringify({
                currentPassword: pwForm.currentPassword,
                newPassword: pwForm.newPassword,
            }),
        });
        pwForm.currentPassword = '';
        pwForm.newPassword = '';
        showChangePw.value = false;
        store.notify('Admin password updated.', 'success');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

async function loadPlatforms() {
    try {
        platforms.value = (await adminFetch('/api/admin/platforms')) || [];
    } catch {
        const boot = await requestJson(`${apiBase.value}/api/dictionaries/bootstrap`, {}, { timeoutMs: 5000, notifyOnError: false }).catch(() => null);
        platforms.value = boot?.platforms || [];
    }
}

async function createPlatform() {
    creatingPlatform.value = true;
    try {
        await adminFetch('/api/admin/platforms', {
            method: 'POST',
            body: JSON.stringify({
                name: newPlatform.name.trim(),
                code: newPlatform.code.trim().toLowerCase(),
                url: newPlatform.url.trim(),
                permissionStatus: newPlatform.permissionStatus,
                permissionReference: newPlatform.permissionReference.trim() || null,
            }),
        });
        newPlatform.name = '';
        newPlatform.code = '';
        newPlatform.url = '';
        newPlatform.permissionStatus = 'none';
        newPlatform.permissionReference = '';
        await loadPlatforms();
        store.notify('Platform registered.', 'success');
    } catch (err) {
        store.notify(err.message, 'error', 6000);
    } finally {
        creatingPlatform.value = false;
    }
}

async function updatePermission(platform, nextStatus) {
    const refText = (permissionRefs[platform.id] || '').trim();
    if (nextStatus === 'granted' && !refText) {
        store.notify('Enter a written permission reference before granting permission.', 'warning');
        return;
    }
    if (
        nextStatus !== 'granted' &&
        platform.permissionStatus === 'granted' &&
        !confirm(`Revoking permission for "${platform.name}" triggers PostgreSQL to purge all stored full-text vacancy descriptions for ${platform.code}. Continue?`)
    ) {
        return;
    }
    try {
        await adminFetch(`/api/admin/platforms/${encodeURIComponent(platform.id)}/permission`, {
            method: 'PATCH',
            body: JSON.stringify({
                permissionStatus: nextStatus,
                permissionReference: refText || null,
            }),
        });
        await loadPlatforms();
        store.notify(`Updated ${platform.code} permission to ${nextStatus}.`, 'success');
    } catch (err) {
        store.notify(err.message, 'error', 6000);
    }
}

async function loadSelectorQueue() {
    selectorQueue.value = (await adminFetch('/api/admin/selectors/queue')) || [];
}

async function reviewSelector(id, action) {
    try {
        await adminFetch(`/api/admin/selectors/${encodeURIComponent(id)}/${action}`, {
            method: 'POST',
            body: JSON.stringify({ comment: (reviewComments[id] || '').trim() || null }),
        });
        await loadSelectorQueue();
        store.notify(`Selector ${action === 'approve' ? 'approved' : 'rejected'}.`, 'success');
    } catch (err) {
        store.notify(err.message, 'error', 6000);
    }
}

async function loadRemovalRequests() {
    removalRequests.value =
        (await adminFetch(`/api/admin/removal-requests?status=${encodeURIComponent(removalStatusFilter.value)}`)) || [];
}

async function processRemoval(id, decision) {
    try {
        await adminFetch(`/api/admin/removal-requests/${encodeURIComponent(id)}/process`, {
            method: 'POST',
            body: JSON.stringify({ decision }),
        });
        await loadRemovalRequests();
        store.notify(`Removal request marked as ${decision}.`, 'success');
    } catch (err) {
        store.notify(err.message, 'error', 6000);
    }
}

async function verifyEntity() {
    const id = verifyForm.id.trim();
    if (!id) {
        store.notify('Enter a record UUID to verify.', 'warning');
        return;
    }
    try {
        await adminFetch(`/api/admin/${verifyForm.target}/${encodeURIComponent(id)}/verify`, { method: 'POST' });
        verifyForm.id = '';
        store.notify('Record verified.', 'success');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

async function reindexKb() {
    try {
        kbSummary.value = await adminFetch('/api/admin/ai/kb/reindex', { method: 'POST' });
        store.notify('Markdown RAG KB re-indexed.', 'success');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

async function loadGlobalAiAnalytics() {
    try {
        globalAiAnalytics.value = await adminFetch('/api/admin/ai/analytics');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

async function triggerEtl() {
    try {
        const res = await adminFetch('/api/admin/etl/run', { method: 'POST' });
        store.notify(`ETL run ${res.status}: extracted ${res.extracted}, loaded ${res.loaded}.`, 'success');
    } catch (err) {
        store.notify(err.message, 'error', 6000);
    }
}

async function rebuildMart() {
    try {
        await adminFetch('/api/admin/etl/rebuild-mart', { method: 'POST' });
        store.notify('ClickHouse skill demand mart rebuilt.', 'success');
    } catch (err) {
        store.notify(err.message, 'error', 6000);
    }
}

async function refreshAllAdminData() {
    if (!adminToken.value) return;
    try {
        await Promise.allSettled([
            loadPlatforms(),
            loadSelectorQueue(),
            loadRemovalRequests(),
            loadGlobalAiAnalytics(),
        ]);
    } catch (err) {
        logger.warn('AdminPage.refreshAllAdminData', 'Partial refresh failure', err);
    }
}

onMounted(() => {
    if (adminToken.value) {
        refreshAllAdminData();
    }
});
</script>
