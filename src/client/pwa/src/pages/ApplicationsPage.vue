<template>
    <div class="pwa-view">
        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Application Lifecycle Tracker</h2>
                <div v-if="draftCount > 0" class="header-actions">
                    <button
                        type="button"
                        class="clear-button btn-xs"
                        @click="openClearDraftsModal"
                    >
                        Clear Drafts ({{ draftCount }})
                    </button>
                </div>
            </div>
            <div class="view-controls-bar ao-section-spaced">
                <div class="search-input-wrap">
                    <input v-model="searchQuery" type="text" aria-label="Filter applications" placeholder="Filter by company, role, resume or notes..." autocomplete="off" />
                    <svg class="search-input-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                        <circle cx="11" cy="11" r="8" />
                        <path d="m21 21-4.35-4.35" />
                    </svg>
                </div>
                <select v-model="statusFilter" class="form-select ao-select-compact" aria-label="Filter applications by status">
                    <option value="">All Statuses</option>
                    <option v-for="st in APPLICATION_STATUSES" :key="st" :value="st">{{ st }}</option>
                </select>
            </div>
            <div v-if="store.loading && !rows.length" class="ao-skeleton ao-section-spaced"></div>
<div v-else-if="!rows.length" class="empty-state">
                <h3>No Applications Tracked Yet</h3>
                <p>Change a vacancy status in the Vacancies tab or submit via Review &amp; Apply to start tracking your pipeline.</p>
            </div>
            <div v-else class="applications-table-wrap ao-section-spaced">
                <table class="applications-table">
                    <thead>
                        <tr>
                            <th>Company</th>
                            <th>Role / Position</th>
                            <th>Applied</th>
                            <th>Resume Variant</th>
                            <th>Match Score</th>
                            <th>Status</th>
                            <th>Notes</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="row in rows" :key="row.app.id">
                            <td data-label="Company">{{ row.companyName }}</td>
                            <td data-label="Role">
                                <div v-if="row.vac" class="app-role-cell">
                                    <button type="button" class="app-role-link" @click="openVacancyDetail(row.vac)">
                                        {{ row.roleName }}
                                    </button>
                                    <router-link :to="`/apply/${row.vac.id}`" class="secondary-btn btn-xs ao-nav-link">
                                        Review &amp; Apply
                                    </router-link>
                                </div>
                                <span v-else>{{ row.roleName }}</span>
                            </td>
                            <td data-label="Applied">{{ formatDateTime(row.app.applied_at) }}</td>
                            <td data-label="Resume">{{ row.resumeTitle }}</td>
                            <td data-label="Match Score">
                                <span class="ao-pill" :data-status="row.app.match_score != null && row.app.match_score >= 70 ? 'complete' : 'basic'">
                                    {{ row.app.match_score != null ? `${row.app.match_score}%` : '—' }}
                                </span>
                            </td>
                            <td data-label="Status">
                                <select
                                    class="form-select"
                                    :value="row.app.status"
                                    aria-label="Update status"
                                    @change="store.updateApplicationStatusAndNotes(row.app.id, { status: $event.target.value })"
                                >
                                    <option v-for="st in APPLICATION_STATUSES" :key="st" :value="st">{{ st }}</option>
                                </select>
                            </td>
                            <td data-label="Notes">
                                <input
                                    type="text"
                                    class="inline-notes-input"
                                    placeholder="Add follow-up note..."
                                    :value="row.app.notes || ''"
                                    @change="store.updateApplicationStatusAndNotes(row.app.id, { notes: $event.target.value.trim() || null })"
                                />
                            </td>
                            <td data-label="Actions">
                                <button
                                    type="button"
                                    class="vacancy-icon-btn vacancy-icon-btn--danger"
                                    :aria-label="`Delete application for ${row.roleName}`"
                                    title="Delete application"
                                    @click="confirmDeleteApplication(row)"
                                >
                                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        <polyline points="3 6 5 6 21 6" />
                                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                        <line x1="10" y1="11" x2="10" y2="17" />
                                        <line x1="14" y1="11" x2="14" y2="17" />
                                    </svg>
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <div
            v-if="clearDraftsModalOpen"
            class="ao-overlay-modal"
            open
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-drafts-title"
            @mousedown.self="clearDraftsModalOpen = false"
        >
            <div class="ao-modal-card" tabindex="-1">
                <div class="ao-modal-header">
                    <h2 id="clear-drafts-title" class="ao-modal-title">Clear {{ draftCount }} Draft Application(s)</h2>
                    <button class="ao-modal-close" type="button" aria-label="Close" @click="clearDraftsModalOpen = false">&times;</button>
                </div>
                <div class="ai-modal-body">
                    <p>This removes all Draft application rows for the active profile. Submitted applications (Applied, Screening, Interview, Offered, Rejected) are untouched.</p>
                    <label class="inline-check">
                        <input v-model="deleteDraftCoverLetters" type="checkbox" />
                        <span>Also delete saved draft cover letters not used by other applications</span>
                    </label>
                </div>
                <div class="ao-modal-footer">
                    <button type="button" class="secondary-btn" @click="clearDraftsModalOpen = false">Cancel</button>
                    <button type="button" class="primary-btn" :disabled="clearingDrafts" @click="executeClearDrafts">
                        {{ clearingDrafts ? 'Clearing...' : 'Clear Drafts' }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { APPLICATION_STATUSES } from '../models/constants.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';
import { formatDateTime } from '../utils/helpers.js';

const store = useAppStore();
const router = useRouter();
const searchQuery = ref('');
const statusFilter = ref('');
const clearDraftsModalOpen = ref(false);
const deleteDraftCoverLetters = ref(false);
const clearingDrafts = ref(false);

const draftCount = computed(() => {
    const activeProfId = store.activeProfile?.profile_id || store.activeProfileId;
    return store.allApplications.filter(
        (a) => a.status === 'Draft' && (!activeProfId || a.profile_id === activeProfId)
    ).length;
});

function openClearDraftsModal() {
    deleteDraftCoverLetters.value = false;
    clearDraftsModalOpen.value = true;
}

async function executeClearDrafts() {
    clearingDrafts.value = true;
    try {
        const activeProfId = store.activeProfile?.profile_id || store.activeProfileId || null;
        const res = await store.clearDrafts({
            profileId: activeProfId,
            deleteDraftCoverLetters: deleteDraftCoverLetters.value,
        });
        clearDraftsModalOpen.value = false;
        const clPart = res?.deletedCoverLetters ? ` and ${res.deletedCoverLetters} draft cover letter(s)` : '';
        store.notify(`Cleared ${res?.deletedApplications ?? 0} draft application(s)${clPart}.`, 'info');
    } catch (err) {
        logger.error('ApplicationsPage.executeClearDrafts', err);
        store.notify(err.message, 'error');
    } finally {
        clearingDrafts.value = false;
    }
}

async function confirmDeleteApplication(row) {
    const label = `${row.roleName} (${row.app.status})`;
    const extra = row.app.status !== 'Draft' ? '\n\nWarning: This application is not a Draft.' : '';
    if (!confirm(`Remove application "${label}" from your tracker?${extra}`)) return;
    try {
        await store.removeApplication(row.app.id);
        store.notify('Application removed.', 'info');
    } catch (err) {
        logger.error('ApplicationsPage.confirmDeleteApplication', err);
        store.notify(err.message, 'error');
    }
}

function openVacancyDetail(vac) {
    if (vac?.id && router) {
        router.push(`/vacancies/${vac.id}`);
    }
}

const rows = computed(() => {
    const vacById = new Map(store.vacancies.map((v) => [v.id, v]));
    const q = searchQuery.value.trim().toLowerCase();

    return store.allApplications
        .map((app) => {
            const vac = vacById.get(app.vacancy_id) || null;
            const company = vac ? store.resolveCompanyLabel(vac) : null;
            const companyName = company || (vac ? store.resolveSourceLabel(vac) : '—');
            const roleName = vac?.full_position_name || 'Untitled Vacancy';
            const resumeTitle = app.resume_id ? store.resumesMap.get(app.resume_id)?.title || '—' : '—';
            return { app, vac, companyName, roleName, resumeTitle };
        })
        .filter((row) => {
            if (statusFilter.value && row.app.status !== statusFilter.value) return false;
            if (!q) return true;
            return `${row.companyName} ${row.roleName} ${row.resumeTitle} ${row.app.notes || ''}`.toLowerCase().includes(q);
        });
});
</script>
