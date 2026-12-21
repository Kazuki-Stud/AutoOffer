<template>
    <div class="pwa-view">
        <div class="pwa-card apply-header-card">
            <div class="apply-header-bar">
                <div class="apply-header-left">
                    <router-link to="/vacancies" class="secondary-btn btn-xs ao-nav-link">
                        ← Back
                    </router-link>
                    <h2 class="apply-workspace-title">Review &amp; Apply Workspace</h2>
                </div>
                <div class="apply-vacancy-picker">
                    <select
                        v-model="selectedVacancyId"
                        class="form-select"
                        aria-label="Select vacancy to review and apply"
                        @change="onVacancySwitch"
                    >
                        <option v-if="!store.vacancies.length" value="">No stored vacancies</option>
                        <option v-for="v in store.vacancies" :key="v.id" :value="v.id">
                            {{ v.full_position_name || 'Untitled Position' }}
                        </option>
                    </select>
                </div>
            </div>

            <div v-if="store.loading && !activeVacancy" class="ao-skeleton ao-section-spaced"></div>

            <div v-else-if="!activeVacancy" class="empty-state ao-section-spaced">
                <h3>No Vacancy Selected</h3>
                <p>Select a stored vacancy or capture job postings from the browser extension first.</p>
                <router-link to="/vacancies" class="primary-btn ao-nav-link">Browse Vacancies</router-link>
            </div>

            <div v-else class="apply-vacancy-compact">
                <div class="apply-vacancy-meta-line">
                    <div class="apply-vacancy-meta-info">
                        <span class="vacancy-company">{{ companyLabel || 'Company not specified' }}</span>
                        <span class="vacancy-source-badge">{{ sourceLabel }}</span>
                        <span v-if="activeVacancy.posted_at" class="vacancy-date">
                            {{ formatDate(activeVacancy.posted_at) }}
                        </span>
                        <span class="ao-pill" :data-status="existingApp && existingApp.status !== 'Draft' ? 'complete' : 'basic'">
                            {{ existingApp ? existingApp.status : 'Not Applied' }}
                        </span>
                    </div>
                    <div class="apply-vacancy-actions">
                        <a
                            v-if="safeUrl"
                            class="secondary-btn btn-xs ao-nav-link"
                            :href="safeUrl"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Open Original
                        </a>
                        <button type="button" class="secondary-btn btn-xs" @click="showDescription = !showDescription">
                            {{ showDescription ? 'Hide Description' : 'Description' }}
                        </button>
                    </div>
                </div>

                <div v-if="showDescription" class="apply-description-box">
                    <p v-for="(line, idx) in descriptionLines" :key="idx">{{ line }}</p>
                </div>
            </div>
        </div>

        <template v-if="activeVacancy">
            <nav class="pwa-card apply-stepper" aria-label="Application steps">
                <div class="apply-progress-track" role="progressbar" :aria-valuenow="progressPercent" aria-valuemin="0" aria-valuemax="100">
                    <div class="apply-progress-fill" :style="{ width: `${progressPercent}%` }"></div>
                </div>
                <div class="apply-steps-list">
                    <button
                        v-for="step in APPLY_STEPS"
                        :key="step.id"
                        type="button"
                        :data-step="step.id"
                        class="apply-step-btn"
                        :class="{ active: currentStep === step.id, done: isStepDone(step.id) && currentStep !== step.id }"
                        :aria-current="currentStep === step.id ? 'step' : undefined"
                        @click="goToStep(step.id)"
                    >
                        <span class="apply-step-num">{{ isStepDone(step.id) && currentStep !== step.id ? '✓' : step.id }}</span>
                        <span class="apply-step-label">{{ step.label }}</span>
                    </button>
                </div>
            </nav>

            <!-- Step 1: Resume Selection & Upload -->
            <div v-if="currentStep === 1" class="pwa-card">
                <div class="card-header-bar">
                    <div>
                        <h2>1. Resume Variant</h2>
                        <span class="status-msg">Choose an existing resume or upload a new file</span>
                    </div>
                    <div class="apply-resume-toolbar-actions">
                        <button type="button" class="secondary-btn" @click="triggerResumeUpload">
                            Upload Resume
                        </button>
                        <input
                            ref="resumeFileInput"
                            type="file"
                            accept=".pdf,.doc,.docx,.txt,.md"
                            class="ao-hidden-input"
                            aria-label="Upload resume file"
                            @change="onResumeFilePicked"
                        />
                    </div>
                </div>

                <div class="form-field">
                    <label for="apply-resume-select">Selected Resume Variant</label>
                    <select
                        id="apply-resume-select"
                        v-model="selectedResumeId"
                        class="form-select"
                        @change="onResumeChanged"
                    >
                        <option v-if="!store.profileResumes.length" value="">
                            No resume variants — upload one above
                        </option>
                        <option v-for="r in store.profileResumes" :key="r.id" :value="r.id">
                            {{ r.title }}{{ r.file_name ? ` (${r.file_name})` : '' }}
                        </option>
                    </select>
                </div>

                <div v-if="activeResume" class="apply-selected-resume-box ao-section-spaced">
                    <div class="apply-resume-meta-row">
                        <span class="attached-file-pill">
                            {{ activeResume.file_name ? `Attached File: ${activeResume.file_name}` : 'Text-only variant (no file attached)' }}
                        </span>
                        <span class="status-msg">Updated {{ formatDate(activeResume.updated_at) }}</span>
                    </div>
                </div>

                <details class="apply-dropdown ao-section-spaced">
                    <summary class="apply-dropdown-summary">
                        <span>Profile Switcher &amp; Resume Skills</span>
                        <span class="status-msg">{{ activeProfileObj.profile_name || 'Default' }} · {{ activeResume?.skills?.length || 0 }} skills</span>
                    </summary>
                    <div class="apply-dropdown-body">
                        <div class="form-field">
                            <label for="apply-profile-select">Candidate Profile</label>
                            <select
                                id="apply-profile-select"
                                v-model="selectedProfileId"
                                class="form-select"
                                @change="onProfileSwitch"
                            >
                                <option v-for="p in store.profiles" :key="p.profile_id" :value="p.profile_id">
                                    {{ p.profile_name || `${p.first_name} ${p.last_name}`.trim() || 'Default Profile' }}
                                </option>
                            </select>
                        </div>
                        <div v-if="activeResume?.skills?.length" class="skill-chips-row">
                            <span v-for="sk in activeResume.skills" :key="sk" class="skill-chip-sm">{{ sk }}</span>
                        </div>
                    </div>
                </details>

                <div v-if="resumeUploadForm.visible" class="upload-panel ao-section-spaced">
                    <div class="ai-match-header">
                        <strong>Upload Resume: {{ resumeUploadForm.fileName }}</strong>
                        <button type="button" class="secondary-btn btn-xs" @click="cancelResumeUpload">Cancel</button>
                    </div>
                    <div class="profile-grid">
                        <div class="form-field">
                            <label for="upload-res-title">Variant Title</label>
                            <input
                                id="upload-res-title"
                                v-model="resumeUploadForm.title"
                                type="text"
                                placeholder="e.g. Backend Engineer Resume"
                            />
                        </div>
                        <div class="form-field">
                            <label for="upload-res-skills">Detected / Key Skills (comma-separated)</label>
                            <input
                                id="upload-res-skills"
                                v-model="resumeUploadForm.skills"
                                type="text"
                                placeholder="Java, TypeScript, PostgreSQL, Docker"
                            />
                        </div>
                        <div class="form-field full-width">
                            <label for="upload-res-text">Resume Plain Text (used by Analyzer &amp; AI Matcher)</label>
                            <textarea
                                id="upload-res-text"
                                v-model="resumeUploadForm.plainText"
                                rows="4"
                                placeholder="Auto-filled for .txt/.md files; paste highlights here for PDF/DOCX so analyzer & matcher can evaluate them..."
                            ></textarea>
                        </div>
                    </div>
                    <div class="ai-letter-actions">
                        <button
                            type="button"
                            class="primary-btn"
                            :disabled="uploadingResume"
                            @click="saveUploadedResume('new')"
                        >
                            {{ uploadingResume ? 'Saving...' : 'Save as New Resume Variant' }}
                        </button>
                        <button
                            v-if="activeResume"
                            type="button"
                            class="secondary-btn"
                            :disabled="uploadingResume"
                            @click="saveUploadedResume('attach')"
                        >
                            Attach to Current Variant
                        </button>
                    </div>
                </div>

                <div class="apply-step-footer">
                    <span></span>
                    <button type="button" class="primary-btn" @click="goToStep(2)">
                        Next: Match &amp; Tailor →
                    </button>
                </div>
            </div>

            <!-- Step 2: Match & CV Tailoring -->
            <div v-else-if="currentStep === 2" class="pwa-view">
                <div class="pwa-card">
                    <div class="card-header-bar">
                        <div>
                            <h2>2. Compatibility Match &amp; CV Tailoring</h2>
                            <span class="status-msg">{{ activeAiLabel }}</span>
                        </div>
                        <div class="ai-letter-actions">
                            <span v-if="aiStageLabel" class="ai-stage-pill">{{ aiStageLabel }}</span>
                            <button type="button" class="primary-btn" :disabled="evaluating" @click="runMatcher">
                                {{ evaluating ? 'Running Matcher...' : 'Run Matcher' }}
                            </button>
                        </div>
                    </div>

                    <div class="ai-match-panel">
                        <div class="ai-match-header">
                            <div class="ai-score-summary">
                                <span class="metric-label">Compatibility Score</span>
                                <span class="ao-pill" :data-status="matchResult?.score >= 70 ? 'complete' : 'basic'">
                                    {{ matchResult ? `${matchResult.score}% Overlap` : 'Not evaluated' }}
                                </span>
                            </div>
                            <span v-if="matchResult?.model" class="status-msg">Model: {{ matchResult.model }}</span>
                        </div>
                        <div class="ai-skills-columns">
                            <div>
                                <div class="ai-sub-label">Matched Skills</div>
                                <div class="skill-chips-row">
                                    <span v-for="s in matchResult?.matched_skills || []" :key="s" class="skill-chip matched">{{ s }}</span>
                                    <span v-if="!matchResult?.matched_skills?.length" class="status-msg">—</span>
                                </div>
                            </div>
                            <div>
                                <div class="ai-sub-label">Missing Skills</div>
                                <div class="skill-chips-row">
                                    <span v-for="s in matchResult?.missing_skills || []" :key="s" class="skill-chip missing">{{ s }}</span>
                                    <span v-if="!matchResult?.missing_skills?.length" class="status-msg">—</span>
                                </div>
                            </div>
                        </div>
                        <div v-if="matcherStatus" class="status-msg">{{ matcherStatus }}</div>
                    </div>

                    <div class="apply-tailor-bar ao-section-spaced">
                        <div class="form-field">
                            <label for="cv-strategy-select">CV Tailoring Strategy</label>
                            <select id="cv-strategy-select" v-model="cvStrategy" class="form-select">
                                <option value="add_same_skill_bullets">Add Bullets Using Existing Skills</option>
                                <option value="bridge_missing_skills">Highlight Transferable / Adjacent Skills</option>
                                <option value="summary_and_keywords">Summary &amp; Keyword Alignment</option>
                                <option value="conservative">Conservative (Minimal Edits)</option>
                                <option value="assertive">Assertive (Stronger Impact Verbs)</option>
                            </select>
                        </div>
                        <button type="button" class="primary-btn" :disabled="tailoringCv" @click="runCvTailoring">
                            {{ tailoringCv ? 'Tailoring...' : 'Tailor Resume' }}
                        </button>
                    </div>

                    <div v-if="tailoredCvResult" class="ai-match-panel ao-section-spaced">
                        <div class="ai-match-header">
                            <div class="ai-score-summary">
                                <span class="ao-pill" :data-status="tailoredCvMetrics.similarityPct >= 65 ? 'complete' : 'basic'">
                                    {{ tailoredCvMetrics.similarityPct }}% Similar · {{ tailoredCvMetrics.driftPct }}% Drift
                                </span>
                                <span class="status-msg">
                                    +{{ tailoredCvMetrics.addedLines }} / -{{ tailoredCvMetrics.removedLines }} lines · {{ tailoredCvResult.model }}
                                </span>
                            </div>
                            <button type="button" class="primary-btn btn-xs" @click="saveTailoredResumeAsVariant">
                                Save as New Variant
                            </button>
                        </div>

                        <div v-if="tailoredCvResult.change_rationale?.length" class="status-msg">
                            <strong>Changes:</strong> {{ tailoredCvResult.change_rationale.join(' · ') }}
                        </div>

                        <div class="diff-viewer" aria-label="Exact diff against original resume">
                            <div
                                v-for="(line, idx) in tailoredCvMetrics.diff"
                                :key="idx"
                                class="diff-line"
                                :class="`diff-line--${line.type}`"
                            >
                                <span class="diff-sign">{{ line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ' }}</span>
                                <span>{{ line.text || ' ' }}</span>
                            </div>
                        </div>

                        <details class="apply-dropdown">
                            <summary class="apply-dropdown-summary">
                                <span>Export &amp; Rebuild Tailored Resume</span>
                                <span class="status-msg">PDF / .doc / .md</span>
                            </summary>
                            <div class="apply-dropdown-body">
                                <div class="ai-letter-actions">
                                    <select v-model="selectedResumeTemplate" class="form-select ao-select-compact" aria-label="Resume rebuild template">
                                        <option v-for="tpl in RESUME_TEMPLATES" :key="tpl.id" :value="tpl.id">{{ tpl.label }}</option>
                                    </select>
                                    <button type="button" class="secondary-btn btn-xs" @click="exportTailoredResume('pdf')">Rebuild PDF</button>
                                    <button type="button" class="secondary-btn btn-xs" @click="exportTailoredResume('doc')">Rebuild .doc</button>
                                    <button type="button" class="secondary-btn btn-xs" @click="exportTailoredResume('md')">Rebuild .md</button>
                                </div>
                            </div>
                        </details>
                    </div>

                    <details class="apply-dropdown ao-section-spaced">
                        <summary class="apply-dropdown-summary">
                            <span>Optional AI Prompts &amp; Session</span>
                            <span class="status-msg">{{ matchAdditionalPrompt || cvAdditionalPrompt ? 'Custom instructions active' : 'Default' }}</span>
                        </summary>
                        <div class="apply-dropdown-body">
                            <div class="profile-grid">
                                <div class="form-field">
                                    <label for="match-additional-prompt">Matcher Prompt Instructions</label>
                                    <input
                                        id="match-additional-prompt"
                                        v-model="matchAdditionalPrompt"
                                        type="text"
                                        placeholder="e.g. Weight PostgreSQL and Docker higher"
                                    />
                                </div>
                                <div class="form-field">
                                    <label for="cv-additional-prompt">CV Tailoring Instructions</label>
                                    <input
                                        id="cv-additional-prompt"
                                        v-model="cvAdditionalPrompt"
                                        type="text"
                                        placeholder="e.g. Emphasize PostgreSQL query optimization"
                                    />
                                </div>
                            </div>
                            <div v-if="cvSessionId" class="ai-letter-actions">
                                <button type="button" class="secondary-btn btn-xs" @click="resetCvSession">
                                    New Draft Session
                                </button>
                            </div>
                        </div>
                    </details>

                    <details class="apply-dropdown ao-section-spaced">
                        <summary class="apply-dropdown-summary">
                            <span>Offline Deterministic Analyzer &amp; Readiness</span>
                            <span class="status-msg">{{ analysisResult ? `${analysisResult.cosineScore}% cosine · ${analysisResult.skillCoverage}% skills` : 'Click to inspect' }}</span>
                        </summary>
                        <div class="apply-dropdown-body">
                            <div class="ai-match-header">
                                <span class="status-msg">Offline keyword overlap &amp; readiness check</span>
                                <button type="button" class="secondary-btn btn-xs" @click="runAnalyzer">
                                    Run Analyzer
                                </button>
                            </div>
                            <div v-if="analysisResult" class="apply-analysis-body">
                                <div class="analyzer-metrics-row">
                                    <div class="metric-box">
                                        <span class="metric-label">Local Cosine Score</span>
                                        <span class="metric-value">{{ analysisResult.cosineScore }}%</span>
                                    </div>
                                    <div class="metric-box">
                                        <span class="metric-label">Skill Coverage</span>
                                        <span class="metric-value">{{ analysisResult.skillCoverage }}%</span>
                                    </div>
                                    <div class="metric-box">
                                        <span class="metric-label">Vacancy / Resume Words</span>
                                        <span class="metric-value">{{ analysisResult.vacancyWordCount }} / {{ analysisResult.resumeWordCount }}</span>
                                    </div>
                                </div>

                                <div v-if="analysisResult.seniorityCues.length || analysisResult.workFormatCues.length || analysisResult.experienceHints.length" class="analyzer-cues-row">
                                    <span v-for="c in analysisResult.seniorityCues" :key="`s-${c}`" class="vacancy-source-badge">Level: {{ c }}</span>
                                    <span v-for="c in analysisResult.workFormatCues" :key="`w-${c}`" class="vacancy-source-badge">Format: {{ c }}</span>
                                    <span v-for="c in analysisResult.experienceHints" :key="`e-${c}`" class="vacancy-source-badge">Exp: {{ c }}</span>
                                </div>

                                <div class="ai-skills-columns">
                                    <div>
                                        <div class="ai-sub-label">Covered Vacancy Skills ({{ analysisResult.coveredSkills.length }})</div>
                                        <div class="skill-chips-row">
                                            <span v-for="s in analysisResult.coveredSkills" :key="s" class="skill-chip matched">{{ s }}</span>
                                            <span v-if="!analysisResult.coveredSkills.length" class="status-msg">—</span>
                                        </div>
                                    </div>
                                    <div>
                                        <div class="ai-sub-label">Missing Vacancy Skills ({{ analysisResult.missingSkills.length }})</div>
                                        <div class="skill-chips-row">
                                            <span v-for="s in analysisResult.missingSkills" :key="s" class="skill-chip missing">{{ s }}</span>
                                            <span v-if="!analysisResult.missingSkills.length" class="status-msg">None detected</span>
                                        </div>
                                    </div>
                                </div>

                                <ul class="readiness-list">
                                    <li v-for="item in analysisResult.readiness" :key="item.label" :class="{ ok: item.ok }">
                                        <span>{{ item.ok ? '✓' : '○' }}</span>
                                        <span>{{ item.label }}</span>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </details>

                    <div class="apply-step-footer">
                        <button type="button" class="secondary-btn" @click="goToStep(1)">
                            ← Resume
                        </button>
                        <button type="button" class="primary-btn" @click="goToStep(3)">
                            Next: Cover Letter →
                        </button>
                    </div>
                </div>
            </div>

            <!-- Step 3: Cover Letter -->
            <div v-else-if="currentStep === 3" class="pwa-card">
                <div class="card-header-bar">
                    <div>
                        <h2>3. Tailored Cover Letter</h2>
                        <span class="status-msg">{{ isLetterDirty ? 'Unsaved manual edits' : 'Saved / Ready' }}</span>
                    </div>
                    <div class="ai-letter-actions">
                        <button type="button" class="secondary-btn" @click="triggerCoverUpload">
                            Upload Cover Letter
                        </button>
                        <input
                            ref="coverFileInput"
                            type="file"
                            accept=".pdf,.doc,.docx,.txt,.md"
                            class="ao-hidden-input"
                            aria-label="Upload cover letter file"
                            @change="onCoverFilePicked"
                        />
                        <button type="button" class="secondary-btn" :disabled="generating" @click="generateLetter">
                            {{ generating ? 'Generating...' : (letterText.trim() ? 'Regenerate with AI' : 'Generate with AI') }}
                        </button>
                        <button type="button" class="primary-btn" :disabled="savingLetter" @click="saveLetterDraft(true)">
                            {{ savingLetter ? 'Saving...' : 'Save Draft' }}
                        </button>
                    </div>
                </div>

                <div v-if="coverLetterFileName" class="apply-attached-bar">
                    <span class="attached-file-pill">Attached Cover Letter File: {{ coverLetterFileName }}</span>
                    <button type="button" class="secondary-btn btn-xs" @click="clearCoverFile">Remove File</button>
                </div>

                <div class="ai-letter-panel">
                    <label for="apply-letter-textarea" class="sr-only">Tailored Cover Letter Draft</label>
                    <textarea
                        id="apply-letter-textarea"
                        v-model="letterText"
                        rows="8"
                        placeholder="Write your cover letter, click Generate with AI, or upload a .txt / .md / .pdf / .docx cover letter above..."
                    ></textarea>
                    <div class="ai-match-header">
                        <span class="status-msg">{{ letterWordCount }} words</span>
                        <span class="status-msg">{{ letterStatus }}</span>
                    </div>
                </div>

                <details class="apply-dropdown ao-section-spaced">
                    <summary class="apply-dropdown-summary">
                        <span>Letter Template, Prompt &amp; Export Options</span>
                        <span class="status-msg">{{ letterTemplateStyle }}</span>
                    </summary>
                    <div class="apply-dropdown-body">
                        <div class="profile-grid">
                            <div class="form-field">
                                <label for="letter-template-select">Cover Letter Template</label>
                                <select id="letter-template-select" v-model="letterTemplateStyle" class="form-select">
                                    <option v-for="tpl in LETTER_TEMPLATES" :key="tpl.id" :value="tpl.id">{{ tpl.label }}</option>
                                </select>
                            </div>
                            <div class="form-field">
                                <label for="letter-additional-prompt">Additional Prompting Instructions</label>
                                <input
                                    id="letter-additional-prompt"
                                    v-model="letterAdditionalPrompt"
                                    type="text"
                                    placeholder="e.g. Keep under 180 words and emphasize leadership"
                                />
                            </div>
                        </div>
                        <div class="ai-letter-actions">
                            <button type="button" class="secondary-btn btn-xs" @click="exportCoverLetter('pdf')">Export Letter PDF</button>
                            <button type="button" class="secondary-btn btn-xs" @click="exportCoverLetter('doc')">Export Letter .doc</button>
                            <button
                                v-if="letterSessionId"
                                type="button"
                                class="secondary-btn btn-xs"
                                @click="resetLetterSession"
                            >
                                New Letter Session
                            </button>
                        </div>
                    </div>
                </details>

                <details v-if="canUseClientVision" class="apply-dropdown ao-section-spaced">
                    <summary class="apply-dropdown-summary">
                        <span>Client-Side Vision Assistant (Local / BYOK Model Only)</span>
                        <span class="status-msg">Optional screenshot helper</span>
                    </summary>
                    <div class="apply-dropdown-body">
                        <p class="status-msg" style="margin: 0;">
                            Images stay strictly between your browser and your chosen client Vision model — never uploaded to AutoOffer backend.
                        </p>
                        <div class="file-upload-row">
                            <input type="file" accept="image/*" aria-label="Analyze job screenshot locally" @change="onClientVisionImage" />
                            <span class="status-msg">{{ visionStatus }}</span>
                        </div>
                        <pre v-if="visionOutput" class="ai-history-response">{{ visionOutput }}</pre>
                    </div>
                </details>

                <div class="apply-step-footer">
                    <button type="button" class="secondary-btn" @click="goToStep(2)">
                        ← Match &amp; Tailor
                    </button>
                    <button type="button" class="primary-btn" @click="goToStep(4)">
                        Next: Review &amp; Submit →
                    </button>
                </div>
            </div>

            <!-- Step 4: Autofill Preview & Submit -->
            <div v-else class="pwa-card">
                <div class="card-header-bar">
                    <div>
                        <h2>4. Autofill Preview &amp; Submission</h2>
                        <span class="status-msg">Verify contact data, fill form, and record application</span>
                    </div>
                </div>

                <div class="apply-preview-panel">
                    <div class="apply-preview-grid">
                        <div v-for="f in previewFields" :key="f.label" class="apply-preview-item" :class="{ 'full-width': f.full }">
                            <span class="apply-preview-label">{{ f.label }}</span>
                            <span class="apply-preview-value">{{ f.value }}</span>
                        </div>
                    </div>
                </div>

                <div v-if="captchaDetected" class="apply-captcha-alert ao-section-spaced">
                    <div>
                        <strong>Captcha Detected</strong>
                        <p class="status-msg">Solve the captcha in the focused application tab, then click Resume Autofill.</p>
                    </div>
                    <button type="button" class="primary-btn" :disabled="filling" @click="executeAutofill(autofillTabId)">
                        Resume Autofill
                    </button>
                </div>

                <details class="apply-dropdown ao-section-spaced">
                    <summary class="apply-dropdown-summary">
                        <span>Submission Mode &amp; Form Field Mapping</span>
                        <span class="status-msg">{{ submissionMode === 'manual' ? 'Manual' : 'Semi-Automated' }}</span>
                    </summary>
                    <div class="apply-dropdown-body">
                        <div class="form-field">
                            <label for="apply-mode-select">Submission Mode</label>
                            <select id="apply-mode-select" v-model="submissionMode" class="form-select">
                                <option value="semi_automated">Semi-Automated · Autofill &amp; Review</option>
                                <option value="manual">Manual · Open Posting Only</option>
                            </select>
                        </div>
                        <FormMapPanel :vacancy="activeVacancy" :profile-id="selectedProfileId" />
                    </div>
                </details>

                <div class="profile-actions-bar">
                    <button type="button" class="secondary-btn" @click="goToStep(3)">
                        ← Cover Letter
                    </button>
                    <button type="button" class="secondary-btn" :disabled="filling" @click="executeAutofill(null)">
                        {{ submissionMode === 'manual' ? 'Open Application Page' : 'Fill Application Form' }}
                    </button>
                    <button type="button" class="primary-btn" :disabled="submitting" @click="confirmAndSubmit">
                        {{ submitting ? 'Submitting...' : 'Confirm and Submit' }}
                    </button>
                    <span class="status-msg">{{ applyStatus }}</span>
                </div>
            </div>

            <iframe ref="printFrame" title="Document Print Frame" class="ao-print-frame"></iframe>
        </template>
    </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
    analyzeImageWithClientModel,
    evaluateVacancyMatch,
    generateCoverLetter,
    sanitizeTextForAi,
    supportsClientVisionModel,
    tailorResumeWithClientAi,
} from '../../../extension/aiClient.js';
import { db } from '../../../extension/database/database.js';
import FormMapPanel from '../components/FormMapPanel.vue';
import { callBackendAiTask, resetBackendAiSession } from '../services/backendAiClient.js';
import { LETTER_TEMPLATES, RESUME_TEMPLATES } from '../services/documentTemplates.js';
import {
    exportCoverLetterAsPdf,
    exportCoverLetterAsWord,
    exportResumeAsMarkdown,
    exportResumeAsPdf,
    exportResumeAsWord,
} from '../services/resumeExport.js';
import { computeSimilarityMetrics } from '../services/textDiff.js';
import {
    createApplication,
    ensureDefaultProfile,
    getCoverLetterForVacancy,
    getMatchResult,
    newId,
    nowIso,
    saveCoverLetter,
    saveMatchResult,
} from '../../../extension/database/repository.js';
import { callExtension } from '../services/bridge.js';
import { extractTextFromFile } from '../services/documentExtractor.js';
import { logger } from '../services/logger.js';
import { analyzeVacancyAndResume, detectSkillsFromText } from '../services/vacancyAnalyzer.js';
import { useAppStore } from '../stores/appStore.js';
import { base64ToBlob, fileToBase64, formatDate, isSafeHttpUrl, toStringArray } from '../utils/helpers.js';

const route = useRoute();
const router = useRouter();
const store = useAppStore();

const resumeFileInput = ref(null);
const coverFileInput = ref(null);

const selectedVacancyId = ref('');
const fallbackVacancy = ref(null);
const selectedProfileId = ref('');
const selectedResumeId = ref('');
const showDescription = ref(false);
const currentStep = ref(1);

const APPLY_STEPS = [
    { id: 1, label: 'Resume' },
    { id: 2, label: 'Match & Tailor' },
    { id: 3, label: 'Cover Letter' },
    { id: 4, label: 'Submit' },
];

const matchResult = ref(null);
const analysisResult = ref(null);
const letterText = ref('');
const lastLoadedText = ref('');
const coverLetterId = ref(null);
const coverLetterFileName = ref('');
const coverLetterPendingFile = ref(null);

const submissionMode = ref(store.settings.submission_mode || 'semi_automated');
const evaluating = ref(false);
const generating = ref(false);
const tailoringCv = ref(false);
const savingLetter = ref(false);
const uploadingResume = ref(false);
const filling = ref(false);
const submitting = ref(false);
const captchaDetected = ref(false);
const autofillTabId = ref(null);
const printFrame = ref(null);

const aiStageLabel = ref('');
const matchAdditionalPrompt = ref('');
const cvStrategy = ref('add_same_skill_bullets');
const cvAdditionalPrompt = ref('');
const cvSessionId = ref(null);
const tailoredCvResult = ref(null);
const selectedResumeTemplate = ref('classic_ats');
const letterTemplateStyle = ref('formal_corporate');
const letterAdditionalPrompt = ref('');
const letterSessionId = ref(null);
const visionStatus = ref('');
const visionOutput = ref('');

const matcherStatus = ref('');
const letterStatus = ref('');
const applyStatus = ref('');

const resumeUploadForm = reactive({
    visible: false,
    title: '',
    skills: '',
    plainText: '',
    fileName: '',
    mimeType: '',
    fileDataB64: '',
});

const activeVacancy = computed(() => {
    if (!selectedVacancyId.value) return null;
    return store.vacancies.find((v) => v.id === selectedVacancyId.value) || fallbackVacancy.value || null;
});

const companyLabel = computed(() => (activeVacancy.value ? store.resolveCompanyLabel(activeVacancy.value) : null));
const sourceLabel = computed(() => (activeVacancy.value ? store.resolveSourceLabel(activeVacancy.value) : 'Direct'));
const safeUrl = computed(() => (activeVacancy.value && isSafeHttpUrl(activeVacancy.value.url) ? activeVacancy.value.url : null));
const existingApp = computed(() => (activeVacancy.value ? store.applicationsByVacancy.get(activeVacancy.value.id) : null));
const descriptionLines = computed(() =>
    String(activeVacancy.value?.description || 'No full description stored locally.')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
);

const activeResume = computed(() => store.profileResumes.find((r) => r.id === selectedResumeId.value) || null);
const activeProfileObj = computed(
    () => store.profiles.find((p) => p.profile_id === selectedProfileId.value) || store.activeProfile || {}
);

const progressPercent = computed(() => Math.round((currentStep.value / APPLY_STEPS.length) * 100));

function isStepDone(stepId) {
    if (stepId === 1) return Boolean(activeResume.value);
    if (stepId === 2) return Boolean(matchResult.value || tailoredCvResult.value || analysisResult.value);
    if (stepId === 3) return Boolean(letterText.value.trim() || coverLetterFileName.value);
    if (stepId === 4) return Boolean(existingApp.value && existingApp.value.status !== 'Draft');
    return false;
}

function goToStep(stepId) {
    currentStep.value = Math.max(1, Math.min(APPLY_STEPS.length, stepId));
}

const useBackendAi = computed(
    () => store.settings.use_backend_ai !== false && !store.settings.private_use_only
);

const activeClientAiConfig = computed(
    () => store.aiConfigs.find((c) => c.is_active) || store.aiConfigs[0] || null
);

const canUseClientVision = computed(
    () => !useBackendAi.value && supportsClientVisionModel(activeClientAiConfig.value)
);

const activeAiLabel = computed(() => {
    if (useBackendAi.value) return 'AutoOffer Backend AI Orchestrator';
    const cfg = activeClientAiConfig.value;
    if (!cfg) return 'Offline Local Cosine';
    return `Client-Direct · ${cfg.provider_name} · ${cfg.model_name}`;
});

const tailoredCvMetrics = computed(() => {
    const orig = activeResume.value?.plain_text || '';
    const mod = tailoredCvResult.value?.tailored_plain_text || orig;
    return computeSimilarityMetrics(orig, mod);
});

const isLetterDirty = computed(
    () =>
        letterText.value !== lastLoadedText.value ||
        Boolean(coverLetterPendingFile.value?.file_data_b64 || coverLetterPendingFile.value?.clear_file)
);
const letterWordCount = computed(() => {
    const t = letterText.value.trim();
    return t ? t.split(/\s+/).length : 0;
});

const previewFields = computed(() => {
    const p = activeProfileObj.value || {};
    return [
        { label: 'First Name', value: p.first_name || '—', full: false },
        { label: 'Last Name', value: p.last_name || '—', full: false },
        { label: 'Email', value: p.email || '—', full: false },
        { label: 'Phone', value: p.phone || '—', full: false },
        { label: 'Location', value: p.location || '—', full: false },
        { label: 'Links', value: p.links || '—', full: true },
    ];
});

watch(
    () => [route.params.vacancyId, store.vacancies],
    async ([paramId]) => {
        const cleanId = typeof paramId === 'string' && paramId.trim() ? paramId.trim() : '';
        if (cleanId) {
            selectedVacancyId.value = cleanId;
            if (!store.vacancies.some((v) => v.id === cleanId)) {
                fallbackVacancy.value = (await db.local_vacancies.get(cleanId)) || null;
            } else {
                fallbackVacancy.value = null;
            }
        } else if (store.vacancies.length && !selectedVacancyId.value) {
            selectedVacancyId.value = store.vacancies[0].id;
            fallbackVacancy.value = null;
        }
    },
    { immediate: true }
);

watch(
    () => [store.activeProfileId, store.profiles],
    () => {
        if (!selectedProfileId.value || !store.profiles.some((p) => p.profile_id === selectedProfileId.value)) {
            selectedProfileId.value = store.activeProfileId || store.profiles[0]?.profile_id || '';
        }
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
    () => activeVacancy.value?.id,
    () => {
        currentStep.value = 1;
        showDescription.value = false;
    },
    { immediate: true }
);

watch(
    () => [activeVacancy.value?.id, selectedResumeId.value],
    async () => {
        analysisResult.value = null;
        matcherStatus.value = '';
        letterStatus.value = '';
        applyStatus.value = '';
        captchaDetected.value = false;
        autofillTabId.value = null;
        submissionMode.value = store.settings.submission_mode || 'semi_automated';
        await loadStateForVacancyAndResume();
    },
    { immediate: true }
);

async function onVacancySwitch() {
    if (!selectedVacancyId.value) return;
    await router.replace(`/apply/${selectedVacancyId.value}`);
}

async function onProfileSwitch() {
    store.activeProfileId = selectedProfileId.value || null;
    await store.loadResumes();
    selectedResumeId.value = store.activeResumeId || store.profileResumes[0]?.id || '';
    await loadStateForVacancyAndResume();
}

async function onResumeChanged() {
    store.activeResumeId = selectedResumeId.value || null;
    await loadStateForVacancyAndResume();
}

async function loadStateForVacancyAndResume() {
    const vac = activeVacancy.value;
    if (!vac) {
        matchResult.value = null;
        letterText.value = '';
        lastLoadedText.value = '';
        coverLetterId.value = null;
        coverLetterFileName.value = '';
        coverLetterPendingFile.value = null;
        return;
    }

    let m = null;
    let d = null;
    if (store.isExtensionConnected) {
        try {
            if (selectedResumeId.value) {
                const matches = await callExtension('get_match_results', { vacancyId: vac.id });
                m = matches.find((x) => x.resume_id === selectedResumeId.value) || null;
            }
            const letters = await callExtension('get_cover_letters', { vacancyId: vac.id });
            d = (selectedResumeId.value ? letters.find((c) => c.resume_id === selectedResumeId.value) : null) || letters[0] || null;
        } catch (err) {
            logger.warn('ReviewApplyPage.loadStateForVacancyAndResume', 'Failed loading extension AI state; using local cache', err);
        }
    }

    const profId = selectedProfileId.value || store.activeProfileId || (await ensureDefaultProfile()).id;
    matchResult.value =
        selectedResumeId.value ? m || (await getMatchResult(vac.id, selectedResumeId.value)) || null : null;
    d = d || (await getCoverLetterForVacancy(profId, vac.id, selectedResumeId.value || null));

    coverLetterId.value = d?.id || null;
    lastLoadedText.value = d?.plain_text || '';
    letterText.value = lastLoadedText.value;
    coverLetterFileName.value = d?.file_name || '';
    coverLetterPendingFile.value = null;
}

function triggerResumeUpload() {
    resumeFileInput.value?.click();
}

async function onResumeFilePicked(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
        store.notify(`File "${file.name}" exceeds the 10 MB limit.`, 'error');
        return;
    }

    try {
        const b64 = await fileToBase64(file);
        const extracted = await extractTextFromFile(file).catch((err) => {
            logger.warn('ReviewApplyPage.onResumeFilePicked', 'Text extraction fallback', err);
            return { text: '', method: 'none' };
        });
        const text = extracted.text || '';
        const detectedSkills = text ? detectSkillsFromText(text) : [];
        resumeUploadForm.fileName = file.name;
        resumeUploadForm.mimeType = file.type || 'application/octet-stream';
        resumeUploadForm.fileDataB64 = b64;
        resumeUploadForm.title = file.name.replace(/\.[^.]+$/, '').slice(0, 150) || 'Uploaded Resume';
        resumeUploadForm.plainText = text;
        resumeUploadForm.skills = detectedSkills.join(', ');
        resumeUploadForm.visible = true;
    } catch (err) {
        logger.error('ReviewApplyPage.onResumeFilePicked', err);
        store.notify(`Could not read "${file.name}": ${err.message}`, 'error');
    }
}

function cancelResumeUpload() {
    resumeUploadForm.visible = false;
    resumeUploadForm.fileDataB64 = '';
}

async function saveUploadedResume(mode) {
    const profId = selectedProfileId.value || store.activeProfileId || (await ensureDefaultProfile()).id;
    store.activeProfileId = profId;

    const existing = mode === 'attach' ? activeResume.value : null;
    const title = (existing ? existing.title : resumeUploadForm.title.trim()) || 'Uploaded Resume';
    const skills = existing
        ? [...new Set([...(existing.skills || []), ...toStringArray(resumeUploadForm.skills)])]
        : toStringArray(resumeUploadForm.skills);
    const plainText =
        resumeUploadForm.plainText.trim() ||
        existing?.plain_text ||
        [title, skills.length ? `Skills: ${skills.join(', ')}` : '', `Attached file: ${resumeUploadForm.fileName}`]
            .filter(Boolean)
            .join('\n\n');

    uploadingResume.value = true;
    try {
        await store.saveResume(
            {
                id: existing ? existing.id : newId(),
                profile_id: profId,
                title,
                summary: existing?.summary || null,
                plain_text: plainText,
                skills,
            },
            {
                file_name: resumeUploadForm.fileName,
                mime_type: resumeUploadForm.mimeType,
                file_data_b64: resumeUploadForm.fileDataB64,
                clear_file: false,
            }
        );
        selectedResumeId.value = store.activeResumeId || '';
        resumeUploadForm.visible = false;
        resumeUploadForm.fileDataB64 = '';
        await ensureDraftApplication({ resume_id: selectedResumeId.value || null });
        store.notify(
            mode === 'attach'
                ? `Attached "${resumeUploadForm.fileName}" to resume variant.`
                : `Created resume variant "${title}".`,
            'success'
        );
    } catch (err) {
        logger.error('ReviewApplyPage.saveUploadedResume', err);
        store.notify(`Could not save uploaded resume: ${err.message}`, 'error');
    } finally {
        uploadingResume.value = false;
    }
}

function runAnalyzer() {
    if (!activeVacancy.value) return;
    analysisResult.value = analyzeVacancyAndResume(activeVacancy.value, activeResume.value, {
        profile: activeProfileObj.value,
        coverLetterText: letterText.value,
        coverLetterFileName: coverLetterFileName.value,
    });
    store.notify(
        `Analyzer complete: ${analysisResult.value.cosineScore}% local match, ${analysisResult.value.skillCoverage}% skill coverage.`,
        'info'
    );
}

function getEndpointLabel() {
    const cfg = store.aiConfigs.find((c) => c.is_active) || store.aiConfigs[0];
    return cfg?.api_endpoint || cfg?.provider_name || 'AI Provider';
}

async function runWithConsent(fn, endpointLabel) {
    try {
        return await fn();
    } catch (err) {
        if (err.code === 'AI_CONSENT_REQUIRED' || String(err.message).includes('GDPR opt-in consent')) {
            const ok = await store.requestAiConsent(endpointLabel);
            if (!ok) throw new Error('AI processing cancelled: consent not granted.');
            return await fn();
        }
        throw err;
    }
}

function formatAiError(actionLabel, err) {
    const msg = err?.message || 'Unknown AI error';
    if (msg.includes('API key') || msg.includes('401') || msg.includes('403')) {
        return `${actionLabel} failed: ${msg}. Open Settings to verify your API key or switch to Offline Local Similarity.`;
    }
    if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
        return `${actionLabel} failed: cannot reach AI endpoint (${getEndpointLabel()}). Check the endpoint URL or ensure your local model server is running.`;
    }
    return `${actionLabel} failed: ${msg}`;
}

async function runMatcher() {
    const vac = activeVacancy.value;
    const resume = activeResume.value;
    if (!vac) {
        matcherStatus.value = 'No vacancy selected for evaluation.';
        return;
    }
    if (!resume) {
        matcherStatus.value = 'Select or upload a resume variant first.';
        store.notify(matcherStatus.value, 'warning');
        return;
    }
    evaluating.value = true;
    aiStageLabel.value = 'preprocessing';
    matcherStatus.value = 'Running compatibility matcher...';
    try {
        let res;
        const personalData = await db.personal_data.where('profile_id').equals(resume.profile_id).first();
        if (useBackendAi.value) {
            const vacText = sanitizeTextForAi(`${vac.full_position_name || ''}\n\n${vac.description || ''}`, personalData);
            const resText = sanitizeTextForAi(`${resume.title || ''}\nSkills: ${(resume.skills || []).join(', ')}\n\n${resume.plain_text || ''}`, personalData);
            const backendRes = await callBackendAiTask(
                store.settings.server_base_url,
                '/api/ai/match',
                {
                    vacancyId: vac.id,
                    positionName: vac.full_position_name || null,
                    vacancyText: vacText,
                    resumeText: resText,
                    additionalPrompt: matchAdditionalPrompt.value.trim(),
                    preferences: { ...store.aiPreferences, responseFormat: 'json' },
                },
                { stream: true, onStage: (s) => { aiStageLabel.value = s; } }
            );
            const sOut = backendRes.structuredOutput || {};
            res = {
                vacancy_id: vac.id,
                resume_id: resume.id,
                score: Math.round(Math.min(100, Math.max(0, Number(sOut.score) || 0))),
                matched_skills: Array.isArray(sOut.matched_skills) ? sOut.matched_skills : [],
                missing_skills: Array.isArray(sOut.missing_skills) ? sOut.missing_skills : [],
                model: backendRes.modelUsed,
            };
            await saveMatchResult(res).catch(() => {});
            await store.recordAiCall({
                id: backendRes.callId,
                task_type: 'match',
                execution_path: 'backend',
                provider_name: backendRes.providerName,
                model_used: backendRes.modelUsed,
                template_code: backendRes.templateCode,
                user_prompt: matchAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: backendRes.responseText,
                citations: backendRes.citations,
                tools_used: backendRes.toolsUsed,
                prompt_tokens: backendRes.promptTokens,
                completion_tokens: backendRes.completionTokens,
                estimated_cost_usd: backendRes.estimatedCostUsd,
                latency_ms: backendRes.latencyMs,
                fallback_used: backendRes.fallbackUsed,
            });
        } else if (store.isExtensionConnected) {
            res = await runWithConsent(
                () => callExtension('ai_evaluate_match', { vacancyId: vac.id, resumeId: resume.id, vacancy: vac, resume }, 45000),
                getEndpointLabel()
            );
            await saveMatchResult(res).catch((err) => logger.warn('ReviewApplyPage.runMatcher', 'Failed caching match result locally', err));
            await store.recordAiCall({
                task_type: 'match',
                execution_path: res.model === 'local-cosine' ? 'local_cosine' : 'client_direct',
                model_used: res.model || 'local-cosine',
                template_code: 'match_score',
                user_prompt: matchAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: JSON.stringify(res),
            });
        } else {
            res = await evaluateVacancyMatch(vac, resume, {
                personalData,
                requestConsentFn: () => store.requestAiConsent(getEndpointLabel()),
            });
            await store.recordAiCall({
                task_type: 'match',
                execution_path: res.model === 'local-cosine' ? 'local_cosine' : 'client_direct',
                model_used: res.model || 'local-cosine',
                template_code: 'match_score',
                user_prompt: matchAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: JSON.stringify(res),
            });
        }
        matchResult.value = res;
        matcherStatus.value = `Match evaluated: ${res.score}%.`;
        await ensureDraftApplication({
            resume_id: resume.id,
            match_score: res.score != null ? Math.round(Number(res.score)) : null,
        });
    } catch (err) {
        matcherStatus.value = formatAiError('Matcher', err);
        store.notify(matcherStatus.value, 'error', 6000);
    } finally {
        evaluating.value = false;
        aiStageLabel.value = '';
    }
}

async function runCvTailoring() {
    const vac = activeVacancy.value;
    const resume = activeResume.value;
    if (!vac || !resume) {
        store.notify('Select a vacancy and resume variant first.', 'warning');
        return;
    }
    tailoringCv.value = true;
    aiStageLabel.value = 'tailoring_cv';
    try {
        const personalData = await db.personal_data.where('profile_id').equals(resume.profile_id).first();
        let res;
        if (useBackendAi.value) {
            const vacText = sanitizeTextForAi(`${vac.full_position_name || ''}\n\n${vac.description || ''}`, personalData);
            const resText = sanitizeTextForAi(`${resume.title || ''}\nSkills: ${(resume.skills || []).join(', ')}\n\n${resume.plain_text || ''}`, personalData);
            const backendRes = await callBackendAiTask(
                store.settings.server_base_url,
                '/api/ai/tailor-cv',
                {
                    sessionId: cvSessionId.value,
                    vacancyId: vac.id,
                    strategy: cvStrategy.value,
                    vacancyText: vacText,
                    originalResumeText: resText,
                    additionalPrompt: cvAdditionalPrompt.value.trim(),
                    preferences: { ...store.aiPreferences, responseFormat: 'json' },
                },
                { stream: true, onStage: (s) => { aiStageLabel.value = s; } }
            );
            cvSessionId.value = backendRes.sessionId;
            const sOut = backendRes.structuredOutput || {};
            res = {
                tailored_summary: sOut.tailored_summary || resume.summary || '',
                added_bullets: Array.isArray(sOut.added_bullets) ? sOut.added_bullets : [],
                tailored_plain_text: sOut.tailored_plain_text || resume.plain_text || '',
                change_rationale: Array.isArray(sOut.change_rationale) ? sOut.change_rationale : [],
                model: backendRes.modelUsed,
            };
            const diffStats = computeSimilarityMetrics(resume.plain_text || '', res.tailored_plain_text);
            await store.recordAiCall({
                id: backendRes.callId,
                task_type: 'cv_tailor',
                execution_path: 'backend',
                provider_name: backendRes.providerName,
                model_used: backendRes.modelUsed,
                template_code: cvStrategy.value,
                user_prompt: cvAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: backendRes.responseText,
                diff_summary: `${diffStats.similarityPct}% similar / ${diffStats.driftPct}% drift (+${diffStats.addedLines}/-${diffStats.removedLines})`,
                citations: backendRes.citations,
                tools_used: backendRes.toolsUsed,
                prompt_tokens: backendRes.promptTokens,
                completion_tokens: backendRes.completionTokens,
                estimated_cost_usd: backendRes.estimatedCostUsd,
                latency_ms: backendRes.latencyMs,
                fallback_used: backendRes.fallbackUsed,
            });
        } else {
            res = await tailorResumeWithClientAi(vac, resume, {
                strategy: cvStrategy.value,
                additionalPrompt: cvAdditionalPrompt.value.trim(),
                personalData,
                requestConsentFn: () => store.requestAiConsent(getEndpointLabel()),
            });
            const diffStats = computeSimilarityMetrics(resume.plain_text || '', res.tailored_plain_text);
            await store.recordAiCall({
                task_type: 'cv_tailor',
                execution_path: res.model === 'local-cosine' ? 'local_cosine' : 'client_direct',
                model_used: res.model || 'local-cosine',
                template_code: cvStrategy.value,
                user_prompt: cvAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: res.tailored_plain_text,
                diff_summary: `${diffStats.similarityPct}% similar / ${diffStats.driftPct}% drift (+${diffStats.addedLines}/-${diffStats.removedLines})`,
            });
        }
        tailoredCvResult.value = res;
        store.notify('CV tailored — inspect the diff and drift score below.', 'success');
    } catch (err) {
        store.notify(formatAiError('CV Tailoring', err), 'error', 6000);
    } finally {
        tailoringCv.value = false;
        aiStageLabel.value = '';
    }
}

async function resetCvSession() {
    if (cvSessionId.value && useBackendAi.value) {
        await resetBackendAiSession(store.settings.server_base_url, cvSessionId.value).catch(() => {});
    }
    cvSessionId.value = null;
    tailoredCvResult.value = null;
    cvAdditionalPrompt.value = '';
}

async function resetLetterSession() {
    if (letterSessionId.value && useBackendAi.value) {
        await resetBackendAiSession(store.settings.server_base_url, letterSessionId.value).catch(() => {});
    }
    letterSessionId.value = null;
    letterAdditionalPrompt.value = '';
}

async function saveTailoredResumeAsVariant() {
    const resume = activeResume.value;
    const tailored = tailoredCvResult.value;
    if (!resume || !tailored) return;
    await store.saveResume({
        id: newId(),
        profile_id: resume.profile_id,
        title: `${resume.title} · Tailored (${activeVacancy.value?.full_position_name || 'Role'})`.slice(0, 150),
        summary: tailored.tailored_summary || resume.summary || null,
        plain_text: tailored.tailored_plain_text,
        skills: resume.skills || [],
    });
    selectedResumeId.value = store.activeResumeId || '';
    store.notify('Saved tailored CV as a new local resume variant.', 'success');
}

function exportTailoredResume(format) {
    const resume = activeResume.value;
    const tailored = tailoredCvResult.value;
    if (!resume || !tailored) return;
    const payload = {
        profile: activeProfileObj.value || {},
        templateId: selectedResumeTemplate.value,
        resume: {
            title: resume.title,
            summary: tailored.tailored_summary || resume.summary,
            plain_text: tailored.tailored_plain_text,
            skills: resume.skills || [],
        },
    };
    if (format === 'pdf') exportResumeAsPdf(payload, printFrame.value);
    else if (format === 'doc') exportResumeAsWord(payload);
    else exportResumeAsMarkdown(payload);
}

function exportCoverLetter(format) {
    const payload = {
        profile: activeProfileObj.value || {},
        vacancyTitle: activeVacancy.value?.full_position_name || '',
        companyName: companyLabel.value || '',
        bodyText: letterText.value,
        templateId: letterTemplateStyle.value,
    };
    if (format === 'pdf') exportCoverLetterAsPdf(payload, printFrame.value);
    else exportCoverLetterAsWord(payload);
}

async function onClientVisionImage(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !canUseClientVision.value) return;
    visionStatus.value = 'Analyzing screenshot locally with client Vision model...';
    try {
        const b64 = await fileToBase64(file);
        const out = await analyzeImageWithClientModel({
            imageBase64: b64,
            mimeType: file.type || 'image/png',
            userPrompt: 'Extract key role requirements or form layout notes from this screenshot.',
            requestConsentFn: () => store.requestAiConsent(getEndpointLabel()),
        });
        visionOutput.value = out.content;
        visionStatus.value = `Analyzed via ${out.model} (image never sent to AutoOffer server).`;
    } catch (err) {
        visionStatus.value = err.message;
        store.notify(err.message, 'error');
    }
}

function triggerCoverUpload() {
    coverFileInput.value?.click();
}

async function onCoverFilePicked(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
        store.notify(`File "${file.name}" exceeds the 10 MB limit.`, 'error');
        return;
    }
    try {
        const b64 = await fileToBase64(file);
        const extracted = await extractTextFromFile(file).catch((err) => {
            logger.warn('ReviewApplyPage.onCoverFilePicked', 'Text extraction fallback', err);
            return { text: '', method: 'none' };
        });
        if (extracted.text) {
            if (!isLetterDirty.value || !letterText.value.trim() || confirm('Replace current cover letter text with uploaded file contents?')) {
                letterText.value = extracted.text;
            }
        }
        coverLetterPendingFile.value = {
            file_name: file.name,
            mime_type: file.type || 'application/octet-stream',
            file_data_b64: b64,
            clear_file: false,
        };
        coverLetterFileName.value = file.name;
        await saveLetterDraft(false, true);
        letterStatus.value = `Uploaded cover letter "${file.name}".`;
        store.notify(`Cover letter "${file.name}" uploaded and saved.`, 'success');
    } catch (err) {
        logger.error('ReviewApplyPage.onCoverFilePicked', err);
        letterStatus.value = `Could not upload "${file.name}": ${err.message}`;
        store.notify(letterStatus.value, 'error');
    }
}

async function clearCoverFile() {
    coverLetterPendingFile.value = { clear_file: true };
    coverLetterFileName.value = '';
    await saveLetterDraft(false, true);
    letterStatus.value = 'Attached cover letter file removed.';
}

async function generateLetter() {
    const vac = activeVacancy.value;
    const resume = activeResume.value;
    if (!vac) {
        letterStatus.value = 'No vacancy selected.';
        return;
    }
    if (!resume) {
        letterStatus.value = 'Select or upload a resume variant first.';
        store.notify(letterStatus.value, 'warning');
        return;
    }
    if (letterText.value !== lastLoadedText.value && letterText.value.trim() && !confirm('You have manually edited the cover letter. Overwrite your edits?')) {
        return;
    }
    generating.value = true;
    aiStageLabel.value = 'generating_letter';
    letterStatus.value = 'Generating tailored cover letter...';
    try {
        let draft;
        const personalData = await db.personal_data.where('profile_id').equals(resume.profile_id).first();
        if (useBackendAi.value) {
            const vacText = sanitizeTextForAi(`${vac.full_position_name || ''}\n\n${vac.description || ''}`, personalData);
            const resText = sanitizeTextForAi(`${resume.title || ''}\nSkills: ${(resume.skills || []).join(', ')}\n\n${resume.plain_text || ''}`, personalData);
            const backendRes = await callBackendAiTask(
                store.settings.server_base_url,
                '/api/ai/tailor-letter',
                {
                    sessionId: letterSessionId.value,
                    vacancyId: vac.id,
                    templateStyle: letterTemplateStyle.value,
                    vacancyText: vacText,
                    resumeText: resText,
                    currentDraftText: letterText.value.trim(),
                    additionalPrompt: letterAdditionalPrompt.value.trim(),
                    preferences: { ...store.aiPreferences, responseFormat: 'markdown' },
                },
                { stream: true, onStage: (s) => { aiStageLabel.value = s; } }
            );
            letterSessionId.value = backendRes.sessionId;
            draft = await saveCoverLetter({
                id: coverLetterId.value || null,
                profile_id: resume.profile_id,
                vacancy_id: vac.id,
                resume_id: resume.id,
                title: `Cover Letter - ${vac.full_position_name || 'Application'}`.slice(0, 150),
                plain_text: backendRes.responseText,
                skill_ids: Array.isArray(resume.skill_ids) ? resume.skill_ids : [],
            });
            await store.recordAiCall({
                id: backendRes.callId,
                task_type: 'cover_letter',
                execution_path: 'backend',
                provider_name: backendRes.providerName,
                model_used: backendRes.modelUsed,
                template_code: letterTemplateStyle.value,
                user_prompt: letterAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: backendRes.responseText,
                citations: backendRes.citations,
                tools_used: backendRes.toolsUsed,
                prompt_tokens: backendRes.promptTokens,
                completion_tokens: backendRes.completionTokens,
                estimated_cost_usd: backendRes.estimatedCostUsd,
                latency_ms: backendRes.latencyMs,
                fallback_used: backendRes.fallbackUsed,
            });
        } else if (store.isExtensionConnected) {
            draft = await runWithConsent(
                () => callExtension('ai_generate_cover_letter', { vacancyId: vac.id, resumeId: resume.id, existingDraftId: coverLetterId.value, vacancy: vac, resume }, 45000),
                getEndpointLabel()
            );
            const { file_data_b64, ...rest } = draft;
            const localRec = {
                ...rest,
                ...(file_data_b64 ? { file_data: base64ToBlob(file_data_b64, draft.mime_type) } : {}),
            };
            await db.cover_letters.put(localRec).catch((err) => logger.warn('ReviewApplyPage.generateLetter', 'Failed caching cover letter locally', err));
            await store.recordAiCall({
                task_type: 'cover_letter',
                execution_path: activeClientAiConfig.value ? 'client_direct' : 'local_cosine',
                model_used: activeClientAiConfig.value?.model_name || 'local-cosine',
                template_code: letterTemplateStyle.value,
                user_prompt: letterAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: draft.plain_text,
            });
        } else {
            draft = await generateCoverLetter(vac, resume, {
                personalData,
                existingDraftId: coverLetterId.value,
                isDirty: false,
                templateStyle: letterTemplateStyle.value,
                additionalPrompt: letterAdditionalPrompt.value.trim(),
                requestConsentFn: () => store.requestAiConsent(getEndpointLabel()),
            });
            await store.recordAiCall({
                task_type: 'cover_letter',
                execution_path: activeClientAiConfig.value ? 'client_direct' : 'local_cosine',
                model_used: activeClientAiConfig.value?.model_name || 'local-cosine',
                template_code: letterTemplateStyle.value,
                user_prompt: letterAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: draft.plain_text,
            });
        }
        coverLetterId.value = draft.id;
        lastLoadedText.value = draft.plain_text || '';
        letterText.value = lastLoadedText.value;
        await ensureDraftApplication({
            resume_id: resume.id,
            cover_letter_id: draft.id,
        });
        letterStatus.value = 'Cover letter generated.';
    } catch (err) {
        letterStatus.value = formatAiError('Cover letter generation', err);
        store.notify(letterStatus.value, 'error', 6000);
    } finally {
        generating.value = false;
        aiStageLabel.value = '';
    }
}

async function ensureDraftApplication({ resume_id = undefined, cover_letter_id = undefined, match_score = undefined } = {}) {
    const vac = activeVacancy.value;
    if (!vac) return;
    const profId =
        activeProfileObj.value?.profile_id ||
        selectedProfileId.value ||
        store.activeProfileId ||
        (await ensureDefaultProfile()).id;

    const nextResumeId = resume_id !== undefined ? resume_id : (selectedResumeId.value || null);
    const nextCoverId = cover_letter_id !== undefined ? cover_letter_id : (coverLetterId.value || null);
    const rawScore = match_score !== undefined ? match_score : matchResult.value?.score;
    const cleanScore = rawScore != null ? Math.round(Number(rawScore)) : null;

    if (store.isExtensionConnected) {
        const saved = await callExtension('create_application', {
            profile_id: profId,
            vacancy_id: vac.id,
            resume_id: nextResumeId,
            cover_letter_id: nextCoverId,
            match_score: cleanScore,
            status: 'Draft',
        });
        await db.applications.put(saved);
    } else {
        const existing = await db.applications.where('[profile_id+vacancy_id]').equals([profId, vac.id]).first();
        if (existing) {
            await db.applications.update(existing.id, {
                resume_id: nextResumeId ?? existing.resume_id ?? null,
                cover_letter_id: nextCoverId ?? existing.cover_letter_id ?? null,
                match_score: cleanScore ?? existing.match_score ?? null,
                status: 'Draft',
                status_changed_at: nowIso(),
            });
        } else {
            await createApplication({
                profile_id: profId,
                vacancy_id: vac.id,
                resume_id: nextResumeId,
                cover_letter_id: nextCoverId,
                match_score: cleanScore,
                status: 'Draft',
            });
        }
    }
    await store.refreshDisplay();
}

async function saveLetterDraft(requireNonEmpty = false, forceSave = false, markDraft = true) {
    const vac = activeVacancy.value;
    if (!vac) return coverLetterId.value;
    const resume = activeResume.value;
    const profId = resume?.profile_id || selectedProfileId.value || store.activeProfileId || (await ensureDefaultProfile()).id;

    const typed = letterText.value.trim();
    const pending = coverLetterPendingFile.value;
    const hasAttachment = Boolean(pending?.file_data_b64 || (!pending?.clear_file && coverLetterFileName.value));
    const effectiveText = typed || (hasAttachment ? `[Attached Cover Letter: ${coverLetterFileName.value}]` : '');

    if (!effectiveText) {
        if (requireNonEmpty) letterStatus.value = 'Enter cover letter text or upload a cover letter file first.';
        return coverLetterId.value;
    }
    if (coverLetterId.value && !isLetterDirty.value && !forceSave) return coverLetterId.value;

    savingLetter.value = true;
    try {
        const basePayload = {
            id: coverLetterId.value || null,
            profile_id: profId,
            vacancy_id: vac.id,
            resume_id: resume?.id || null,
            title: `Cover Letter - ${vac.full_position_name || 'Application'}`.slice(0, 150),
            plain_text: effectiveText,
            skill_ids: Array.isArray(resume?.skill_ids) ? resume.skill_ids : [],
        };

        let saved;
        if (store.isExtensionConnected) {
            saved = await callExtension('save_cover_letter', {
                coverLetter: {
                    ...basePayload,
                    ...(pending || {}),
                },
            });
            const { file_data_b64, ...rest } = saved;
            const localRec = {
                ...rest,
                ...(file_data_b64 ? { file_data: base64ToBlob(file_data_b64, saved.mime_type) } : {}),
            };
            await db.cover_letters.put(localRec).catch((err) => logger.warn('ReviewApplyPage.saveLetterDraft', 'Failed caching cover letter locally', err));
        } else {
            let fileDataArg;
            if (pending?.clear_file) fileDataArg = { clear_file: true };
            else if (pending?.file_data_b64) {
                fileDataArg = {
                    file_name: pending.file_name,
                    mime_type: pending.mime_type,
                    file_data: base64ToBlob(pending.file_data_b64, pending.mime_type),
                };
            }
            saved = await saveCoverLetter({ ...basePayload, ...(fileDataArg || {}) });
        }

        coverLetterId.value = saved.id;
        lastLoadedText.value = saved.plain_text;
        if (!typed && saved.plain_text) letterText.value = saved.plain_text;
        coverLetterFileName.value = saved.file_name || '';
        coverLetterPendingFile.value = null;
        if (markDraft) {
            await ensureDraftApplication({ cover_letter_id: saved.id });
        }
        if (requireNonEmpty) letterStatus.value = 'Cover letter draft saved (Application marked as Draft).';
        return saved.id;
    } finally {
        savingLetter.value = false;
    }
}

async function executeAutofill(reuseTabId = null) {
    const vac = activeVacancy.value;
    if (!vac) return;
    if (!store.isExtensionConnected) {
        if (isSafeHttpUrl(vac.url)) {
            window.open(vac.url, '_blank', 'noopener,noreferrer');
            applyStatus.value = 'Extension not connected — opened posting in a new tab for manual application. Pair the extension in Settings to enable autofill.';
        } else {
            applyStatus.value = 'Cannot open application page: vacancy URL is missing or invalid.';
            store.notify(applyStatus.value, 'error');
        }
        return;
    }
    filling.value = true;
    applyStatus.value = submissionMode.value === 'manual' ? 'Opening application page...' : 'Opening tab & autofilling form...';
    try {
        await saveLetterDraft(false).catch((err) => logger.warn('ReviewApplyPage.executeAutofill', 'Could not persist draft before autofill', err));
        const p = activeProfileObj.value || {};
        const res = await callExtension(
            'prepare_application_autofill',
            {
                vacancyId: vac.id,
                vacancyUrl: vac.url,
                profileId: p.profile_id || selectedProfileId.value || store.activeProfileId,
                profile: p,
                resumeId: selectedResumeId.value || null,
                coverLetterId: coverLetterId.value,
                coverLetter: letterText.value.trim(),
                matchScore: matchResult.value?.score ?? null,
                submissionMode: submissionMode.value,
                tabId: reuseTabId,
            },
            15000
        );
        autofillTabId.value = res.tabId || null;
        captchaDetected.value = Boolean(res.captchaDetected);
        if (res.captchaDetected) {
            applyStatus.value = 'Captcha detected — solve it in the tab, then click Resume Autofill.';
        } else if (res.mode === 'manual') {
            applyStatus.value = 'Opened posting in manual mode. Click Confirm and Submit after applying.';
        } else {
            applyStatus.value = `Filled ${res.filled?.length || 0} fields, ${res.unmapped?.length || 0} unmapped. Review & confirm.`;
        }
    } catch (err) {
        applyStatus.value = `Autofill failed on ${vac.url}: ${err.message}. Wait for the page to finish loading or reload the extension.`;
        store.notify(applyStatus.value, 'error', 6000);
    } finally {
        filling.value = false;
    }
}

async function confirmAndSubmit() {
    const vac = activeVacancy.value;
    if (!vac) return;
    submitting.value = true;
    try {
        const profId =
            activeProfileObj.value?.profile_id ||
            selectedProfileId.value ||
            store.activeProfileId ||
            (await ensureDefaultProfile()).id;
        const cId = await saveLetterDraft(false, false, false).catch((err) => {
            logger.warn('ReviewApplyPage.confirmAndSubmit', 'Could not persist cover letter draft', err);
            return coverLetterId.value;
        });
        const score = matchResult.value?.score != null ? Math.round(Number(matchResult.value.score)) : null;
        if (store.isExtensionConnected) {
            const created = await callExtension('create_application', {
                profile_id: profId,
                vacancy_id: vac.id,
                resume_id: selectedResumeId.value || null,
                cover_letter_id: cId || null,
                match_score: score,
                status: 'Applied',
            });
            await db.applications.put(created);
        } else {
            const existing = await db.applications.where('[profile_id+vacancy_id]').equals([profId, vac.id]).first();
            if (existing) {
                await db.applications.update(existing.id, {
                    resume_id: selectedResumeId.value || existing.resume_id || null,
                    cover_letter_id: cId || existing.cover_letter_id || null,
                    match_score: score ?? existing.match_score ?? null,
                    status: 'Applied',
                    status_changed_at: nowIso(),
                });
            } else {
                await createApplication({
                    profile_id: profId,
                    vacancy_id: vac.id,
                    resume_id: selectedResumeId.value || null,
                    cover_letter_id: cId || null,
                    match_score: score,
                    status: 'Applied',
                });
            }
        }
        await store.refreshDisplay();
        store.notify('Application recorded as Applied!', 'success');
        await router.push('/applications');
    } catch (err) {
        applyStatus.value = `Could not log application: ${err.message}`;
        store.notify(applyStatus.value, 'error', 6000);
    } finally {
        submitting.value = false;
    }
}
</script>
