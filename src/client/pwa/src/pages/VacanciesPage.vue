<template>
    <div class="pwa-view">
        <div v-if="!store.isExtensionConnected" class="pwa-card">
            <span class="status-msg">
                Browser extension is not connected. Standalone local mode is active; import/export JSON or set your Extension ID in Settings.
            </span>
        </div>

        <section class="pwa-card search-engine-panel" aria-label="Search and filter vacancies">
            <div class="search-hero-row">
                <div class="search-input-wrap search-input-wrap--hero">
                    <svg class="search-input-icon-left" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                        <circle cx="11" cy="11" r="8" />
                        <path d="m21 21-4.35-4.35" />
                    </svg>
                    <input
                        v-model="filterText"
                        type="text"
                        aria-label="Search vacancies"
                        placeholder="Search job title, company, skill, or location..."
                        autocomplete="off"
                    />
                    <button
                        v-if="filterText"
                        type="button"
                        class="search-clear-btn"
                        aria-label="Clear search query"
                        @click="filterText = ''"
                    >
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                            <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                <div class="search-toolbar-actions">
                    <div class="view-mode-toggle" role="group" aria-label="Vacancies layout">
                        <button type="button" class="view-mode-btn" :class="{ active: layout === 'grid' }" @click="setLayout('grid')">Grid</button>
                        <button type="button" class="view-mode-btn" :class="{ active: layout === 'list' }" @click="setLayout('list')">List</button>
                    </div>
                    <button
                        type="button"
                        class="vacancy-icon-btn"
                        :class="{ 'is-spinning': store.loading }"
                        :disabled="store.loading"
                        aria-label="Refresh vacancies"
                        title="Refresh"
                        @click="store.refreshDisplay()"
                    >
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <polyline points="23 4 23 10 17 10" />
                            <polyline points="1 20 1 14 7 14" />
                            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                        </svg>
                    </button>
                    <button type="button" class="primary-btn" aria-label="Add Vacancy" @click="openAddVacancy">
                        + Add
                    </button>
                </div>
            </div>

            <div class="quick-pills-row" role="group" aria-label="Work format and quick filters">
                <button
                    v-for="fmt in WORK_FORMAT_OPTIONS"
                    :key="fmt.value"
                    type="button"
                    class="filter-pill"
                    :class="{ active: workFormatFilter === fmt.value }"
                    :aria-pressed="workFormatFilter === fmt.value ? 'true' : 'false'"
                    @click="toggleWorkFormat(fmt.value)"
                >
                    {{ fmt.label }}
                </button>
                <span class="filter-pills-divider" aria-hidden="true"></span>
                <button
                    type="button"
                    class="filter-pill"
                    :class="{ active: hasSalaryOnly }"
                    :aria-pressed="hasSalaryOnly ? 'true' : 'false'"
                    @click="hasSalaryOnly = !hasSalaryOnly"
                >
                    Has Salary
                </button>
                <button
                    type="button"
                    class="filter-pill"
                    :class="{ active: hasDescriptionOnly }"
                    :aria-pressed="hasDescriptionOnly ? 'true' : 'false'"
                    @click="hasDescriptionOnly = !hasDescriptionOnly"
                >
                    Full Description
                </button>
                <button
                    type="button"
                    class="filter-pill"
                    :class="{ active: showCollectedFields }"
                    :aria-pressed="showCollectedFields ? 'true' : 'false'"
                    @click="showCollectedFields = !showCollectedFields"
                >
                    Collected Fields
                </button>
                <button
                    type="button"
                    class="secondary-btn btn-xs filters-collapse-btn"
                    :aria-expanded="filtersExpanded ? 'true' : 'false'"
                    @click="filtersExpanded = !filtersExpanded"
                >
                    {{ filtersExpanded ? 'Hide Filters' : `More Filters${advancedFilterCount ? ` (${advancedFilterCount})` : ''}` }}
                </button>
            </div>

            <div v-show="filtersExpanded" class="filters-grid">
                <div class="filter-field">
                    <label for="filter-level">Experience Level</label>
                    <select id="filter-level" v-model="levelFilter" class="form-select" aria-label="Filter by experience level">
                        <option value="">All Levels</option>
                        <option v-for="lvl in LEVEL_OPTIONS" :key="lvl" :value="lvl">{{ lvl }}</option>
                    </select>
                </div>
                <div class="filter-field">
                    <label for="filter-employment">Employment Type</label>
                    <select id="filter-employment" v-model="employmentFilter" class="form-select" aria-label="Filter by employment type">
                        <option value="">All Types</option>
                        <option v-for="emp in EMPLOYMENT_OPTIONS" :key="emp" :value="emp">{{ emp }}</option>
                    </select>
                </div>
                <div class="filter-field">
                    <label for="filter-website">Website</label>
                    <select id="filter-website" v-model="sourceFilter" class="form-select" aria-label="Filter by website">
                        <option value="">All Websites</option>
                        <option v-for="s in availableSources" :key="s" :value="s">{{ s }}</option>
                    </select>
                </div>
                <div class="filter-field">
                    <label for="filter-status">Application Status</label>
                    <select id="filter-status" v-model="appStatusFilter" class="form-select" aria-label="Filter by application status">
                        <option value="">All Statuses</option>
                        <option value="none">Not Applied</option>
                        <option v-for="st in APPLICATION_STATUSES" :key="st" :value="st">{{ st }}</option>
                    </select>
                </div>
                <div class="filter-field">
                    <label for="filter-date">Date Posted</label>
                    <select id="filter-date" v-model="dateFilter" class="form-select" aria-label="Filter by post date">
                        <option value="all">Any Time</option>
                        <option value="today">Last 24 Hours</option>
                        <option value="7days">Last 7 Days</option>
                        <option value="30days">Last 30 Days</option>
                    </select>
                </div>
            </div>

            <div v-show="filtersExpanded" class="skills-filter-panel">
                <div class="filter-field">
                    <label for="filter-skill-input">Skills</label>
                    <div class="skill-input-row">
                        <div class="skill-autofill-wrap">
                            <div v-if="skillInput" class="skill-ghost-overlay" aria-hidden="true">
                                <span class="skill-ghost-typed">{{ skillInput }}</span><span v-if="ghostSuffix" class="skill-ghost-rest">{{ ghostSuffix }}</span>
                            </div>
                            <input
                                id="filter-skill-input"
                                ref="skillInputEl"
                                v-model="skillInput"
                                type="text"
                                class="skill-autofill-input"
                                :class="{ 'has-inline-hint': Boolean(suggestedSkill && !ghostSuffix) }"
                                placeholder="Type a skill (e.g. Ja → Java, or Java | Kotlin)..."
                                autocomplete="off"
                                spellcheck="false"
                                @input="skillNoMatchMsg = ''"
                                @keydown="onSkillKeydown"
                            />
                            <span v-if="suggestedSkill && !ghostSuffix" class="skill-inline-hint" aria-hidden="true">
                                → {{ suggestedSkill }}
                            </span>
                        </div>
                        <button
                            type="button"
                            class="skill-action-btn skill-action-btn--include"
                            aria-label="Include skill"
                            title="Include skill (Enter)"
                            @click="commitSkill('include')"
                        >
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
                                <path d="M12 5v14M5 12h14" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            class="skill-action-btn skill-action-btn--exclude"
                            aria-label="Exclude skill"
                            title="Exclude skill"
                            @click="commitSkill('exclude')"
                        >
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
                                <path d="M5 12h14" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            class="skill-action-btn skill-action-btn--or"
                            aria-label="Add OR separator"
                            title="Add OR (|) separator"
                            @click="insertOrSeparator"
                        >
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
                                <path d="M12 5v14" />
                            </svg>
                        </button>
                    </div>
                    <div v-if="skillNoMatchMsg" class="skill-nomatch-msg" role="status">{{ skillNoMatchMsg }}</div>
                </div>
            </div>

            <div v-if="activeFilterChips.length" class="active-filters-bar">
                <button
                    v-for="chip in activeFilterChips"
                    :key="chip.key"
                    type="button"
                    class="active-filter-chip"
                    @click="chip.clear()"
                >
                    <span>{{ chip.label }}</span>
                    <span aria-hidden="true">×</span>
                </button>
                <button type="button" class="clear-filters-link" @click="resetFilters">Clear all</button>
            </div>

            <div class="results-sort-bar">
                <div class="bulk-select-controls">
                    <span class="results-count-text">{{ countLabel }}</span>
                    <button
                        v-if="filteredVacancies.length"
                        type="button"
                        class="secondary-btn btn-xs"
                        @click="selectAllFiltered"
                    >
                        {{ allFilteredSelected ? 'Deselect Filtered' : 'Select All Filtered' }}
                    </button>
                    <button
                        v-if="filteredVacancies.length"
                        type="button"
                        class="secondary-btn btn-xs"
                        @click="invertFilteredSelection"
                    >
                        Invert Selection
                    </button>
                </div>
                <div class="sort-control">
                    <svg class="sort-control-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M3 6h18M6 12h12M10 18h4" />
                    </svg>
                    <label for="vacancies-sort" class="sort-control-label">Sort by</label>
                    <select id="vacancies-sort" v-model="sortBy" class="sort-control-select" aria-label="Sort vacancies">
                        <option value="posted_desc">Newest Posted</option>
                        <option value="updated_desc">Recently Synced</option>
                        <option value="match_desc">Highest AI Match</option>
                        <option value="salary_desc">Highest Salary</option>
                        <option value="title_asc">Title (A–Z)</option>
                        <option value="company_asc">Company (A–Z)</option>
                    </select>
                </div>
            </div>
        </section>

        <section class="content-area" aria-label="Vacancies list">
            <h2 class="sr-only">Vacancies</h2>
            <div v-if="store.loading && !store.vacancies.length" class="vacancies-grid">
                <div v-for="n in 6" :key="n" class="ao-skeleton"></div>
            </div>
            <div v-else-if="filteredVacancies.length" :class="layout === 'list' ? 'vacancies-list' : 'vacancies-grid'">
                <div v-for="item in filteredVacancies" :key="item.id" class="vacancy-item" :class="{ 'vacancy-item--selected': selectedIds.has(item.id) }" @click="openVacancyDetail(item)">
                    <div :class="layout === 'list' ? 'vacancy-list-main' : ''">
                        <div class="vacancy-card-header">
                            <div class="vacancy-select-title-wrap">
                                <input
                                    type="checkbox"
                                    class="vacancy-select-checkbox"
                                    :checked="selectedIds.has(item.id)"
                                    :aria-label="`Select ${item.full_position_name || 'vacancy'}`"
                                    @click.stop
                                    @change="toggleSelectVacancy(item.id)"
                                />
                                <div class="vacancy-title">
                                    <button type="button" class="vacancy-title-btn" @click.stop="openVacancyDetail(item)">
                                        {{ item.full_position_name || 'Untitled Position' }}
                                    </button>
                                </div>
                            </div>
                            <div class="vacancy-card-actions">
                                <span class="vacancy-source-badge">{{ store.resolveSourceLabel(item) }}</span>
                                <button
                                    type="button"
                                    class="vacancy-icon-btn"
                                    aria-label="Edit vacancy"
                                    title="Edit vacancy"
                                    @click.stop="openEditVacancy(item)"
                                >
                                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                    </svg>
                                </button>
                                <button
                                    type="button"
                                    class="vacancy-icon-btn vacancy-icon-btn--danger"
                                    aria-label="Delete vacancy"
                                    title="Delete vacancy"
                                    @click.stop="confirmDeleteVacancy(item)"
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
                        <div class="vacancy-company-row">
                            <span class="vacancy-company">{{ store.resolveCompanyLabel(item) || 'Company not specified' }}</span>
                        </div>
                        <div v-if="badgesFor(item).length" class="vacancy-badges-row">
                            <span v-for="badge in badgesFor(item)" :key="badge.text" class="vacancy-meta-pill" :class="badge.cls">
                                {{ badge.text }}
                            </span>
                        </div>
                        <p v-if="layout === 'list' && item.description" class="vacancy-snippet">
                            {{ item.description.replace(/\s+/g, ' ').trim() }}
                        </p>
                        <div v-if="skillsFor(item).length" class="vacancy-skills-preview">
                            <template v-for="(sk, idx) in skillsFor(item).slice(0, layout === 'list' ? 6 : 4)" :key="sk">
                                <span class="skill-chip-sm">{{ sk }}</span>
                                <span
                                    v-if="idx < Math.min(skillsFor(item).length, layout === 'list' ? 6 : 4) - 1"
                                    class="skill-dot"
                                    aria-hidden="true"
                                >•</span>
                            </template>
                        </div>
                        <div v-if="salaryLabelFor(item)" class="vacancy-salary">
                            {{ salaryLabelFor(item) }}
                        </div>
                        <div v-if="showCollectedFields" class="collected-fields-card-box" @click.stop>
                            <div class="collected-fields-card-head">
                                <span>Collected Fields</span>
                                <span class="ao-pill" :data-status="item.status === 'complete' ? 'complete' : 'basic'">
                                    {{ item.status || 'new' }} · {{ item.source || 'auto' }}
                                </span>
                            </div>
                            <dl class="collected-fields-mini-grid">
                                <div v-for="f in collectedFieldsFor(item)" :key="f.key" class="collected-field-row" :class="{ 'is-missing': !f.captured }">
                                    <dt>{{ f.label }}</dt>
                                    <dd>{{ f.value }}</dd>
                                </div>
                            </dl>
                        </div>
                    </div>

                    <div :class="layout === 'list' ? 'vacancy-list-aside' : 'vacancy-footer'">
                        <div class="vacancy-footer-meta">
                            <span class="vacancy-date">{{ item.posted_at ? `Posted ${formatDate(item.posted_at)}` : 'Post date N/A' }}</span>
                            <a
                                class="vacancy-link"
                                :href="isSafeHttpUrl(item.url) ? item.url : '#'"
                                target="_blank"
                                rel="noopener noreferrer"
                                @click.stop
                            >
                                <span>Open original</span>
                            </a>
                        </div>
                        <div class="vacancy-footer-actions">
                            <button type="button" class="primary-btn vacancy-apply-btn" @click.stop="openReviewApply(item)">
                                Review &amp; Apply
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            <div v-else class="empty-state">
                <h3>No Vacancies Stored</h3>
                <p>No vacancies currently match your filters. Add one manually or open Settings to import from your extension.</p>
                <div class="empty-state-actions">
                    <button type="button" class="primary-btn" aria-label="Add Vacancy Manually" @click="openAddVacancy">+ Add</button>
                    <router-link to="/settings" class="secondary-btn ao-nav-link">Settings</router-link>
                </div>
            </div>
        </section>

        <div v-if="selectedIds.size > 0" class="bulk-action-bar" role="region" aria-label="Bulk vacancy actions">
            <span class="bulk-action-count">{{ selectedIds.size }} selected</span>
            <div class="bulk-action-buttons">
                <button type="button" class="primary-btn" @click="autoApplyModalOpen = true">
                    AutoApply ({{ selectedIds.size }})
                </button>
                <button
                    type="button"
                    class="secondary-btn"
                    :disabled="probingBulk || !store.isExtensionConnected"
                    @click="runBulkProbe"
                >
                    {{ probingBulk ? 'Probing...' : `Probe Forms (${selectedIds.size})` }}
                </button>
                <button
                    type="button"
                    class="vacancy-icon-btn vacancy-icon-btn--danger"
                    aria-label="Delete Selected"
                    title="Delete Selected"
                    @click="openBulkDeleteConfirm"
                >
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="14" y1="11" x2="14" y2="17" />
                    </svg>
                </button>
                <button type="button" class="secondary-btn" @click="clearSelection">
                    Clear
                </button>
            </div>
        </div>

        <div
            v-if="bulkDeleteConfirmOpen"
            class="ao-overlay-modal"
            open
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-del-title"
            @mousedown.self="bulkDeleteConfirmOpen = false"
        >
            <div class="ao-modal-card" tabindex="-1">
                <div class="ao-modal-header">
                    <h2 id="bulk-del-title" class="ao-modal-title">Delete {{ selectedIds.size }} Selected Vacancies</h2>
                    <button class="ao-modal-close" type="button" aria-label="Close" @click="bulkDeleteConfirmOpen = false">&times;</button>
                </div>
                <div class="ai-modal-body">
                    <p>
                        This will permanently remove the selected vacancies (vacancies with active Applied/Interview statuses are kept safe).
                    </p>
                    <label class="inline-check">
                        <input v-model="bulkBlacklistOnDelete" type="checkbox" />
                        <span>Also blacklist exact URLs so scraped runs never add them again</span>
                    </label>
                </div>
                <div class="ao-modal-footer">
                    <button type="button" class="secondary-btn" @click="bulkDeleteConfirmOpen = false">Cancel</button>
                    <button type="button" class="primary-btn" :disabled="bulkDeleting" aria-label="Delete Selected" @click="confirmBulkDelete">
                        {{ bulkDeleting ? 'Deleting...' : 'Delete' }}
                    </button>
                </div>
            </div>
        </div>

        <AutoApplyModal
            :open="autoApplyModalOpen"
            :vacancy-ids="Array.from(selectedIds)"
            @close="autoApplyModalOpen = false"
            @created="onAutoApplyCreated"
        />

        <VacancyFormModal
            :open="formModalOpen"
            :vacancy="editingVacancy"
            @close="formModalOpen = false"
        />
    </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import AutoApplyModal from '../components/AutoApplyModal.vue';
import VacancyFormModal from '../components/VacancyFormModal.vue';
import { APPLICATION_STATUSES, KNOWN_SKILLS } from '../models/constants.js';
import { logger } from '../services/logger.js';
import { useAppStore } from '../stores/appStore.js';
import { formatDate, formatDateTime, isSafeHttpUrl } from '../utils/helpers.js';

const store = useAppStore();
const router = useRouter();
const layout = ref(localStorage.getItem('ao_vacancies_layout') === 'list' ? 'list' : 'grid');
const formModalOpen = ref(false);
const editingVacancy = ref(null);
const filtersExpanded = ref(true);
const showCollectedFields = ref(false);
const selectedIds = ref(new Set());
const autoApplyModalOpen = ref(false);
const bulkDeleteConfirmOpen = ref(false);
const bulkBlacklistOnDelete = ref(true);
const bulkDeleting = ref(false);
const probingBulk = ref(false);

const filterText = ref('');
const workFormatFilter = ref('');
const levelFilter = ref('');
const employmentFilter = ref('');
const sourceFilter = ref('');
const appStatusFilter = ref('');
const dateFilter = ref('all');
const hasSalaryOnly = ref(false);
const hasDescriptionOnly = ref(false);
const skillInputEl = ref(null);
const skillInput = ref('');
const skillNoMatchMsg = ref('');
const includeGroups = ref([]);
const excludeGroups = ref([]);
const sortBy = ref('posted_desc');

const WORK_FORMAT_OPTIONS = [
    { value: '', label: 'All Formats' },
    { value: 'Remote', label: 'Remote' },
    { value: 'Hybrid', label: 'Hybrid' },
    { value: 'On-site', label: 'On-site' },
];
const LEVEL_OPTIONS = ['Intern', 'Junior', 'Middle', 'Senior', 'Lead'];
const EMPLOYMENT_OPTIONS = ['Full-time', 'Part-time', 'Contract'];

function toggleWorkFormat(val) {
    workFormatFilter.value = workFormatFilter.value === val ? '' : val;
}

function setLayout(next) {
    layout.value = next;
    localStorage.setItem('ao_vacancies_layout', next);
}

function findBestMatchingSkill(rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return null;

    const list = availableSkills.value;
    const exact = list.find((s) => s.toLowerCase() === q);
    if (exact) return exact;

    const prefixMatches = list.filter((s) => s.toLowerCase().startsWith(q));
    if (prefixMatches.length) {
        prefixMatches.sort((a, b) => a.length - b.length);
        return prefixMatches[0];
    }

    if (q.length >= 2) {
        const wordMatches = list.filter((s) =>
            s
                .toLowerCase()
                .split(/[\s/.-]+/)
                .some((part) => part.startsWith(q))
        );
        if (wordMatches.length) {
            wordMatches.sort((a, b) => a.length - b.length);
            return wordMatches[0];
        }

        const subMatches = list.filter((s) => s.toLowerCase().includes(q));
        if (subMatches.length) {
            subMatches.sort((a, b) => a.length - b.length);
            return subMatches[0];
        }
    }

    return null;
}

function getActiveSkillSegment(raw) {
    const str = String(raw || '');
    const pipeIdx = str.lastIndexOf('|');
    const rawSegment = pipeIdx === -1 ? str : str.slice(pipeIdx + 1);
    const trimmedStart = rawSegment.replace(/^\s+/, '');
    const prefixUpToSegment = (pipeIdx === -1 ? '' : str.slice(0, pipeIdx + 1)) + rawSegment.slice(0, rawSegment.length - trimmedStart.length);
    return { segment: trimmedStart, prefixUpToSegment };
}

const suggestedSkill = computed(() => {
    const { segment } = getActiveSkillSegment(skillInput.value);
    return findBestMatchingSkill(segment);
});

const ghostSuffix = computed(() => {
    const { segment } = getActiveSkillSegment(skillInput.value);
    const match = suggestedSkill.value;
    if (!segment || !match) return '';
    if (!match.toLowerCase().startsWith(segment.toLowerCase())) return '';
    return match.slice(segment.length);
});

function groupKey(terms) {
    return terms.map((t) => t.toLowerCase()).join('|');
}

function commitSkill(mode = 'include') {
    const raw = skillInput.value.trim();
    if (!raw) return;

    const appendToLastInclude = mode === 'include' && raw.startsWith('|') && includeGroups.value.length > 0;
    const rawParts = (appendToLastInclude ? raw.slice(1) : raw)
        .split('|')
        .map((s) => s.trim());

    if (!rawParts.length || rawParts.some((p) => !p)) {
        skillNoMatchMsg.value = `No matching skill found for "${raw}".`;
        return;
    }

    const resolved = [];
    const seen = new Set();
    for (const part of rawParts) {
        const matched = findBestMatchingSkill(part);
        if (!matched) {
            skillNoMatchMsg.value = `No matching skill found for "${part}".`;
            return;
        }
        const low = matched.toLowerCase();
        if (!seen.has(low)) {
            seen.add(low);
            resolved.push(matched);
        }
    }

    skillNoMatchMsg.value = '';

    if (appendToLastInclude) {
        const next = [...includeGroups.value];
        const last = [...next[next.length - 1]];
        const lastLow = new Set(last.map((t) => t.toLowerCase()));
        for (const r of resolved) {
            if (!lastLow.has(r.toLowerCase())) {
                lastLow.add(r.toLowerCase());
                last.push(r);
            }
        }
        next[next.length - 1] = last;
        includeGroups.value = next;
        skillInput.value = '';
        return;
    }

    const key = groupKey(resolved);
    if (mode === 'exclude') {
        includeGroups.value = includeGroups.value.filter((g) => groupKey(g) !== key);
        if (!excludeGroups.value.some((g) => groupKey(g) === key)) {
            excludeGroups.value = [...excludeGroups.value, resolved];
        }
    } else {
        excludeGroups.value = excludeGroups.value.filter((g) => groupKey(g) !== key);
        if (!includeGroups.value.some((g) => groupKey(g) === key)) {
            includeGroups.value = [...includeGroups.value, resolved];
        }
    }
    skillInput.value = '';
}

function acceptSuggestedSkill() {
    const match = suggestedSkill.value;
    if (!match) return false;
    const { segment, prefixUpToSegment } = getActiveSkillSegment(skillInput.value);
    if (!segment || segment.trim().toLowerCase() === match.toLowerCase()) return false;
    skillInput.value = `${prefixUpToSegment}${match}`;
    return true;
}

function insertOrSeparator() {
    skillNoMatchMsg.value = '';
    const raw = skillInput.value;
    if (!raw.trim()) {
        if (includeGroups.value.length > 0) {
            skillInput.value = '| ';
        }
        skillInputEl.value?.focus();
        return;
    }
    acceptSuggestedSkill();
    const next = skillInput.value.replace(/\s+$/, '');
    skillInput.value = next.endsWith('|') ? `${next} ` : `${next} | `;
    skillInputEl.value?.focus();
}

function onSkillKeydown(e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        commitSkill('include');
        return;
    }
    if (e.key === 'Tab') {
        if (acceptSuggestedSkill()) e.preventDefault();
        return;
    }
    if (e.key === 'ArrowRight') {
        const el = e.target;
        if (el.selectionStart === el.value.length && el.selectionEnd === el.value.length) {
            if (acceptSuggestedSkill()) e.preventDefault();
        }
    }
}

function removeIncludeGroup(key) {
    includeGroups.value = includeGroups.value.filter((g) => groupKey(g) !== key);
}

function removeExcludeGroup(key) {
    excludeGroups.value = excludeGroups.value.filter((g) => groupKey(g) !== key);
}

function buildSkillRegex(skill) {
    const esc = String(skill || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![a-z0-9+#.])${esc}(?![a-z0-9+#.])`, 'i');
}

function vacancyMatchesSkill(item, skill, prebuiltRegex = null) {
    const low = skill.toLowerCase();
    const detected = skillsFor(item);
    if (detected.some((s) => s.toLowerCase() === low)) return true;
    const re = prebuiltRegex || buildSkillRegex(skill);
    const hay = `${item.full_position_name || ''}\n${item.description || ''}`;
    return re.test(hay);
}

function resetFilters() {
    filterText.value = '';
    workFormatFilter.value = '';
    levelFilter.value = '';
    employmentFilter.value = '';
    sourceFilter.value = '';
    appStatusFilter.value = '';
    dateFilter.value = 'all';
    hasSalaryOnly.value = false;
    hasDescriptionOnly.value = false;
    skillInput.value = '';
    skillNoMatchMsg.value = '';
    includeGroups.value = [];
    excludeGroups.value = [];
    sortBy.value = 'posted_desc';
}

function resolveWorkFormat(item) {
    if (item.work_format_id) {
        const row = store.workFormatsMap.get(item.work_format_id);
        if (row?.name) return row.name === 'Offline' ? 'On-site' : row.name;
    }
    const hay = `${item.full_position_name || ''} ${item.address || ''} ${(item.description || '').slice(0, 1500)}`;
    if (/\bhybrid\b/i.test(hay)) return 'Hybrid';
    if (/\b(?:remote|work from home|wfh|distributed|telecommute)\b/i.test(hay)) return 'Remote';
    if (/\b(?:on[- ]?site|in[- ]?office|offline)\b/i.test(hay)) return 'On-site';
    return null;
}

function resolveLevel(item) {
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

    const desc = (item.description || '').slice(0, 1200);
    if (/\binternship\b/i.test(desc)) return 'Intern';
    if (/\b(?:junior|entry[- ]?level)\b/i.test(desc)) return 'Junior';
    if (/\bmid[- ]?level\b/i.test(desc)) return 'Middle';
    if (/\bsenior[- ]?level\b/i.test(desc)) return 'Senior';
    return null;
}

function resolveEmploymentType(item) {
    if (item.employment_type_id) {
        const row = store.employmentTypesMap.get(item.employment_type_id);
        if (row?.name) return row.name;
    }
    const hay = `${item.full_position_name || ''} ${(item.description || '').slice(0, 1500)}`;
    if (/\bfull[- ]?time\b/i.test(hay)) return 'Full-time';
    if (/\bpart[- ]?time\b/i.test(hay)) return 'Part-time';
    if (/\b(?:contract|contractor|freelance|b2b)\b/i.test(hay)) return 'Contract';
    return null;
}

function resolveSalaryInfo(item) {
    if (item.salary_from != null || item.salary_to != null) {
        const code = item.currency_id ? (store.currenciesMap.get(item.currency_id)?.code || '') : '';
        const from = item.salary_from;
        const to = item.salary_to;
        const label = from != null && to != null
            ? `${from}–${to}${code ? ` ${code}` : ''}`
            : from != null
                ? `From ${from}${code ? ` ${code}` : ''}`
                : `Up to ${to}${code ? ` ${code}` : ''}`;
        return { hasSalary: true, numericMax: to ?? from ?? 0, label };
    }
    const hay = `${item.full_position_name || ''} ${(item.description || '').slice(0, 1200)}`;
    const m = hay.match(/(?:[$€£]\s?\d{2,3}[,\s]?\d{3}|\b\d{2,3}\s?k\s?(?:USD|EUR|GBP)?\b)/i);
    if (m) {
        const rawDigits = Number(m[0].replace(/[^\d]/g, '')) || 0;
        const approx = /k/i.test(m[0]) && rawDigits < 1000 ? rawDigits * 1000 : rawDigits;
        return { hasSalary: true, numericMax: approx, label: m[0].trim() };
    }
    return { hasSalary: false, numericMax: -1, label: null };
}

function salaryLabelFor(item) {
    return resolveSalaryInfo(item).label;
}

function badgesFor(item) {
    const out = [];
    const fmt = resolveWorkFormat(item);
    const lvl = resolveLevel(item);
    const emp = resolveEmploymentType(item);
    const match = store.matchByVacancy.get(item.id);
    if (fmt) out.push({ text: fmt, cls: fmt === 'Remote' ? 'vacancy-meta-pill--accent' : '' });
    if (lvl) out.push({ text: lvl, cls: '' });
    if (emp) out.push({ text: emp, cls: '' });
    if (match?.score != null) out.push({ text: `${match.score}% Match`, cls: 'vacancy-meta-pill--accent' });
    if (store.formMapsByVacancy.has(item.id)) out.push({ text: 'Form Mapped', cls: 'vacancy-meta-pill--accent' });
    return out;
}

function openVacancyDetail(item) {
    if (item?.id) router.push(`/vacancies/${item.id}`);
}

function openReviewApply(item) {
    if (item?.id) router.push(`/apply/${item.id}`);
}

function openAddVacancy() {
    editingVacancy.value = null;
    formModalOpen.value = true;
}

function openEditVacancy(item) {
    editingVacancy.value = item;
    formModalOpen.value = true;
}

async function confirmDeleteVacancy(item) {
    const label = item.full_position_name || 'this vacancy';
    if (!confirm(`Delete "${label}"?`)) return;
    try {
        await store.removeVacancy(item.id);
        store.notify('Vacancy deleted.', 'info');
    } catch (err) {
        logger.error('VacanciesPage.confirmDeleteVacancy', err);
        store.notify(err.message, 'error', 6000);
    }
}

function skillsFor(item) {
    return store.extractVacancySkills(item);
}

function collectedFieldsFor(item) {
    const company = store.resolveCompanyLabel(item);
    const plat = item.platform_id ? store.platformsMap.get(item.platform_id) : null;
    const descLen = item.description ? item.description.trim().length : 0;
    const dbSkills = Array.isArray(item.skill_ids)
        ? item.skill_ids.map((id) => store.skillsMap.get(id)).filter(Boolean)
        : [];
    const sal = item.salary_from != null || item.salary_to != null
        ? `${item.salary_from ?? '?'}–${item.salary_to ?? '?'} ${item.currency_id ? (store.currenciesMap.get(item.currency_id)?.code || '') : ''}`.trim()
        : null;

    return [
        { key: 'title', label: 'full_position_name', value: item.full_position_name || '—', captured: Boolean(item.full_position_name) },
        { key: 'company', label: 'company', value: company || 'Not captured', captured: Boolean(company) },
        { key: 'platform', label: 'platform / host', value: plat ? `${plat.name} (${plat.code})` : (item.source_host || '—'), captured: Boolean(plat || item.source_host) },
        { key: 'desc', label: 'description', value: descLen > 0 ? `Captured (${descLen} chars)` : 'Not captured (empty)', captured: descLen > 0 },
        { key: 'posted', label: 'posted_at', value: item.posted_at ? formatDateTime(item.posted_at) : 'Not captured', captured: Boolean(item.posted_at) },
        { key: 'address', label: 'address', value: item.address || 'Not captured', captured: Boolean(item.address) },
        { key: 'salary', label: 'salary (stored)', value: sal || 'Not captured', captured: Boolean(sal) },
        { key: 'skills', label: 'skill_ids (DB)', value: dbSkills.length ? dbSkills.join(', ') : 'None tagged', captured: dbSkills.length > 0 },
        { key: 'sync', label: 'sync_level', value: item.sync_level || 'none', captured: true },
        { key: 'url', label: 'url', value: item.url || '—', captured: Boolean(item.url) },
        { key: 'created', label: 'created_at', value: formatDateTime(item.created_at), captured: Boolean(item.created_at) },
        { key: 'updated', label: 'updated_at', value: formatDateTime(item.updated_at), captured: Boolean(item.updated_at) },
    ];
}

const availableSources = computed(() => {
    const set = new Set(store.vacancies.map((v) => store.resolveSourceLabel(v)).filter(Boolean));
    return [...set].sort((a, b) => a.localeCompare(b));
});

const availableSkills = computed(() => {
    const counts = new Map();
    for (const v of store.vacancies) {
        for (const sk of skillsFor(v)) {
            counts.set(sk, (counts.get(sk) || 0) + 1);
        }
    }
    const fromVacancies = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([name]) => name);
    const seen = new Set(fromVacancies.map((s) => s.toLowerCase()));
    for (const sk of KNOWN_SKILLS) {
        if (!seen.has(sk.toLowerCase())) fromVacancies.push(sk);
    }
    return fromVacancies;
});

const advancedFilterCount = computed(() => {
    let n = includeGroups.value.length + excludeGroups.value.length;
    if (levelFilter.value) n++;
    if (employmentFilter.value) n++;
    if (sourceFilter.value) n++;
    if (appStatusFilter.value) n++;
    if (dateFilter.value !== 'all') n++;
    return n;
});

const activeFilterChips = computed(() => {
    const chips = [];
    if (filterText.value.trim()) {
        chips.push({ key: 'q', label: `Search: "${filterText.value.trim()}"`, clear: () => { filterText.value = ''; } });
    }
    if (workFormatFilter.value) {
        chips.push({ key: 'fmt', label: `Format: ${workFormatFilter.value}`, clear: () => { workFormatFilter.value = ''; } });
    }
    if (levelFilter.value) {
        chips.push({ key: 'lvl', label: `Level: ${levelFilter.value}`, clear: () => { levelFilter.value = ''; } });
    }
    if (employmentFilter.value) {
        chips.push({ key: 'emp', label: `Type: ${employmentFilter.value}`, clear: () => { employmentFilter.value = ''; } });
    }
    if (sourceFilter.value) {
        chips.push({ key: 'src', label: `Website: ${sourceFilter.value}`, clear: () => { sourceFilter.value = ''; } });
    }
    if (appStatusFilter.value) {
        chips.push({
            key: 'st',
            label: `Status: ${appStatusFilter.value === 'none' ? 'Not Applied' : appStatusFilter.value}`,
            clear: () => { appStatusFilter.value = ''; },
        });
    }
    if (dateFilter.value !== 'all') {
        const labels = { today: 'Last 24h', '7days': 'Last 7 Days', '30days': 'Last 30 Days' };
        chips.push({ key: 'dt', label: `Posted: ${labels[dateFilter.value] || dateFilter.value}`, clear: () => { dateFilter.value = 'all'; } });
    }
    if (hasSalaryOnly.value) {
        chips.push({ key: 'sal', label: 'Has Salary', clear: () => { hasSalaryOnly.value = false; } });
    }
    if (hasDescriptionOnly.value) {
        chips.push({ key: 'desc', label: 'Full Description', clear: () => { hasDescriptionOnly.value = false; } });
    }
    for (const grp of includeGroups.value) {
        const key = groupKey(grp);
        chips.push({ key: `inc-${key}`, label: `+ ${grp.join(' | ')}`, clear: () => removeIncludeGroup(key) });
    }
    for (const grp of excludeGroups.value) {
        const key = groupKey(grp);
        chips.push({ key: `exc-${key}`, label: `− ${grp.join(' | ')}`, clear: () => removeExcludeGroup(key) });
    }
    return chips;
});

const filteredVacancies = computed(() => {
    const q = filterText.value.trim().toLowerCase();
    const incChecks = includeGroups.value.map((grp) => grp.map((sk) => [sk, buildSkillRegex(sk)]));
    const excChecks = excludeGroups.value.map((grp) => grp.map((sk) => [sk, buildSkillRegex(sk)]));
    let cutoff = 0;
    if (dateFilter.value !== 'all') {
        const days = dateFilter.value === 'today' ? 1 : dateFilter.value === '7days' ? 7 : 30;
        cutoff = Date.now() - days * 86400000;
    }
    const list = store.vacancies.filter((v) => {
        if (workFormatFilter.value && resolveWorkFormat(v) !== workFormatFilter.value) return false;
        if (levelFilter.value && resolveLevel(v) !== levelFilter.value) return false;
        if (employmentFilter.value && resolveEmploymentType(v) !== employmentFilter.value) return false;
        if (hasSalaryOnly.value && !resolveSalaryInfo(v).hasSalary) return false;
        if (hasDescriptionOnly.value && !(v.description && v.description.trim().length > 0)) return false;
        if (incChecks.length) {
            const matchedAll = incChecks.every((grp) => grp.some(([sk, re]) => vacancyMatchesSkill(v, sk, re)));
            if (!matchedAll) return false;
        }
        if (excChecks.some((grp) => grp.some(([sk, re]) => vacancyMatchesSkill(v, sk, re)))) return false;
        if (sourceFilter.value && store.resolveSourceLabel(v) !== sourceFilter.value) return false;
        const app = store.applicationsByVacancy.get(v.id);
        if (appStatusFilter.value === 'none' && app) return false;
        if (appStatusFilter.value && appStatusFilter.value !== 'none' && app?.status !== appStatusFilter.value) return false;
        if (cutoff > 0) {
            const ts = new Date(v.posted_at || v.created_at).getTime();
            if (isNaN(ts) || ts < cutoff) return false;
        }
        if (q) {
            const company = store.resolveCompanyLabel(v) || '';
            const skills = skillsFor(v).join(' ');
            const hay = `${v.full_position_name || ''} ${company} ${v.address || ''} ${skills} ${v.description || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });
    return list.toSorted((a, b) => {
        if (sortBy.value === 'title_asc') return (a.full_position_name || '').localeCompare(b.full_position_name || '');
        if (sortBy.value === 'company_asc') return (store.resolveCompanyLabel(a) || 'zzz').localeCompare(store.resolveCompanyLabel(b) || 'zzz');
        if (sortBy.value === 'match_desc') {
            const ma = store.matchByVacancy.get(a.id)?.score ?? -1;
            const mb = store.matchByVacancy.get(b.id)?.score ?? -1;
            if (mb !== ma) return mb - ma;
        }
        if (sortBy.value === 'salary_desc') {
            const sa = resolveSalaryInfo(a).numericMax;
            const sb = resolveSalaryInfo(b).numericMax;
            if (sb !== sa) return sb - sa;
        }
        if (sortBy.value === 'updated_desc') return (b.updated_at || b.created_at || '').localeCompare(a.updated_at || a.created_at || '');
        return (b.posted_at || b.created_at || '').localeCompare(a.posted_at || a.created_at || '');
    });
});

const allFilteredSelected = computed(
    () => filteredVacancies.value.length > 0 && filteredVacancies.value.every((v) => selectedIds.value.has(v.id))
);

function toggleSelectVacancy(id) {
    const next = new Set(selectedIds.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selectedIds.value = next;
}

function selectAllFiltered() {
    const next = new Set(selectedIds.value);
    if (allFilteredSelected.value) {
        for (const v of filteredVacancies.value) next.delete(v.id);
    } else {
        for (const v of filteredVacancies.value) next.add(v.id);
    }
    selectedIds.value = next;
}

function invertFilteredSelection() {
    const next = new Set(selectedIds.value);
    for (const v of filteredVacancies.value) {
        if (next.has(v.id)) next.delete(v.id);
        else next.add(v.id);
    }
    selectedIds.value = next;
}

function clearSelection() {
    selectedIds.value = new Set();
}

function openBulkDeleteConfirm() {
    bulkBlacklistOnDelete.value = true;
    bulkDeleteConfirmOpen.value = true;
}

async function confirmBulkDelete() {
    bulkDeleting.value = true;
    try {
        const ids = Array.from(selectedIds.value);
        const res = await store.bulkDeleteVacancies(ids, {
            blacklist: bulkBlacklistOnDelete.value,
            deleteDrafts: true,
        });
        clearSelection();
        bulkDeleteConfirmOpen.value = false;
        const skippedMsg = res.skippedApplied?.length ? ` (${res.skippedApplied.length} kept because already applied)` : '';
        const blMsg = res.blacklisted ? `, blacklisted ${res.blacklisted} URL(s)` : '';
        store.notify(`Deleted ${res.deleted} vacancy(ies)${blMsg}${skippedMsg}.`, 'info', 5500);
    } catch (err) {
        logger.error('VacanciesPage.confirmBulkDelete', err);
        store.notify(err.message, 'error', 6000);
    } finally {
        bulkDeleting.value = false;
    }
}

async function runBulkProbe() {
    probingBulk.value = true;
    try {
        const res = await store.bulkProbeVacancies(Array.from(selectedIds.value));
        const okCount = (res || []).filter((r) => r.status === 'complete' || r.status === 'partial').length;
        store.notify(`Form probe finished: ${okCount}/${(res || []).length} mapped.`, 'success');
    } catch (err) {
        logger.error('VacanciesPage.runBulkProbe', err);
        store.notify(err.message, 'error', 6000);
    } finally {
        probingBulk.value = false;
    }
}

function onAutoApplyCreated() {
    clearSelection();
    router.push('/jobs');
}

const countLabel = computed(() => {
    const total = store.vacancies.length;
    const shown = filteredVacancies.value.length;
    if (shown === total) return `Showing ${total} ${total === 1 ? 'vacancy' : 'vacancies'}`;
    return `Showing ${shown} of ${total} ${total === 1 ? 'vacancy' : 'vacancies'}`;
});
</script>
