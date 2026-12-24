<template>
    <div class="pwa-view">
        <div class="apply-top-context">
            <router-link to="/vacancies" class="apply-back-link">← Back to Vacancies</router-link>

            <div v-if="store.loading && !activeVacancy" class="ao-skeleton ao-section-spaced"></div>

            <div v-else-if="!activeVacancy" class="pwa-card empty-state">
                <h3>No Vacancy Selected</h3>
                <p>Select a stored vacancy or capture job postings from the browser extension first.</p>
                <router-link to="/vacancies" class="primary-btn ao-nav-link">Browse Vacancies</router-link>
            </div>

            <div v-else class="apply-vacancy-header">
                <h1 class="apply-vacancy-title">{{ activeVacancy.full_position_name || 'Untitled Position' }}</h1>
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

            <!-- Step 1: Resume -->
            <div v-if="currentStep === 1" class="pwa-card">
                <div class="card-header-bar">
                    <h2>Resume</h2>
                </div>

                <div class="apply-form-stack">
                    <div class="form-field">
                        <label for="apply-resume-select">Resume Variant ({{ activeProfileObj.profile_name || 'Default' }})</label>
                        <div class="apply-select-action-row">
                            <select
                                id="apply-resume-select"
                                v-model="selectedResumeId"
                                class="form-select"
                                @change="onResumeChanged"
                            >
                                <option v-if="!store.profileResumes.length" value="">
                                    No resume variants — upload one below
                                </option>
                                <option v-for="r in store.profileResumes" :key="r.id" :value="r.id">
                                    {{ r.title }}{{ r.file_name ? ` (${r.file_name})` : '' }}
                                </option>
                            </select>
                            <div v-if="activeResume" class="apply-inline-actions">
                                <button
                                    type="button"
                                    class="secondary-btn btn-xs"
                                    @click="showResumeUploader = !showResumeUploader"
                                >
                                    {{ showResumeUploader ? 'Close' : 'Upload' }}
                                </button>
                                <button
                                    type="button"
                                    class="clear-button btn-xs"
                                    aria-label="Delete selected resume"
                                    @click="deleteSelectedResume"
                                >
                                    Delete
                                </button>
                            </div>
                        </div>
                        <label v-if="selectedResumeId" class="inline-check apply-remember-check">
                            <input
                                v-model="rememberResume"
                                type="checkbox"
                                @change="onRememberResumeToggle"
                            />
                            <span>Remember this resume as default for "{{ activeProfileObj.profile_name || 'Default' }}"</span>
                        </label>
                    </div>

                    <input
                        ref="resumeFileInput"
                        type="file"
                        accept=".pdf,.doc,.docx,.txt,.md"
                        class="ao-hidden-input"
                        aria-label="Upload resume file"
                        @change="onResumeFilePicked"
                    />

                    <div v-if="!activeResume || showResumeUploader" class="apply-upload-box">
                        <div v-if="activeResume" class="ai-match-header">
                            <strong>Upload New Resume File</strong>
                            <button type="button" class="secondary-btn btn-xs" @click="showResumeUploader = false">
                                Cancel
                            </button>
                        </div>
                        <button
                            type="button"
                            class="apply-dropzone"
                            :disabled="uploadingResume"
                            @click="triggerResumeUpload"
                        >
                            <span class="apply-dropzone-title">
                                {{ uploadingResume ? 'Uploading & analyzing...' : 'Click to choose a resume file (PDF, DOCX, TXT, MD)' }}
                            </span>
                            <span class="status-msg">Uploaded &amp; extracted locally (max 10 MB)</span>
                        </button>
                    </div>
                </div>

                <div v-if="activeResume" class="apply-pdf-preview-box ao-section-spaced">
                    <div class="apply-pdf-preview-header">
                        <strong>PDF Preview</strong>
                        <div class="ai-letter-actions">
                            <select
                                v-model="selectedResumeTemplate"
                                class="form-select ao-select-compact"
                                aria-label="Resume template"
                                @change="onTemplateOrPagesChanged"
                            >
                                <option v-for="tpl in RESUME_TEMPLATES" :key="tpl.id" :value="tpl.id">{{ tpl.label }}</option>
                            </select>
                            <select
                                v-model.number="targetPages"
                                class="form-select ao-select-compact"
                                aria-label="Allowed pages"
                                @change="onTemplateOrPagesChanged"
                            >
                                <option :value="0">Auto Pages</option>
                                <option :value="1">1 Page Max</option>
                                <option :value="2">2 Pages Max</option>
                            </select>
                            <button type="button" class="secondary-btn btn-xs" @click="exportSelectedResumePdf">
                                Print / Save PDF
                            </button>
                        </div>
                    </div>
                    <div v-if="resumeLayoutInfo.summaryDropped" class="status-msg">
                        Summary omitted automatically to fit the 1-page limit.
                    </div>
                    <iframe
                        :srcdoc="resumeLayoutInfo.html"
                        title="PDF Preview"
                        class="apply-pdf-preview-frame"
                        @load="fitPreviewFrame"
                    ></iframe>
                </div>

                <div class="apply-step-footer">
                    <span></span>
                    <button type="button" class="primary-btn" @click="goToStep(2)">
                        Next: Match &amp; Tailor →
                    </button>
                </div>
            </div>

            <!-- Step 2: Match & Tailor -->
            <div v-else-if="currentStep === 2" class="pwa-card">
                <div class="card-header-bar">
                    <h2>Match &amp; Tailor</h2>
                    <div class="ai-letter-actions">
                        <span v-if="aiStageLabel" class="ai-stage-pill">{{ aiStageLabel }}</span>
                        <button type="button" class="primary-btn" :disabled="evaluating" @click="runMatcher">
                            {{ evaluating ? 'Running AI Match...' : 'Run AI Match' }}
                        </button>
                    </div>
                </div>

                <div v-if="analysisResult" class="ai-match-panel">
                    <div class="apply-analysis-body">
                        <div class="analyzer-metrics-row">
                            <div class="metric-box">
                                <span class="metric-label">Local Match</span>
                                <span class="metric-value">{{ analysisResult.cosineScore }}%</span>
                            </div>
                            <div class="metric-box">
                                <span class="metric-label">Skill Coverage</span>
                                <span class="metric-value">{{ analysisResult.skillCoverage }}%</span>
                            </div>
                            <div class="metric-box">
                                <span class="metric-label">{{ matchResult ? 'AI Match' : 'Vacancy / Resume Words' }}</span>
                                <span class="metric-value">
                                    {{ matchResult ? `${matchResult.score}%` : `${analysisResult.vacancyWordCount} / ${analysisResult.resumeWordCount}` }}
                                </span>
                            </div>
                        </div>

                        <div class="ai-skills-columns">
                            <div>
                                <div class="ai-sub-label">Matched Skills ({{ combinedMatchedSkills.length }})</div>
                                <div class="skill-chips-row">
                                    <span
                                        v-for="s in combinedMatchedSkills"
                                        :key="`m-${s.name}`"
                                        class="skill-chip matched"
                                        :class="{ 'skill-chip--ai': s.aiGuessed }"
                                    >
                                        {{ s.name }}<sup v-if="s.aiGuessed" class="skill-ai-tag">AI</sup>
                                    </span>
                                    <span v-if="!combinedMatchedSkills.length" class="status-msg">—</span>
                                </div>
                            </div>
                            <div>
                                <div class="ai-sub-label">Missing Skills ({{ combinedMissingSkills.length }})</div>
                                <div class="skill-chips-row">
                                    <span
                                        v-for="s in combinedMissingSkills"
                                        :key="`x-${s.name}`"
                                        class="skill-chip missing"
                                        :class="{ 'skill-chip--ai': s.aiGuessed }"
                                    >
                                        {{ s.name }}<sup v-if="s.aiGuessed" class="skill-ai-tag">AI</sup>
                                    </span>
                                    <span v-if="!combinedMissingSkills.length" class="status-msg">None detected</span>
                                </div>
                            </div>
                        </div>

                        <ul class="readiness-list">
                            <li v-for="item in analysisResult.readiness" :key="item.label" :class="{ ok: item.ok }">
                                <span>{{ item.ok ? '✓' : '○' }}</span>
                                <span>{{ item.label }}</span>
                            </li>
                            <li v-for="sec in analysisResult.structure?.missingSections || []" :key="`ms-${sec.key}`">
                                <span>○</span>
                                <span>Resume structure missing: {{ sec.label }}</span>
                            </li>
                        </ul>
                    </div>
                </div>

                <div class="apply-form-stack ao-section-spaced">
                    <div class="apply-tailor-bar">
                        <div class="form-field">
                            <label for="cv-strategy-select">CV Tailoring Strategy</label>
                            <select
                                id="cv-strategy-select"
                                v-model="cvStrategy"
                                class="form-select"
                                @change="onCvStrategyChanged"
                            >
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
                    <label class="inline-check apply-remember-check">
                        <input
                            v-model="rememberCvStrategy"
                            type="checkbox"
                            @change="onRememberCvStrategyToggle"
                        />
                        <span>Remember this strategy for this profile</span>
                    </label>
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
                        <div class="ai-letter-actions">
                            <button type="button" class="secondary-btn btn-xs" @click="exportTailoredResume('pdf')">Print / Save PDF</button>
                            <button type="button" class="primary-btn btn-xs" @click="saveTailoredResumeAsVariant">
                                Save as New Variant
                            </button>
                        </div>
                    </div>

                    <div class="apply-pdf-preview-box">
                        <div class="apply-pdf-preview-header">
                            <strong>PDF Preview (Added lines highlighted)</strong>
                            <div class="ai-letter-actions">
                                <select
                                    v-model="selectedResumeTemplate"
                                    class="form-select ao-select-compact"
                                    aria-label="Tailored resume template"
                                    @change="onTemplateOrPagesChanged"
                                >
                                    <option v-for="tpl in RESUME_TEMPLATES" :key="tpl.id" :value="tpl.id">{{ tpl.label }}</option>
                                </select>
                                <select
                                    v-model.number="targetPages"
                                    class="form-select ao-select-compact"
                                    aria-label="Tailored allowed pages"
                                    @change="onTemplateOrPagesChanged"
                                >
                                    <option :value="0">Auto Pages</option>
                                    <option :value="1">1 Page Max</option>
                                    <option :value="2">2 Pages Max</option>
                                </select>
                            </div>
                        </div>
                        <div v-if="tailoredLayoutInfo.summaryDropped" class="status-msg">
                            Summary omitted automatically to fit the 1-page limit.
                        </div>
                        <iframe
                            :srcdoc="tailoredLayoutInfo.html"
                            title="Tailored Resume PDF Preview"
                            class="apply-pdf-preview-frame"
                            @load="fitPreviewFrame"
                        ></iframe>
                    </div>

                    <details class="apply-dropdown">
                        <summary class="apply-dropdown-summary">
                            <span>Text Diff &amp; Export Formats</span>
                            <span class="status-msg">.doc / .md / Template</span>
                        </summary>
                        <div class="apply-dropdown-body">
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
                            <div class="ai-letter-actions">
                                <select v-model="selectedResumeTemplate" class="form-select ao-select-compact" aria-label="Resume rebuild template">
                                    <option v-for="tpl in RESUME_TEMPLATES" :key="tpl.id" :value="tpl.id">{{ tpl.label }}</option>
                                </select>
                                <button type="button" class="secondary-btn btn-xs" @click="exportTailoredResume('doc')">Export .doc</button>
                                <button type="button" class="secondary-btn btn-xs" @click="exportTailoredResume('md')">Export .md</button>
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
                        <span class="status-msg">Engine: {{ activeAiLabel }}</span>
                        <div class="apply-form-stack">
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

                <div class="apply-step-footer">
                    <button type="button" class="secondary-btn" @click="goToStep(1)">
                        ← Resume
                    </button>
                    <button type="button" class="primary-btn" @click="goToStep(3)">
                        Next: Cover Letter →
                    </button>
                </div>
            </div>

            <!-- Step 3: Cover Letter -->
            <div v-else-if="currentStep === 3" class="pwa-card">
                <div class="card-header-bar">
                    <h2>Cover Letter</h2>
                    <div class="ai-letter-actions">
                        <button
                            v-if="coverLetterFileName || letterText.trim()"
                            type="button"
                            class="secondary-btn btn-xs"
                            @click="showCoverUploader = !showCoverUploader"
                        >
                            {{ showCoverUploader ? 'Close' : 'Upload' }}
                        </button>
                        <button
                            v-if="coverLetterFileName"
                            type="button"
                            class="clear-button btn-xs"
                            @click="clearCoverFile"
                        >
                            Remove File
                        </button>
                        <button type="button" class="secondary-btn" :disabled="generating" @click="generateLetter">
                            {{ generating ? 'Generating...' : (letterText.trim() ? 'Regenerate with AI' : 'Generate with AI') }}
                        </button>
                        <button type="button" class="primary-btn" :disabled="savingLetter" @click="saveLetterDraft(true)">
                            {{ savingLetter ? 'Saving...' : 'Save Draft' }}
                        </button>
                    </div>
                </div>

                <input
                    ref="coverFileInput"
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.md"
                    class="ao-hidden-input"
                    aria-label="Upload cover letter file"
                    @change="onCoverFilePicked"
                />

                <div v-if="!(coverLetterFileName || letterText.trim()) || showCoverUploader" class="apply-upload-box apply-form-stack" style="margin-bottom: 14px;">
                    <div v-if="coverLetterFileName || letterText.trim()" class="ai-match-header">
                        <strong>Upload New Cover Letter File</strong>
                        <button type="button" class="secondary-btn btn-xs" @click="showCoverUploader = false">Cancel</button>
                    </div>
                    <button type="button" class="apply-dropzone" @click="triggerCoverUpload">
                        <span class="apply-dropzone-title">Upload Cover Letter File (PDF, DOCX, TXT, MD)</span>
                        <span class="status-msg">Or write / generate your letter below</span>
                    </button>
                </div>

                <div class="ai-letter-panel apply-letter-box">
                    <label for="apply-letter-textarea" class="sr-only">Tailored Cover Letter Draft</label>
                    <textarea
                        id="apply-letter-textarea"
                        v-model="letterText"
                        rows="8"
                        placeholder="Write your cover letter, click Generate with AI, or upload a file above..."
                    ></textarea>
                    <div class="ai-match-header">
                        <span class="status-msg">{{ letterWordCount }} words · {{ isLetterDirty ? 'Unsaved edits' : 'Saved' }}</span>
                        <span class="status-msg">{{ letterStatus }}</span>
                    </div>
                    <div v-if="letterText.trim() && coverStructure.missingSections.length" class="status-msg">
                        Missing cover letter blocks: {{ coverStructure.missingSections.map((s) => s.label).join(', ') }}
                    </div>
                </div>

                <div v-if="hasCoverLetterPreview" class="apply-pdf-preview-box ao-section-spaced">
                    <div class="apply-pdf-preview-header">
                        <strong>Cover Letter PDF Preview</strong>
                        <button type="button" class="secondary-btn btn-xs" @click="exportCoverLetter('pdf')">
                            Print / Save PDF
                        </button>
                    </div>
                    <iframe
                        v-if="coverPdfBlobUrl"
                        :src="coverPdfBlobUrl"
                        title="Cover Letter PDF Preview"
                        class="apply-pdf-preview-frame"
                        @load="fitPreviewFrame"
                    ></iframe>
                    <iframe
                        v-else
                        :srcdoc="coverPreviewHtml"
                        title="Cover Letter PDF Format Preview"
                        class="apply-pdf-preview-frame"
                        @load="fitPreviewFrame"
                    ></iframe>
                </div>

                <details class="apply-dropdown ao-section-spaced">
                    <summary class="apply-dropdown-summary">
                        <span>Template, Prompt &amp; Export Options</span>
                        <span class="status-msg">{{ letterTemplateStyle }}</span>
                    </summary>
                    <div class="apply-dropdown-body">
                        <div class="apply-form-stack">
                            <div class="form-field">
                                <label for="letter-template-select">Cover Letter Template</label>
                                <select
                                    id="letter-template-select"
                                    v-model="letterTemplateStyle"
                                    class="form-select"
                                    @change="onLetterTemplateChanged"
                                >
                                    <option v-for="tpl in LETTER_TEMPLATES" :key="tpl.id" :value="tpl.id">{{ tpl.label }}</option>
                                </select>
                                <label class="inline-check apply-remember-check">
                                    <input
                                        v-model="rememberLetterTemplate"
                                        type="checkbox"
                                        @change="onRememberLetterTemplateToggle"
                                    />
                                    <span>Remember this template for this profile</span>
                                </label>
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
                        Next: Submit →
                    </button>
                </div>
            </div>

            <!-- Step 4: Review & Submit -->
            <div v-else class="pwa-card">
                <div class="card-header-bar">
                    <h2>Review &amp; Submit</h2>
                </div>

                <div class="apply-preview-panel apply-preview-constrained">
                    <div class="apply-preview-grid">
                        <div v-for="f in previewFields" :key="f.label" class="apply-preview-item" :class="{ 'full-width': f.full }">
                            <span class="apply-preview-label">{{ f.label }}</span>
                            <span class="apply-preview-value">{{ f.value }}</span>
                        </div>
                    </div>
                </div>

                <div class="apply-submit-docs-grid ao-section-spaced">
                    <div class="apply-pdf-preview-box">
                        <div class="apply-pdf-preview-header">
                            <strong>Resume Document (PDF)</strong>
                            <button
                                v-if="activeResume"
                                type="button"
                                class="secondary-btn btn-xs"
                                @click="exportSelectedResumePdf"
                            >
                                Print / Save PDF
                            </button>
                        </div>
                        <template v-if="activeResume">
                            <iframe
                                :srcdoc="resumeLayoutInfo.html"
                                title="Submit Resume PDF Format Preview"
                                class="apply-pdf-preview-frame"
                                @load="fitPreviewFrame"
                            ></iframe>
                        </template>
                        <div v-else class="status-msg">No resume variant selected.</div>
                    </div>

                    <div class="apply-pdf-preview-box">
                        <div class="apply-pdf-preview-header">
                            <strong>Cover Letter Document (PDF)</strong>
                            <button
                                v-if="hasCoverLetterPreview"
                                type="button"
                                class="secondary-btn btn-xs"
                                @click="exportCoverLetter('pdf')"
                            >
                                Print / Save PDF
                            </button>
                        </div>
                        <template v-if="hasCoverLetterPreview">
                            <iframe
                                v-if="coverPdfBlobUrl"
                                :src="coverPdfBlobUrl"
                                title="Submit Cover Letter PDF Preview"
                                class="apply-pdf-preview-frame"
                                @load="fitPreviewFrame"
                            ></iframe>
                            <iframe
                                v-else
                                :srcdoc="coverPreviewHtml"
                                title="Submit Cover Letter PDF Format Preview"
                                class="apply-pdf-preview-frame"
                                @load="fitPreviewFrame"
                            ></iframe>
                        </template>
                        <div v-else class="status-msg">No cover letter attached or drafted.</div>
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
                        <div class="apply-form-stack">
                            <div class="form-field">
                                <label for="apply-mode-select">Submission Mode</label>
                                <select
                                    id="apply-mode-select"
                                    v-model="submissionMode"
                                    class="form-select"
                                    @change="onSubmissionModeChanged"
                                >
                                    <option value="semi_automated">Semi-Automated · Autofill &amp; Review</option>
                                    <option value="manual">Manual · Open Posting Only</option>
                                </select>
                                <label class="inline-check apply-remember-check">
                                    <input
                                        v-model="rememberSubmissionMode"
                                        type="checkbox"
                                        @change="onRememberSubmissionModeToggle"
                                    />
                                    <span>Remember this mode for this profile</span>
                                </label>
                            </div>
                        </div>
                        <FormMapPanel :vacancy="activeVacancy" :profile-id="activeProfileId" />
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
import { computed, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
    analyzeImageWithClientModel,
    detectTextLanguage,
    evaluateVacancyMatch,
    generateCoverLetter,
    sanitizeTextForAi,
    supportsClientVisionModel,
    tailorResumeWithClientAi,
} from '../../../extension/aiClient.js';
import { db } from '../../../extension/database/database.js';
import FormMapPanel from '../components/FormMapPanel.vue';
import { callBackendAiTask, resetBackendAiSession } from '../services/backendAiClient.js';
import {
    mergeTailoredResumeStructure,
    parseCoverLetterStructure,
    parseResumeStructure,
    serializeResumeStructure,
} from '../services/documentStructure.js';
import {
    buildCoverLetterHtml,
    evaluateResumeLayout,
    LETTER_TEMPLATES,
    RESUME_TEMPLATES,
} from '../services/documentTemplates.js';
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
const selectedResumeId = ref('');
const currentStep = ref(1);
const showResumeUploader = ref(false);
const showCoverUploader = ref(false);

const rememberResume = ref(false);
const rememberCvStrategy = ref(false);
const rememberLetterTemplate = ref(false);
const rememberSubmissionMode = ref(false);

const resumePdfBlobUrl = ref(null);
const coverPdfBlobUrl = ref(null);
const coverLetterFileData = ref(null);
const coverLetterMimeType = ref('');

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
const targetPages = ref(0);
const letterTemplateStyle = ref('formal_corporate');
const letterAdditionalPrompt = ref('');
const letterSessionId = ref(null);
const visionStatus = ref('');
const visionOutput = ref('');

const letterStatus = ref('');
const applyStatus = ref('');

const activeVacancy = computed(() => {
    if (!selectedVacancyId.value) return null;
    return store.vacancies.find((v) => v.id === selectedVacancyId.value) || fallbackVacancy.value || null;
});

const companyLabel = computed(() => (activeVacancy.value ? store.resolveCompanyLabel(activeVacancy.value) : null));
const sourceLabel = computed(() => (activeVacancy.value ? store.resolveSourceLabel(activeVacancy.value) : 'Direct'));
const existingApp = computed(() => (activeVacancy.value ? store.applicationsByVacancy.get(activeVacancy.value.id) : null));

const activeProfileObj = computed(() => store.activeProfile || {});
const activeProfileId = computed(() => activeProfileObj.value?.profile_id || store.activeProfileId || '');
const activeResume = computed(() => store.profileResumes.find((r) => r.id === selectedResumeId.value) || null);

const resumeLayoutInfo = computed(() => {
    if (!activeResume.value) return { html: '', estimatedPages: 1, summaryDropped: false };
    return evaluateResumeLayout({
        profile: activeProfileObj.value,
        resume: activeResume.value,
        templateId: selectedResumeTemplate.value,
        targetPages: targetPages.value,
    });
});

const hasCoverLetterPreview = computed(() => Boolean(coverLetterFileName.value || letterText.value.trim()));

const coverPreviewHtml = computed(() => {
    if (!hasCoverLetterPreview.value) return '';
    return buildCoverLetterHtml({
        profile: activeProfileObj.value,
        vacancyTitle: activeVacancy.value?.full_position_name || '',
        companyName: companyLabel.value || '',
        bodyText: letterText.value || `[Attached Cover Letter: ${coverLetterFileName.value}]`,
        templateId: letterTemplateStyle.value,
    });
});

function createPdfObjectUrl(fileData, fileDataB64, mimeType, fileName) {
    const isPdf = (mimeType && mimeType.toLowerCase() === 'application/pdf') || /\.pdf$/i.test(fileName || '');
    if (!isPdf || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;

    let blob = null;
    if (typeof Blob !== 'undefined' && fileData instanceof Blob) {
        blob = fileData;
    } else if (fileData instanceof ArrayBuffer || ArrayBuffer.isView(fileData)) {
        blob = new Blob([fileData], { type: 'application/pdf' });
    } else if (fileDataB64) {
        blob = base64ToBlob(fileDataB64, 'application/pdf');
    }
    return blob ? URL.createObjectURL(blob) : null;
}

function revokeObjectUrl(url) {
    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(url);
    }
}

watch(
    () => [activeResume.value?.id, activeResume.value?.updated_at, activeResume.value?.file_name],
    () => {
        revokeObjectUrl(resumePdfBlobUrl.value);
        const r = activeResume.value;
        resumePdfBlobUrl.value = r
            ? createPdfObjectUrl(r.file_data, r.file_data_b64, r.mime_type, r.file_name)
            : null;
    },
    { immediate: true }
);

watch(
    () => [coverLetterFileName.value, coverLetterMimeType.value, coverLetterFileData.value, coverLetterPendingFile.value],
    () => {
        revokeObjectUrl(coverPdfBlobUrl.value);
        const pending = coverLetterPendingFile.value;
        if (pending?.clear_file) {
            coverPdfBlobUrl.value = null;
            return;
        }
        coverPdfBlobUrl.value = createPdfObjectUrl(
            coverLetterFileData.value,
            pending?.file_data_b64 || null,
            pending?.mime_type || coverLetterMimeType.value,
            pending?.file_name || coverLetterFileName.value
        );
    },
    { immediate: true }
);

onUnmounted(() => {
    revokeObjectUrl(resumePdfBlobUrl.value);
    revokeObjectUrl(coverPdfBlobUrl.value);
});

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

const combinedMatchedSkills = computed(() => {
    const out = [];
    const seen = new Set();
    for (const s of analysisResult.value?.coveredSkills || []) {
        const low = s.toLowerCase();
        if (!seen.has(low)) {
            seen.add(low);
            out.push({ name: s, aiGuessed: false });
        }
    }
    for (const s of matchResult.value?.matched_skills || []) {
        const clean = String(s || '').trim();
        const low = clean.toLowerCase();
        if (clean && !seen.has(low)) {
            seen.add(low);
            out.push({ name: clean, aiGuessed: true });
        }
    }
    return out;
});

const combinedMissingSkills = computed(() => {
    const out = [];
    const seen = new Set();
    for (const s of analysisResult.value?.missingSkills || []) {
        const low = s.toLowerCase();
        if (!seen.has(low)) {
            seen.add(low);
            out.push({ name: s, aiGuessed: false });
        }
    }
    for (const s of matchResult.value?.missing_skills || []) {
        const clean = String(s || '').trim();
        const low = clean.toLowerCase();
        if (clean && !seen.has(low)) {
            seen.add(low);
            out.push({ name: clean, aiGuessed: true });
        }
    }
    return out;
});

const coverStructure = computed(() => parseCoverLetterStructure(letterText.value));

const tailoredCvMetrics = computed(() => {
    const resume = activeResume.value;
    if (!resume) return computeSimilarityMetrics('', '');
    const origParsed = parseResumeStructure(resume.plain_text || '', {
        title: resume.title,
        summary: resume.summary,
        skills: resume.skills || [],
        profile: activeProfileObj.value,
    });
    const orig = serializeResumeStructure(origParsed);
    const mod = tailoredCvResult.value?.tailored_plain_text || orig;
    return computeSimilarityMetrics(orig, mod);
});

const tailoredLayoutInfo = computed(() => {
    const resume = activeResume.value;
    const tailored = tailoredCvResult.value;
    if (!resume || !tailored) return { html: '', estimatedPages: 1, summaryDropped: false };
    return evaluateResumeLayout({
        profile: activeProfileObj.value || {},
        templateId: selectedResumeTemplate.value,
        targetPages: targetPages.value,
        resume: {
            title: resume.title,
            summary: tailored.tailored_summary || resume.summary,
            plain_text: tailored.tailored_plain_text,
            skills: resume.skills || [],
        },
        structuredOverride: tailored.structured || null,
        highlightAddedLines: tailored.addedHighlightLines || null,
    });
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

function applyProfileRememberedDefaults() {
    const pid = activeProfileId.value;
    const defs = store.getProfileApplyDefaults(pid);

    if (defs.resumeId && store.profileResumes.some((r) => r.id === defs.resumeId)) {
        selectedResumeId.value = defs.resumeId;
        rememberResume.value = true;
    } else {
        rememberResume.value = false;
        if (!selectedResumeId.value || !store.profileResumes.some((r) => r.id === selectedResumeId.value)) {
            selectedResumeId.value = store.activeResumeId || store.profileResumes[0]?.id || '';
        }
    }

    if (defs.cvStrategy) {
        cvStrategy.value = defs.cvStrategy;
        rememberCvStrategy.value = true;
    } else {
        rememberCvStrategy.value = false;
    }

    if (defs.letterTemplateStyle) {
        letterTemplateStyle.value = defs.letterTemplateStyle;
        rememberLetterTemplate.value = true;
    } else {
        rememberLetterTemplate.value = false;
    }

    if (defs.resumeTemplate) {
        selectedResumeTemplate.value = defs.resumeTemplate;
    }
    if (defs.targetPages != null) {
        targetPages.value = Number(defs.targetPages) || 0;
    }

    if (defs.submissionMode) {
        submissionMode.value = defs.submissionMode;
        rememberSubmissionMode.value = true;
    } else {
        submissionMode.value = store.settings.submission_mode || 'semi_automated';
        rememberSubmissionMode.value = false;
    }
}

watch(
    () => [activeProfileId.value, store.activeResumeId, store.profileResumes],
    () => {
        applyProfileRememberedDefaults();
    },
    { immediate: true }
);

watch(
    () => activeVacancy.value?.id,
    () => {
        currentStep.value = 1;
        showResumeUploader.value = false;
        showCoverUploader.value = false;
        applyProfileRememberedDefaults();
    },
    { immediate: true }
);

watch(
    () => [activeVacancy.value?.id, selectedResumeId.value],
    async () => {
        analysisResult.value = null;
        letterStatus.value = '';
        applyStatus.value = '';
        captchaDetected.value = false;
        autofillTabId.value = null;
        await loadStateForVacancyAndResume();
    },
    { immediate: true }
);

async function onResumeChanged() {
    store.activeResumeId = selectedResumeId.value || null;
    showResumeUploader.value = false;
    if (rememberResume.value && activeProfileId.value && selectedResumeId.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, { resumeId: selectedResumeId.value });
    }
    await loadStateForVacancyAndResume();
}

function onRememberResumeToggle() {
    if (!activeProfileId.value) return;
    if (rememberResume.value && selectedResumeId.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, { resumeId: selectedResumeId.value });
        store.notify('Remembered resume choice for this profile.', 'success');
    } else {
        store.clearProfileApplyDefaults(activeProfileId.value, ['resumeId']);
    }
}

function onCvStrategyChanged() {
    if (rememberCvStrategy.value && activeProfileId.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, { cvStrategy: cvStrategy.value });
    }
}

function onRememberCvStrategyToggle() {
    if (!activeProfileId.value) return;
    if (rememberCvStrategy.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, { cvStrategy: cvStrategy.value });
        store.notify('Remembered CV tailoring strategy for this profile.', 'success');
    } else {
        store.clearProfileApplyDefaults(activeProfileId.value, ['cvStrategy']);
    }
}

function onLetterTemplateChanged() {
    if (rememberLetterTemplate.value && activeProfileId.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, { letterTemplateStyle: letterTemplateStyle.value });
    }
}

function onRememberLetterTemplateToggle() {
    if (!activeProfileId.value) return;
    if (rememberLetterTemplate.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, { letterTemplateStyle: letterTemplateStyle.value });
        store.notify('Remembered cover letter template for this profile.', 'success');
    } else {
        store.clearProfileApplyDefaults(activeProfileId.value, ['letterTemplateStyle']);
    }
}

function onSubmissionModeChanged() {
    if (rememberSubmissionMode.value && activeProfileId.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, { submissionMode: submissionMode.value });
    }
}

function onRememberSubmissionModeToggle() {
    if (!activeProfileId.value) return;
    if (rememberSubmissionMode.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, { submissionMode: submissionMode.value });
        store.notify('Remembered submission mode for this profile.', 'success');
    } else {
        store.clearProfileApplyDefaults(activeProfileId.value, ['submissionMode']);
    }
}

function onTemplateOrPagesChanged() {
    if (!activeProfileId.value) return;
    store.saveProfileApplyDefaults(activeProfileId.value, {
        resumeTemplate: selectedResumeTemplate.value,
        targetPages: Number(targetPages.value) || 0,
    });
}

function fitPreviewFrame(event) {
    const iframe = event?.target;
    if (!iframe) return;
    try {
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        const body = doc?.body;
        const html = doc?.documentElement;
        if (body && html) {
            const h = Math.max(body.scrollHeight, html.scrollHeight);
            if (h > 0) iframe.style.height = `${h + 14}px`;
        }
    } catch {
        // ignore cross-origin frame restrictions
    }
}

async function loadStateForVacancyAndResume() {
    const vac = activeVacancy.value;
    if (!vac) {
        matchResult.value = null;
        letterText.value = '';
        lastLoadedText.value = '';
        coverLetterId.value = null;
        coverLetterFileName.value = '';
        coverLetterMimeType.value = '';
        coverLetterFileData.value = null;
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

    const profId = activeProfileId.value || (await ensureDefaultProfile()).id;
    matchResult.value =
        selectedResumeId.value ? m || (await getMatchResult(vac.id, selectedResumeId.value)) || null : null;
    d = d || (await getCoverLetterForVacancy(profId, vac.id, selectedResumeId.value || null));

    coverLetterId.value = d?.id || null;
    lastLoadedText.value = d?.plain_text || '';
    letterText.value = lastLoadedText.value;
    coverLetterFileName.value = d?.file_name || '';
    coverLetterMimeType.value = d?.mime_type || '';
    coverLetterFileData.value = d?.file_data || (d?.file_data_b64 ? base64ToBlob(d.file_data_b64, d.mime_type) : null);
    coverLetterPendingFile.value = null;
    refreshAnalyzer();
}

function refreshAnalyzer() {
    if (!activeVacancy.value) {
        analysisResult.value = null;
        return;
    }
    analysisResult.value = analyzeVacancyAndResume(activeVacancy.value, activeResume.value, {
        profile: activeProfileObj.value,
    });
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

    const lowerName = file.name.trim().toLowerCase();
    if (store.profileResumes.some((r) => r.file_name && r.file_name.trim().toLowerCase() === lowerName)) {
        store.notify(
            `A resume with file "${file.name}" already exists. Delete it first or pick another file.`,
            'warning',
            5000
        );
        return;
    }

    uploadingResume.value = true;
    try {
        const b64 = await fileToBase64(file);
        const extracted = await extractTextFromFile(file).catch((err) => {
            logger.warn('ReviewApplyPage.onResumeFilePicked', 'Text extraction fallback', err);
            return { text: '', method: 'none' };
        });
        const text = extracted.text || '';
        const detectedSkills = text ? detectSkillsFromText(text) : [];
        let title = file.name.replace(/\.[^.]+$/, '').slice(0, 150) || 'Uploaded Resume';
        if (store.profileResumes.some((r) => r.title && r.title.trim().toLowerCase() === title.toLowerCase())) {
            title = `${title} (${file.name})`.slice(0, 150);
        }
        const plainText =
            text.trim() ||
            [title, detectedSkills.length ? `Skills: ${detectedSkills.join(', ')}` : '', `Attached file: ${file.name}`]
                .filter(Boolean)
                .join('\n\n');

        const profId = activeProfileId.value || (await ensureDefaultProfile()).id;
        store.activeProfileId = profId;

        await store.saveResume(
            {
                id: newId(),
                profile_id: profId,
                title,
                summary: null,
                plain_text: plainText,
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
        showResumeUploader.value = false;
        await ensureDraftApplication({ resume_id: selectedResumeId.value || null });
        refreshAnalyzer();
        store.notify(`Uploaded resume "${title}".`, 'success');
    } catch (err) {
        logger.error('ReviewApplyPage.onResumeFilePicked', err);
        store.notify(`Could not upload "${file.name}": ${err.message}`, 'error');
    } finally {
        uploadingResume.value = false;
    }
}

async function deleteSelectedResume() {
    const target = activeResume.value;
    if (!target) return;
    if (!confirm(`Delete resume variant "${target.title}"?`)) return;
    try {
        const deletedId = target.id;
        await store.removeResume(deletedId);
        if (store.getProfileApplyDefaults(activeProfileId.value).resumeId === deletedId) {
            store.clearProfileApplyDefaults(activeProfileId.value, ['resumeId']);
            rememberResume.value = false;
        }
        selectedResumeId.value = store.activeResumeId || store.profileResumes[0]?.id || '';
        refreshAnalyzer();
        store.notify(`Deleted "${target.title}".`, 'info');
    } catch (err) {
        logger.error('ReviewApplyPage.deleteSelectedResume', err);
        store.notify(err.message, 'error');
    }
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
        store.notify('No vacancy selected for evaluation.', 'warning');
        return;
    }
    if (!resume) {
        store.notify('Select or upload a resume variant first.', 'warning');
        return;
    }
    evaluating.value = true;
    aiStageLabel.value = 'preprocessing';
    try {
        let res;
        const personalRow = await db.personal_data.where('profile_id').equals(resume.profile_id).first();
        const personalData = {
            ...(personalRow || {}),
            first_name: personalRow?.first_name || activeProfileObj.value?.first_name || '',
            last_name: personalRow?.last_name || activeProfileObj.value?.last_name || '',
            email: personalRow?.email || activeProfileObj.value?.email || '',
            phone: personalRow?.phone || activeProfileObj.value?.phone || '',
            location: personalRow?.location || activeProfileObj.value?.location || '',
        };
        if (useBackendAi.value) {
            const vacText = sanitizeTextForAi(`${vac.full_position_name || ''}\n\n${vac.description || ''}`, personalData);
            const resText = sanitizeTextForAi(resume.plain_text || `${resume.title || ''}\nSkills: ${(resume.skills || []).join(', ')}`, personalData);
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
        await ensureDraftApplication({
            resume_id: resume.id,
            match_score: res.score != null ? Math.round(Number(res.score)) : null,
        });
        store.notify(`AI Match evaluated: ${res.score}%.`, 'success');
    } catch (err) {
        store.notify(formatAiError('AI Match', err), 'error', 6000);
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
        const personalRow = await db.personal_data.where('profile_id').equals(resume.profile_id).first();
        const personalData = {
            ...(personalRow || {}),
            first_name: personalRow?.first_name || activeProfileObj.value?.first_name || '',
            last_name: personalRow?.last_name || activeProfileObj.value?.last_name || '',
            email: personalRow?.email || activeProfileObj.value?.email || '',
            phone: personalRow?.phone || activeProfileObj.value?.phone || '',
            location: personalRow?.location || activeProfileObj.value?.location || '',
        };
        const origParsed = parseResumeStructure(resume.plain_text || '', {
            title: resume.title,
            summary: resume.summary,
            skills: resume.skills || [],
            profile: personalData,
        });
        const sanitizedBaseResume = sanitizeTextForAi(serializeResumeStructure(origParsed), personalData);

        let rawOutput;
        let modelUsed = 'local-cosine';
        let backendMeta = null;

        const docLang = detectTextLanguage(sanitizedBaseResume);
        if (useBackendAi.value) {
            const vacText = sanitizeTextForAi(`${vac.full_position_name || ''}\n\n${vac.description || ''}`, personalData);
            const backendRes = await callBackendAiTask(
                store.settings.server_base_url,
                '/api/ai/tailor-cv',
                {
                    sessionId: cvSessionId.value,
                    vacancyId: vac.id,
                    strategy: cvStrategy.value,
                    vacancyText: vacText,
                    originalResumeText: sanitizedBaseResume,
                    additionalPrompt: cvAdditionalPrompt.value.trim(),
                    preferences: { ...store.aiPreferences, language: docLang, responseFormat: 'json' },
                },
                { stream: true, onStage: (s) => { aiStageLabel.value = s; } }
            );
            cvSessionId.value = backendRes.sessionId;
            const sOut = backendRes.structuredOutput || {};
            if (typeof sOut.raw === 'string' && !sOut.tailored_plain_text && !sOut.added_bullets) {
                throw new Error('AI returned malformed JSON for CV tailoring. Please retry.');
            }
            rawOutput = sOut;
            modelUsed = backendRes.modelUsed;
            backendMeta = backendRes;
        } else {
            rawOutput = await tailorResumeWithClientAi(vac, { ...resume, plain_text: sanitizedBaseResume }, {
                strategy: cvStrategy.value,
                additionalPrompt: cvAdditionalPrompt.value.trim(),
                personalData,
                requestConsentFn: () => store.requestAiConsent(getEndpointLabel()),
            });
            modelUsed = rawOutput.model || 'local-cosine';
        }

        const merged = mergeTailoredResumeStructure(origParsed, rawOutput, personalData);
        const res = {
            tailored_summary: merged.structured.summary || '',
            added_bullets: Array.isArray(rawOutput.added_bullets)
                ? rawOutput.added_bullets.map((b) => sanitizeTextForAi(b, personalData))
                : [],
            tailored_plain_text: merged.serializedText,
            structured: merged.structured,
            addedHighlightLines: merged.addedHighlightLines,
            change_rationale: Array.isArray(rawOutput.change_rationale) ? rawOutput.change_rationale : [],
            model: modelUsed,
        };

        const diffStats = computeSimilarityMetrics(sanitizedBaseResume, res.tailored_plain_text);
        if (backendMeta) {
            await store.recordAiCall({
                id: backendMeta.callId,
                task_type: 'cv_tailor',
                execution_path: 'backend',
                provider_name: backendMeta.providerName,
                model_used: backendMeta.modelUsed,
                template_code: cvStrategy.value,
                user_prompt: cvAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: backendMeta.responseText,
                diff_summary: `${diffStats.similarityPct}% similar / ${diffStats.driftPct}% drift (+${diffStats.addedLines}/-${diffStats.removedLines})`,
                citations: backendMeta.citations,
                tools_used: backendMeta.toolsUsed,
                prompt_tokens: backendMeta.promptTokens,
                completion_tokens: backendMeta.completionTokens,
                estimated_cost_usd: backendMeta.estimatedCostUsd,
                latency_ms: backendMeta.latencyMs,
                fallback_used: backendMeta.fallbackUsed,
            });
        } else {
            await store.recordAiCall({
                task_type: 'cv_tailor',
                execution_path: modelUsed === 'local-cosine' ? 'local_cosine' : 'client_direct',
                model_used: modelUsed,
                template_code: cvStrategy.value,
                user_prompt: cvAdditionalPrompt.value.trim(),
                target_id: vac.id,
                response_text: res.tailored_plain_text,
                diff_summary: `${diffStats.similarityPct}% similar / ${diffStats.driftPct}% drift (+${diffStats.addedLines}/-${diffStats.removedLines})`,
            });
        }

        tailoredCvResult.value = res;
        store.notify('CV tailored — inspect the styled PDF preview and diff below.', 'success');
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
        targetPages: targetPages.value,
        structuredOverride: tailored.structured || null,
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

function exportSelectedResumePdf() {
    if (!activeResume.value) return;
    exportResumeAsPdf(
        {
            profile: activeProfileObj.value || {},
            resume: activeResume.value,
            templateId: selectedResumeTemplate.value,
            targetPages: targetPages.value,
        },
        printFrame.value
    );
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
        coverLetterMimeType.value = file.type || 'application/octet-stream';
        coverLetterFileData.value = base64ToBlob(b64, coverLetterMimeType.value);
        showCoverUploader.value = false;
        await saveLetterDraft(false, true);
        refreshAnalyzer();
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
    coverLetterMimeType.value = '';
    coverLetterFileData.value = null;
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
        const personalRow = await db.personal_data.where('profile_id').equals(resume.profile_id).first();
        const personalData = {
            ...(personalRow || {}),
            first_name: personalRow?.first_name || activeProfileObj.value?.first_name || '',
            last_name: personalRow?.last_name || activeProfileObj.value?.last_name || '',
            email: personalRow?.email || activeProfileObj.value?.email || '',
            phone: personalRow?.phone || activeProfileObj.value?.phone || '',
            location: personalRow?.location || activeProfileObj.value?.location || '',
        };
        if (useBackendAi.value) {
            const vacText = sanitizeTextForAi(`${vac.full_position_name || ''}\n\n${vac.description || ''}`, personalData);
            const resText = sanitizeTextForAi(resume.plain_text || `${resume.title || ''}\nSkills: ${(resume.skills || []).join(', ')}`, personalData);
            const letterLang = detectTextLanguage(letterText.value.trim() || vacText || resText);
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
                    preferences: { ...store.aiPreferences, language: letterLang, responseFormat: 'markdown' },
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
    const profId = activeProfileId.value || (await ensureDefaultProfile()).id;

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
    const profId = resume?.profile_id || activeProfileId.value || (await ensureDefaultProfile()).id;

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
        coverLetterMimeType.value = saved.mime_type || '';
        coverLetterFileData.value = saved.file_data || (saved.file_data_b64 ? base64ToBlob(saved.file_data_b64, saved.mime_type) : null);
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
                profileId: p.profile_id || activeProfileId.value,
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
        const profId = activeProfileId.value || (await ensureDefaultProfile()).id;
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
