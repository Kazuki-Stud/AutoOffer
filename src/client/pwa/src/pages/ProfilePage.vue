<template>
    <div class="pwa-view">
        <div class="pwa-card">
            <div class="card-header-bar">
                <div>
                    <h2>Candidate Profiles</h2>
                    <span class="status-msg">Selected profile is used automatically when applying</span>
                </div>
                <span class="tag-status">{{ store.sourceTagLabel }}</span>
            </div>
            <div class="profile-toolbar">
                <select v-model="selectedProfileId" class="form-select" aria-label="Select candidate profile" @change="onSelectProfile">
                    <option v-for="p in store.profiles" :key="p.profile_id" :value="p.profile_id">
                        {{ p.profile_name || `${p.first_name} ${p.last_name}`.trim() || 'Profile' }}{{ p.is_default ? ' · Default' : '' }}
                    </option>
                </select>
                <button type="button" class="secondary-btn" @click="newProfile">+ New Profile</button>
                <button type="button" class="clear-button" @click="deleteProfile">Delete Profile</button>
            </div>
            <div class="profile-grid">
                <div class="form-field">
                    <label for="prof-label">Profile Label</label>
                    <input id="prof-label" v-model="profForm.profile_name" type="text" placeholder="e.g. Backend Profile" />
                </div>
                <div class="form-field">
                    <label>Default Profile</label>
                    <label class="inline-check">
                        <input v-model="profForm.is_default" type="checkbox" />
                        <span>Use as default profile</span>
                    </label>
                </div>
                <div class="form-field">
                    <label for="prof-first">First Name</label>
                    <input id="prof-first" v-model="profForm.first_name" type="text" placeholder="First Name" />
                </div>
                <div class="form-field">
                    <label for="prof-last">Last Name</label>
                    <input id="prof-last" v-model="profForm.last_name" type="text" placeholder="Last Name" />
                </div>
                <div class="form-field">
                    <label for="prof-email">Email Address</label>
                    <input id="prof-email" v-model="profForm.email" type="email" placeholder="user@example.com" />
                </div>
                <div class="form-field">
                    <label for="prof-phone">Phone Number</label>
                    <input id="prof-phone" v-model="profForm.phone" type="tel" placeholder="+370 600 00000" />
                </div>
                <div class="form-field full-width">
                    <label for="prof-loc">Location</label>
                    <input id="prof-loc" v-model="profForm.location" type="text" placeholder="Vilnius, Lithuania" />
                </div>
                <div class="form-field full-width">
                    <label for="prof-roles">Target Roles</label>
                    <input id="prof-roles" v-model="profForm.roles" type="text" placeholder="Backend Developer, Java Developer" />
                </div>
                <div class="form-field">
                    <label for="prof-locs">Preferred Search Locations</label>
                    <input id="prof-locs" v-model="profForm.locations" type="text" placeholder="Remote, Vilnius" />
                </div>
                <div class="form-field">
                    <label for="prof-kw">Preferred Search Keywords</label>
                    <input id="prof-kw" v-model="profForm.keywords" type="text" placeholder="Spring Boot, PostgreSQL" />
                </div>
                <div class="form-field full-width">
                    <label for="prof-links">Portfolio &amp; Profile Links</label>
                    <textarea id="prof-links" v-model="profForm.links" rows="2" placeholder="https://github.com/..., https://linkedin.com/in/..."></textarea>
                </div>
            </div>
            <div class="profile-actions-bar">
                <button type="button" class="primary-btn" :disabled="savingProfile" @click="saveProfile">
                    {{ savingProfile ? 'Saving...' : 'Save Profile Changes' }}
                </button>
                <span class="status-msg">{{ profStatus }}</span>
            </div>
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Resumes</h2>
                <div class="ai-letter-actions">
                    <select v-model="selectedTemplateId" class="form-select ao-select-compact" aria-label="Resume template">
                        <option v-for="tpl in RESUME_TEMPLATES" :key="tpl.id" :value="tpl.id">{{ tpl.label }}</option>
                    </select>
                    <select v-model.number="targetPages" class="form-select ao-select-compact" aria-label="Allowed pages">
                        <option :value="0">Auto Pages</option>
                        <option :value="1">1 Page Max</option>
                        <option :value="2">2 Pages Max</option>
                    </select>
                    <button type="button" class="primary-btn btn-xs" @click="resumeFileInput?.click()">
                        + Upload Resume
                    </button>
                    <input
                        ref="resumeFileInput"
                        type="file"
                        accept=".pdf,.doc,.docx,.txt,.md"
                        class="ao-hidden-input"
                        aria-label="Upload resume file"
                        @change="onFileChange"
                    />
                    <template v-if="activeResume">
                        <button type="button" class="secondary-btn btn-xs" @click="doExportPdf(activeResume)">Export PDF</button>
                        <button type="button" class="secondary-btn btn-xs" @click="doExportWord(activeResume)">Export .doc</button>
                        <button type="button" class="secondary-btn btn-xs" @click="doExportMd(activeResume)">Export .md</button>
                        <button type="button" class="clear-button btn-xs" @click="deleteResume">Delete</button>
                    </template>
                </div>
            </div>

            <div v-if="store.loading && !store.profileResumes.length" class="ao-skeleton"></div>
            <div v-else-if="!store.profileResumes.length" class="empty-state">
                <h3>No Resumes Yet</h3>
                <p>Upload a PDF, DOCX, TXT, or MD resume to preview it here.</p>
                <button type="button" class="primary-btn" @click="resumeFileInput?.click()">
                    + Upload Resume
                </button>
            </div>
            <DocCarousel
                v-else
                v-model:selected-id="selectedResumeId"
                :items="store.profileResumes"
                :render-html-fn="renderResumePreviewHtml"
                :get-title-fn="(r) => r.title || 'Resume'"
                :get-subtitle-fn="(r) => `${r.file_name || 'Text variant'} · Updated ${formatDate(r.updated_at)}`"
                @update:selected-id="selectResume"
            />
        </div>

        <div class="pwa-card">
            <div class="card-header-bar">
                <h2>Cover Letters</h2>
                <div v-if="activeCoverLetter" class="ai-letter-actions">
                    <button type="button" class="secondary-btn btn-xs" @click="doExportCoverPdf(activeCoverLetter)">Export PDF</button>
                    <button type="button" class="secondary-btn btn-xs" @click="doExportCoverWord(activeCoverLetter)">Export .doc</button>
                    <button type="button" class="clear-button btn-xs" @click="deleteCoverLetter">Delete</button>
                </div>
            </div>

            <div v-if="!store.profileCoverLetters.length" class="status-msg">
                No cover letters saved for this profile yet. Generate or upload one inside the Apply workspace.
            </div>
            <DocCarousel
                v-else
                v-model:selected-id="selectedCoverId"
                :items="store.profileCoverLetters"
                :render-html-fn="renderCoverPreviewHtml"
                :get-title-fn="(c) => c.title || 'Cover Letter'"
                :get-subtitle-fn="(c) => `${c.file_name || 'Draft text'} · Updated ${formatDate(c.updated_at)}`"
            />
        </div>

        <iframe ref="printFrame" title="Resume Print Frame" class="ao-print-frame"></iframe>
    </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { newId } from '../../../extension/database/repository.js';
import DocCarousel from '../components/DocCarousel.vue';
import { extractTextFromFile } from '../services/documentExtractor.js';
import {
    buildCoverLetterHtml,
    buildResumeHtml,
    RESUME_TEMPLATES,
} from '../services/documentTemplates.js';
import { logger } from '../services/logger.js';
import {
    exportCoverLetterAsPdf,
    exportCoverLetterAsWord,
    exportResumeAsMarkdown,
    exportResumeAsPdf,
    exportResumeAsWord,
} from '../services/resumeExport.js';
import { detectSkillsFromText } from '../services/vacancyAnalyzer.js';
import { useAppStore } from '../stores/appStore.js';
import { fileToBase64, formatDate } from '../utils/helpers.js';

const store = useAppStore();
const printFrame = ref(null);
const resumeFileInput = ref(null);
const selectedTemplateId = ref('classic_ats');
const targetPages = ref(0);
const selectedProfileId = ref('');
const selectedResumeId = ref('');
const selectedCoverId = ref('');
const profStatus = ref('');
const savingProfile = ref(false);

const profForm = reactive({
    profile_name: 'Default',
    is_default: false,
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    location: '',
    roles: '',
    locations: '',
    keywords: '',
    links: '',
});

function populateProfile(p) {
    profForm.profile_name = p?.profile_name || 'Default';
    profForm.is_default = Boolean(p?.is_default);
    profForm.first_name = p?.first_name || '';
    profForm.last_name = p?.last_name || '';
    profForm.email = p?.email || '';
    profForm.phone = p?.phone || '';
    profForm.location = p?.location || '';
    profForm.roles = p?.roles || '';
    profForm.locations = p?.locations || '';
    profForm.keywords = p?.keywords || '';
    profForm.links = p?.links || '';
}

watch(
    () => [store.activeProfileId, store.profiles],
    () => {
        selectedProfileId.value = store.activeProfileId || '';
        const p = store.profiles.find((x) => x.profile_id === store.activeProfileId);
        if (p) populateProfile(p);
    },
    { immediate: true }
);

watch(
    () => [store.activeResumeId, store.profileResumes],
    () => {
        if (!selectedResumeId.value || !store.profileResumes.some((r) => r.id === selectedResumeId.value)) {
            selectedResumeId.value = store.activeResumeId || store.profileResumes[0]?.id || '';
        }
    },
    { immediate: true }
);

watch(
    () => store.profileCoverLetters,
    (list) => {
        if (!selectedCoverId.value || !list.some((c) => c.id === selectedCoverId.value)) {
            selectedCoverId.value = list[0]?.id || '';
        }
    },
    { immediate: true }
);

const activeResume = computed(
    () => store.profileResumes.find((r) => r.id === selectedResumeId.value) || store.profileResumes[0] || null
);

const activeCoverLetter = computed(
    () => store.profileCoverLetters.find((c) => c.id === selectedCoverId.value) || store.profileCoverLetters[0] || null
);

const vacById = computed(() => new Map(store.vacancies.map((v) => [v.id, v])));

async function onSelectProfile() {
    try {
        await store.setActiveProfile(selectedProfileId.value || null);
    } catch (err) {
        logger.error('ProfilePage.onSelectProfile', err);
        store.notify(err.message, 'error');
    }
}

function newProfile() {
    store.activeProfileId = null;
    selectedProfileId.value = '';
    populateProfile({ profile_name: 'New Profile', is_default: false });
    store.profileResumes = [];
    store.activeResumeId = null;
    profStatus.value = 'Fill fields and click Save Profile Changes to create.';
}

async function saveProfile() {
    const first = profForm.first_name.trim();
    const last = profForm.last_name.trim();
    const email = profForm.email.trim();
    if (!first || !last || !email) {
        profStatus.value = 'First name, last name, and valid email are required.';
        return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        profStatus.value = `Invalid email address "${email}". Enter a valid format such as user@example.com.`;
        return;
    }
    const rawLinks = profForm.links.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    const badLink = rawLinks.find((u) => !/^https?:\/\//i.test(u));
        if (badLink) {
            profStatus.value = `Invalid profile link "${badLink}". All links must start with http:// or https://.`;
            return;
        }
        savingProfile.value = true;
        try {
            await store.saveProfile({
                    profile_id: store.activeProfileId,
                    create_new: !store.activeProfileId,
                    profile_name: profForm.profile_name.trim() || 'Profile',
                    is_default: profForm.is_default ? 1 : 0,
                    first_name: profForm.first_name.trim(),
                    last_name: profForm.last_name.trim(),
                    email: profForm.email.trim(),
                    phone: profForm.phone.trim(),
                    location: profForm.location.trim(),
                    roles: profForm.roles.trim(),
                    locations: profForm.locations.trim(),
                    keywords: profForm.keywords.trim(),
                    links: profForm.links.trim(),
            });
            profStatus.value = 'Profile saved.';
            store.notify('Profile saved locally.', 'success');
        } catch (err) {
            logger.error('ProfilePage.saveProfile', err);
            profStatus.value = `Could not save profile: ${err.message}`;
            store.notify(profStatus.value, 'error', 6000);
        } finally {
            savingProfile.value = false;
        }
}

async function deleteProfile() {
    if (!store.activeProfileId) {
        profStatus.value = 'Select or save a profile first before deleting.';
        return;
    }
    if (store.profiles.length <= 1) {
        profStatus.value = 'Cannot delete the only profile. Create a second profile before deleting this one.';
        store.notify(profStatus.value, 'warning');
        return;
    }
    if (!confirm('Delete this profile and its resumes?')) return;
    try {
        await store.removeProfile(store.activeProfileId);
        profStatus.value = 'Profile deleted.';
        store.notify('Profile deleted.', 'info');
    } catch (err) {
        logger.error('ProfilePage.deleteProfile', err);
        profStatus.value = err.message;
        store.notify(err.message, 'error');
    }
}

function selectResume(id) {
    selectedResumeId.value = id;
    store.activeResumeId = id;
}

function renderResumePreviewHtml(r) {
    return buildResumeHtml({
        profile: store.activeProfile || {},
        resume: r,
        templateId: selectedTemplateId.value,
        targetPages: targetPages.value,
    });
}

function renderCoverPreviewHtml(c) {
    const vac = c?.vacancy_id ? vacById.value.get(c.vacancy_id) : null;
    return buildCoverLetterHtml({
        profile: store.activeProfile || {},
        vacancyTitle: vac?.full_position_name || '',
        companyName: vac ? (store.resolveCompanyLabel(vac) || '') : '',
        bodyText: c?.plain_text || '',
    });
}

async function onFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
        store.notify(`File "${file.name}" exceeds the 10 MB limit.`, 'error');
        return;
    }
    const lowerName = file.name.trim().toLowerCase();
    if (store.profileResumes.some((r) => r.file_name && r.file_name.trim().toLowerCase() === lowerName)) {
        store.notify(`A resume with file "${file.name}" already exists.`, 'warning');
        return;
    }
    try {
        const b64 = await fileToBase64(file);
        const extracted = await extractTextFromFile(file).catch((err) => {
            logger.warn('ProfilePage.onFileChange', 'Document text extraction fallback', err);
            return { text: '', method: 'none' };
        });
        const text = extracted.text || '';
        const detectedSkills = text ? detectSkillsFromText(text) : [];
        let title = file.name.replace(/\.[^.]+$/, '').slice(0, 150) || 'Uploaded Resume';
        if (store.profileResumes.some((r) => r.title && r.title.trim().toLowerCase() === title.toLowerCase())) {
            title = `${title} (${file.name})`.slice(0, 150);
        }
        await store.saveResume(
            {
                id: newId(),
                profile_id: store.activeProfileId,
                title,
                summary: null,
                plain_text: text.trim() || `Attached file: ${file.name}`,
                skills: detectedSkills,
            },
            {
                file_name: file.name,
                mime_type: file.type || 'application/octet-stream',
                file_data_b64: b64,
                clear_file: false,
            }
        );
        selectedResumeId.value = store.activeResumeId || '';
        store.notify(`Uploaded resume "${title}".`, 'success');
    } catch (err) {
        logger.error('ProfilePage.onFileChange', err);
        store.notify(`Could not upload "${file.name}": ${err.message}`, 'error');
    }
}

async function deleteResume() {
    const target = activeResume.value;
    if (!target) return;
    if (!confirm(`Delete resume "${target.title}"?`)) return;
    try {
        await store.removeResume(target.id);
        selectedResumeId.value = store.profileResumes[0]?.id || '';
        store.notify('Resume deleted.', 'info');
    } catch (err) {
        logger.error('ProfilePage.deleteResume', err);
        store.notify(err.message, 'error');
    }
}

async function deleteCoverLetter() {
    const target = activeCoverLetter.value;
    if (!target) return;
    if (!confirm(`Delete cover letter "${target.title}"?`)) return;
    try {
        await store.removeCoverLetter(target.id);
        selectedCoverId.value = store.profileCoverLetters[0]?.id || '';
        store.notify('Cover letter deleted.', 'info');
    } catch (err) {
        logger.error('ProfilePage.deleteCoverLetter', err);
        store.notify(err.message, 'error');
    }
}

function buildExportPayload(r) {
    return {
        profile: store.activeProfile || {},
        templateId: selectedTemplateId.value,
        targetPages: targetPages.value,
        resume: r,
    };
}
function doExportPdf(r) {
    if (!r) return;
    exportResumeAsPdf(buildExportPayload(r), printFrame.value);
}
function doExportWord(r) {
    if (!r) return;
    exportResumeAsWord(buildExportPayload(r));
}
function doExportMd(r) {
    if (!r) return;
    exportResumeAsMarkdown(buildExportPayload(r));
}
function doExportCoverPdf(c) {
    if (!c) return;
    const vac = c.vacancy_id ? vacById.value.get(c.vacancy_id) : null;
    exportCoverLetterAsPdf(
        {
            profile: store.activeProfile || {},
            vacancyTitle: vac?.full_position_name || '',
            companyName: vac ? (store.resolveCompanyLabel(vac) || '') : '',
            bodyText: c.plain_text || '',
        },
        printFrame.value
    );
}
function doExportCoverWord(c) {
    if (!c) return;
    const vac = c.vacancy_id ? vacById.value.get(c.vacancy_id) : null;
    exportCoverLetterAsWord({
        profile: store.activeProfile || {},
        vacancyTitle: vac?.full_position_name || '',
        companyName: vac ? (store.resolveCompanyLabel(vac) || '') : '',
        bodyText: c.plain_text || '',
    });
}
</script>
