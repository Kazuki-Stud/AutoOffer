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
                    <div>
                        <h2>Resume</h2>
                        <span class="status-msg">PDF Preview</span>
                    </div>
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
                        <button
                            type="button"
                            class="secondary-btn btn-xs"
                            aria-label="Upload resume"
                            @click="activeResume ? (showResumeUploader = !showResumeUploader) : triggerResumeUpload()"
                        >
                            {{ showResumeUploader ? 'Close' : 'Upload' }}
                        </button>
                        <template v-if="activeResume">
                            <DocExportMenu @export="exportSelectedResume" />
                            <button
                                type="button"
                                class="vacancy-icon-btn vacancy-icon-btn--danger"
                                aria-label="Delete selected resume"
                                title="Delete selected resume"
                                @click="deleteSelectedResume"
                            >
                                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                    <line x1="10" y1="11" x2="10" y2="17" />
                                    <line x1="14" y1="11" x2="14" y2="17" />
                                </svg>
                            </button>
                        </template>
                    </div>
                </div>

                <input
                    ref="resumeFileInput"
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.md"
                    class="ao-hidden-input"
                    aria-label="Upload resume file"
                    @change="onResumeFilePicked"
                />

                <div v-if="!activeResume || showResumeUploader" class="apply-upload-box" style="margin-bottom: 14px;">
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

                <template v-if="store.profileResumes.length">
                    <div v-if="resumeLayoutInfo.summaryDropped || resumeLayoutInfo.trimmedForPageLimit" class="status-msg" style="margin-bottom: 8px;">
                        {{
                            resumeLayoutInfo.summaryDropped && resumeLayoutInfo.trimmedForPageLimit
                                ? `Summary and trailing bullets compacted to fit ${targetPages}-page limit.`
                                : resumeLayoutInfo.summaryDropped
                                    ? 'Summary omitted automatically to fit the 1-page limit.'
                                    : `Trailing bullets compacted to fit ${targetPages}-page limit.`
                        }}
                    </div>
                    <DocCarousel
                        v-model:selected-id="selectedResumeId"
                        :items="store.profileResumes"
                        :render-html-fn="renderResumeItemHtml"
                        :get-title-fn="(r) => r.title || 'Resume'"
                        :get-subtitle-fn="getResumeSlideSubtitle"
                        :can-rename-file="true"
                        @update:selected-id="onResumeChanged"
                        @rename-file="onRenameCarouselResumeFile"
                    />
                    <label v-if="selectedResumeId" class="inline-check apply-remember-check" style="margin-top: 10px;">
                        <input
                            v-model="rememberResume"
                            type="checkbox"
                            @change="onRememberResumeToggle"
                        />
                        <span>Remember resume &amp; template settings for "{{ activeProfileObj.profile_name || 'Default' }}"</span>
                    </label>
                </template>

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
                        <button
                            v-if="cvSessionId || tailoredCvResult"
                            type="button"
                            class="secondary-btn"
                            aria-label="Reset tailoring session"
                            @click="resetCvSession"
                        >
                            Reset
                        </button>
                        <button type="button" class="primary-btn" :disabled="evaluating" aria-label="Run AI Match" @click="runMatcher">
                            {{ evaluating ? 'Matching...' : 'Match' }}
                        </button>
                    </div>
                </div>

                <div v-if="analysisResult" class="ai-match-panel">
                    <div class="apply-analysis-body">
                        <div class="analyzer-metrics-row">
                            <div class="metric-box">
                                <span class="metric-label">Local Match</span>
                                <span class="metric-value">
                                    {{ analysisResult.cosineScore }}%<template v-if="tailoredAnalysisResult"> → {{ tailoredAnalysisResult.cosineScore }}%</template>
                                </span>
                            </div>
                            <div class="metric-box">
                                <span class="metric-label">Skill Coverage</span>
                                <span class="metric-value">
                                    {{ analysisResult.skillCoverage }}%<template v-if="tailoredAnalysisResult"> → {{ tailoredAnalysisResult.skillCoverage }}%</template>
                                </span>
                            </div>
                            <div class="metric-box">
                                <span class="metric-label">{{ matchResult ? 'AI Match' : 'Potential Score' }}</span>
                                <span class="metric-value">
                                    {{ matchResult ? `${matchResult.score}%` : `${analysisResult.potentialScore}%` }}
                                </span>
                            </div>
                        </div>

                        <div class="ai-skills-columns">
                            <div>
                                <div class="ai-sub-label">Matched Skills · {{ combinedMatchedSkills.length }}</div>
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
                                <div class="ai-match-header" style="margin-bottom: 6px;">
                                    <div class="ai-sub-label" style="margin-bottom: 0;">
                                        Missing Skills · {{ remainingMissingSkillsCount }} — click to add to AI request
                                    </div>
                                    <button
                                        v-if="combinedMissingSkills.length"
                                        type="button"
                                        class="clear-filters-link"
                                        @click="toggleAllMissingSkills"
                                    >
                                        {{ allMissingSkillsSelected ? 'Clear' : 'Select all' }}
                                    </button>
                                </div>
                                <div class="skill-chips-row">
                                    <button
                                        v-for="s in combinedMissingSkills"
                                        :key="`x-${s.name}`"
                                        type="button"
                                        class="skill-chip missing skill-chip--interactive"
                                        :class="{ 'skill-chip--ai': s.aiGuessed, 'is-selected': selectedMissingSkills.has(s.name) }"
                                        :aria-pressed="selectedMissingSkills.has(s.name) ? 'true' : 'false'"
                                        :title="`Click to ${selectedMissingSkills.has(s.name) ? 'remove' : 'include'} ${s.name} in AI tailoring request`"
                                        @click="toggleMissingSkill(s.name)"
                                    >
                                        <span>{{ selectedMissingSkills.has(s.name) ? '✓' : '+' }} {{ s.name }}</span>
                                        <sup v-if="s.aiGuessed" class="skill-ai-tag">AI</sup>
                                    </button>
                                    <span v-if="!combinedMissingSkills.length" class="status-msg">All detected skills covered</span>
                                </div>
                            </div>
                        </div>

                        <div v-if="activeIssues.length" style="margin-top: 4px;">
                            <div class="ai-sub-label">Score Impact &amp; Negative Issues — click any issue to add fix to AI request</div>
                            <div class="issues-interactive-list">
                                <button
                                    v-for="issue in activeIssues"
                                    :key="issue.id"
                                    type="button"
                                    class="issue-interactive-row"
                                    :class="{ 'is-selected': isIssueSelected(issue) }"
                                    :aria-pressed="isIssueSelected(issue) ? 'true' : 'false'"
                                    :title="`Click to ${isIssueSelected(issue) ? 'remove' : 'add'} fix for: ${issue.label}`"
                                    @click="toggleIssueSelection(issue)"
                                >
                                    <span class="issue-row-main">
                                        <span class="issue-check-glyph">{{ isIssueSelected(issue) ? '✓' : '+' }}</span>
                                        <span>{{ issue.label }}</span>
                                    </span>
                                    <span class="issue-impact-badge">{{ issue.impactPts }} pts</span>
                                </button>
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

                <div class="ao-section-spaced apply-analysis-body">
                    <div>
                        <div class="ai-sub-label">Interactive AI Tailoring Actions</div>
                        <div class="chips-grid">
                            <button
                                v-for="act in TAILOR_ACTION_OPTIONS"
                                :key="act.id"
                                type="button"
                                class="platform-chip"
                                :class="{ selected: isTailorActionEnabled(act) && selectedTailorActions.has(act.id) }"
                                :disabled="!isTailorActionEnabled(act)"
                                :aria-pressed="isTailorActionEnabled(act) && selectedTailorActions.has(act.id) ? 'true' : 'false'"
                                :title="isTailorActionEnabled(act) ? act.prompt : 'Not flagged for this resume and vacancy'"
                                @click="toggleTailorAction(act.id)"
                            >
                                {{ isTailorActionEnabled(act) && selectedTailorActions.has(act.id) ? '✓' : '+' }} {{ act.label }}
                            </button>
                        </div>
                    </div>

                    <div class="apply-tailor-bar">
                        <div class="form-field">
                            <label for="cv-additional-prompt">Assembled AI Request &amp; Custom Notes · {{ activeAiLabel }}</label>
                            <textarea
                                id="cv-additional-prompt"
                                v-model="cvAdditionalPrompt"
                                rows="2"
                                placeholder="Click missing skills, negative issues, or action chips above — or write custom tailoring instructions..."
                            ></textarea>
                        </div>
                        <button type="button" class="primary-btn" :disabled="tailoringCv" aria-label="Tailor Resume" @click="runCvTailoring">
                            {{ tailoringCv ? 'Tailoring...' : 'Tailor' }}
                        </button>
                    </div>

                    <label class="inline-check apply-remember-check">
                        <input
                            v-model="rememberCvStrategy"
                            type="checkbox"
                            @change="onRememberCvStrategyToggle"
                        />
                        <span>Remember selected tailoring actions &amp; template for "{{ activeProfileObj.profile_name || 'Default' }}"</span>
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
                            <button
                                type="button"
                                class="secondary-btn btn-xs"
                                :class="{ active: useTailoredForApplication }"
                                :aria-pressed="useTailoredForApplication ? 'true' : 'false'"
                                @click="useTailoredForApplication = !useTailoredForApplication"
                            >
                                {{ useTailoredForApplication ? '✓ Using for Apply' : 'Use for Apply' }}
                            </button>
                            <DocExportMenu @export="exportTailoredResume" />
                            <button type="button" class="primary-btn btn-xs" aria-label="Save as New Variant" @click="saveTailoredResumeAsVariant()">
                                Save
                            </button>
                        </div>
                    </div>

                    <div v-if="tailoredLayoutInfo.summaryDropped || tailoredLayoutInfo.trimmedForPageLimit" class="status-msg">
                        {{
                            tailoredLayoutInfo.summaryDropped && tailoredLayoutInfo.trimmedForPageLimit
                                ? `Summary and trailing bullets compacted to fit ${targetPages}-page limit.`
                                : tailoredLayoutInfo.summaryDropped
                                    ? 'Summary omitted automatically to fit the 1-page limit.'
                                    : `Trailing bullets compacted to fit ${targetPages}-page limit.`
                        }}
                    </div>
                    <DocPreviewFrame
                        :html="tailoredLayoutInfo.html"
                        :title="reviewResume?.title || activeResume?.title || 'Resume'"
                        :subtitle="`Added lines highlighted · ${tailoredCvMetrics.similarityPct}% similar`"
                        :file-name="predictedTailoredFileMeta.file_name || ''"
                        :can-rename-file="Boolean(predictedTailoredFileMeta.file_name)"
                        frame-title="Tailored Resume PDF Preview"
                        @rename-file="onRenameReviewResumeFile"
                    />

                    <details v-if="tailoredCvResult.structured?.experience?.length" class="apply-dropdown">
                        <summary class="apply-dropdown-summary">
                            <span>Experience Dates, Bullets &amp; Skill-Stack Sync</span>
                            <span class="status-msg">Edit dates or remove bullets; click Save anytime to update</span>
                        </summary>
                        <div class="apply-dropdown-body">
                            <div
                                v-for="(exp, jIdx) in tailoredCvResult.structured.experience"
                                :key="`${exp.role}-${jIdx}`"
                                class="aa-batch-card"
                            >
                                <div class="aa-item-head">
                                    <strong>{{ exp.role }}</strong>
                                    <input
                                        type="text"
                                        class="inline-notes-input"
                                        :value="exp.dateRange || ''"
                                        :aria-label="`Date range for ${exp.role}`"
                                        placeholder="e.g. Jan 2023 – Present"
                                        @change="updateTailoredJobDate(jIdx, $event.target.value)"
                                    />
                                </div>
                                <div v-if="exp.stack" class="status-msg"><strong>Stack:</strong> {{ exp.stack }}</div>
                                <div v-for="(bullet, bIdx) in exp.bullets" :key="`${jIdx}-${bIdx}`" class="aa-unknown-field-row">
                                    <span class="aa-unknown-field-info">{{ bullet }}</span>
                                    <button
                                        type="button"
                                        class="secondary-btn btn-xs"
                                        aria-label="Remove bullet point"
                                        @click="removeTailoredBullet(jIdx, bIdx)"
                                    >
                                        Remove Bullet
                                    </button>
                                </div>
                            </div>
                        </div>
                    </details>

                    <details class="apply-dropdown">
                        <summary class="apply-dropdown-summary">
                            <span>Text Diff &amp; Change Rationale</span>
                            <span class="status-msg">+{{ tailoredCvMetrics.addedLines }} / -{{ tailoredCvMetrics.removedLines }} lines</span>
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
                        </div>
                    </details>
                </div>

                <details class="apply-dropdown ao-section-spaced">
                    <summary class="apply-dropdown-summary">
                        <span>Optional Matcher Instructions</span>
                        <span class="status-msg">{{ matchAdditionalPrompt ? 'Custom instructions active' : 'Default' }}</span>
                    </summary>
                    <div class="apply-dropdown-body">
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
                            type="button"
                            class="secondary-btn"
                            aria-label="Upload cover letter file"
                            @click="triggerCoverUpload"
                        >
                            Upload
                        </button>
                        <button
                            v-if="coverLetterFileName"
                            type="button"
                            class="vacancy-icon-btn vacancy-icon-btn--danger"
                            aria-label="Remove attached file"
                            :title="`Remove ${coverLetterFileName}`"
                            @click="clearCoverFile"
                        >
                            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                <line x1="10" y1="11" x2="10" y2="17" />
                                <line x1="14" y1="11" x2="14" y2="17" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            class="secondary-btn"
                            aria-label="Reset cover letter"
                            @click="onCoverHeaderReset"
                        >
                            Reset
                        </button>
                        <DocExportMenu v-if="hasCoverLetterPreview || coverChoice === 'template'" @export="exportCoverLetter" />
                        <button type="button" class="primary-btn" :disabled="savingLetter" aria-label="Save Draft" @click="saveLetterDraft(true)">
                            {{ savingLetter ? 'Saving...' : 'Save' }}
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

                <div class="doc-carousel">
                    <div class="profile-carousel-bar">
                        <button
                            type="button"
                            class="profile-carousel-nav-btn"
                            aria-label="Previous cover letter option"
                            @click="goToCoverChoiceSlide(coverChoiceIndex - 1)"
                        >
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="m15 18-6-6 6-6" />
                            </svg>
                        </button>

                        <div class="profile-carousel-slide-info">
                            <strong class="profile-carousel-title">{{ currentCoverChoice.label }}</strong>
                            <span class="doc-carousel-counter">{{ coverChoiceIndex + 1 }} / {{ COVER_CHOICES.length }}</span>
                        </div>

                        <button
                            type="button"
                            class="profile-carousel-nav-btn"
                            aria-label="Next cover letter option"
                            @click="goToCoverChoiceSlide(coverChoiceIndex + 1)"
                        >
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="m9 18 6-6-6-6" />
                            </svg>
                        </button>
                    </div>

                    <div
                        class="doc-carousel-stage"
                        @touchstart.passive="onCoverTouchStart"
                        @touchend.passive="onCoverTouchEnd"
                    >
                        <!-- Choice 1: Use Template -->
                        <div v-show="coverChoice === 'template'" class="apply-analysis-body">
                            <div class="doc-preview-toolbar">
                                <select
                                    id="letter-template-select"
                                    v-model="letterTemplateStyle"
                                    class="form-select ao-select-mode"
                                    aria-label="Cover letter template"
                                    @change="onLetterTemplateChanged"
                                >
                                    <option v-for="tpl in LETTER_TEMPLATES" :key="tpl.id" :value="tpl.id">{{ tpl.label }}</option>
                                </select>
                                <button type="button" class="primary-btn btn-xs" aria-label="Use This Template" @click="applySelectedCoverTemplate(true)">
                                    Apply
                                </button>
                            </div>
                            <DocPreviewFrame
                                :html="coverPreviewHtml"
                                :subtitle="coverUsedInfo.detail"
                                frame-title="Cover Letter Template Preview"
                            />
                        </div>

                        <!-- Choice 2: Generate with AI -->
                        <div v-show="coverChoice === 'ai'" class="apply-analysis-body">
                            <div class="apply-form-stack">
                                <div class="form-field">
                                    <label for="letter-ai-template-select">Tone / Template Style</label>
                                    <select
                                        id="letter-ai-template-select"
                                        v-model="letterTemplateStyle"
                                        class="form-select"
                                        @change="onLetterTemplateChanged"
                                    >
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
                                <div class="ai-letter-actions">
                                    <button type="button" class="primary-btn" :disabled="generating" aria-label="Generate with AI" @click="generateLetter">
                                        {{ generating ? 'Generating...' : (letterText.trim() ? 'Regenerate' : 'Generate') }}
                                    </button>
                                    <span v-if="letterStatus" class="status-msg">{{ letterStatus }}</span>
                                </div>
                            </div>

                            <div v-if="canUseClientVision" class="consent-box apply-analysis-body">
                                <span class="status-msg">
                                    <strong>Client-Side Vision Assistant</strong> — screenshots stay strictly local to your configured client Vision model.
                                </span>
                                <div class="file-upload-row">
                                    <input type="file" accept="image/*" aria-label="Analyze job screenshot locally" @change="onClientVisionImage" />
                                    <span v-if="visionStatus" class="status-msg">{{ visionStatus }}</span>
                                </div>
                                <pre v-if="visionOutput" class="ai-history-response">{{ visionOutput }}</pre>
                            </div>

                            <DocPreviewFrame
                                v-if="hasCoverLetterPreview"
                                :html="coverPreviewHtml"
                                :subtitle="coverUsedInfo.detail"
                                frame-title="AI Generated Cover Letter Preview"
                            />
                        </div>

                        <!-- Choice 3: Type Manually -->
                        <div v-show="coverChoice === 'manual'" class="ai-letter-panel">
                            <label for="apply-letter-textarea" class="sr-only">Tailored Cover Letter Draft</label>
                            <textarea
                                id="apply-letter-textarea"
                                v-model="letterText"
                                rows="10"
                                placeholder="Write your cover letter here or upload a file..."
                                @input="isBoilerplateSeeded = false"
                            ></textarea>

                            <div class="ai-match-header">
                                <span class="status-msg">{{ letterWordCount }} words · {{ isLetterDirty ? 'Unsaved edits' : 'Saved' }}</span>
                                <span v-if="letterText.trim() && coverStructure.missingSections.length" class="status-msg">
                                    Missing cover letter blocks: {{ coverStructure.missingSections.map((s) => s.label).join(', ') }}
                                </span>
                                <span v-else class="status-msg">{{ letterStatus }}</span>
                            </div>
                        </div>
                    </div>

                    <div class="doc-carousel-footer">
                        <div class="doc-carousel-meta">
                            <strong class="doc-carousel-title">{{ currentCoverChoice.label }}</strong>
                            <span class="status-msg">{{ currentCoverChoice.desc }}</span>
                        </div>
                        <div class="doc-carousel-indicators">
                            <div class="doc-carousel-dots" role="tablist" aria-label="Cover letter creation method">
                                <button
                                    v-for="(choice, idx) in COVER_CHOICES"
                                    :key="choice.id"
                                    type="button"
                                    role="tab"
                                    class="doc-carousel-dot"
                                    :class="{ active: idx === coverChoiceIndex }"
                                    :aria-selected="idx === coverChoiceIndex ? 'true' : 'false'"
                                    :aria-label="choice.label"
                                    @click="selectCoverChoice(choice.id)"
                                ></button>
                            </div>
                            <span class="doc-carousel-counter">{{ coverChoiceIndex + 1 }} / {{ COVER_CHOICES.length }}</span>
                        </div>
                    </div>
                </div>

                <label class="inline-check apply-remember-check" style="margin-top: 10px;">
                    <input
                        v-model="rememberLetterChoice"
                        type="checkbox"
                        @change="onRememberLetterChoiceToggle"
                    />
                    <span>Remember this cover letter choice &amp; template for "{{ activeProfileObj.profile_name || 'Default' }}"</span>
                </label>

                <div class="apply-step-footer">
                    <button type="button" class="secondary-btn" @click="goToStep(2)">
                        ← Match &amp; Tailor
                    </button>
                    <button type="button" class="primary-btn" @click="goToStep(4)">
                        Next: Review →
                    </button>
                </div>
            </div>

            <!-- Step 4: Review -->
            <div v-else class="pwa-card">
                <div class="card-header-bar">
                    <h2>Review</h2>
                </div>

                <div class="apply-preview-grid">
                    <div v-for="f in previewFields" :key="f.label" class="apply-preview-item">
                        <span class="apply-preview-label">{{ f.label }}</span>
                        <span class="apply-preview-value">{{ f.value }}</span>
                    </div>
                </div>

                <input
                    ref="reviewFileInput"
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.md"
                    class="ao-hidden-input"
                    aria-label="Pick resume file from file manager"
                    @change="onReviewFilePicked"
                />

                <div class="apply-submit-docs-grid ao-section-spaced">
                    <div>
                        <div class="doc-preview-toolbar">
                            <div class="ai-score-summary">
                                <strong>Resume</strong>
                                <span v-if="isUsingTailoredInReview" class="ao-pill" data-status="complete">Modified</span>
                            </div>
                            <div class="ai-letter-actions">
                                <button
                                    type="button"
                                    class="secondary-btn btn-xs"
                                    aria-label="Choose resume file from file manager"
                                    @click="triggerReviewFilePicker"
                                >
                                    Pick File
                                </button>
                                <button
                                    v-if="reviewResumeUsedInfo.hasFile"
                                    type="button"
                                    class="secondary-btn btn-xs"
                                    aria-label="Download attached resume file"
                                    @click="downloadReviewResumeFile"
                                >
                                    Download
                                </button>
                                <div v-if="tailoredCvResult" class="view-mode-toggle" role="group" aria-label="Choose original or tailored resume">
                                    <button type="button" class="view-mode-btn" :class="{ active: isUsingTailoredInReview }" @click="useTailoredForApplication = true">
                                        Modified
                                    </button>
                                    <button type="button" class="view-mode-btn" :class="{ active: !isUsingTailoredInReview }" @click="useTailoredForApplication = false">
                                        Original
                                    </button>
                                </div>
                                <div v-if="reviewResumeUsedInfo.hasFile" class="view-mode-toggle" role="group" aria-label="Resume submission payload">
                                    <button type="button" class="view-mode-btn" :class="{ active: reviewResumePayload === 'file' }" @click="reviewResumePayload = 'file'">
                                        {{ reviewResumeUsedInfo.kind }} File
                                    </button>
                                    <button type="button" class="view-mode-btn" :class="{ active: reviewResumePayload === 'text' }" @click="reviewResumePayload = 'text'">
                                        Plain Text
                                    </button>
                                </div>
                                <div v-else class="view-mode-toggle" role="group" aria-label="Resume preview format">
                                    <button type="button" class="view-mode-btn" :class="{ active: !reviewResumeTextPreview }" @click="reviewResumeTextPreview = false">
                                        Doc
                                    </button>
                                    <button type="button" class="view-mode-btn" :class="{ active: reviewResumeTextPreview }" @click="reviewResumeTextPreview = true">
                                        Plain Text
                                    </button>
                                </div>
                                <DocExportMenu v-if="reviewResume" @export="exportReviewResume" />
                            </div>
                        </div>
                        <template v-if="reviewResume">
                            <DocPreviewFrame
                                v-if="reviewResumePayload === 'file' || (!reviewResumeUsedInfo.hasFile && !reviewResumeTextPreview)"
                                :html="reviewResumeLayoutInfo.html"
                                :title="reviewResume.title || 'Resume'"
                                :subtitle="reviewResumePayload === 'file' ? `Will upload file: ${reviewResume.file_name} (${reviewResumeUsedInfo.kind}) — distinct from Plain Text` : 'Formatted preview — Plain Text will be used (no file attached)'"
                                :file-name="reviewResume.file_name || ''"
                                :can-rename-file="Boolean(reviewResumeUsedInfo.hasFile)"
                                frame-title="Submit Resume Preview"
                                @rename-file="onRenameReviewResumeFile"
                            />
                            <div v-else class="ai-letter-panel">
                                <pre class="ai-history-response">{{ reviewResume.plain_text || '(No plain text stored)' }}</pre>
                                <span class="status-msg">
                                    {{ reviewResumeUsedInfo.hasFile ? `Will use Plain Text only (${reviewResume.file_name} skipped)` : 'Will use Plain Text (no file attached)' }}
                                </span>
                            </div>
                        </template>
                        <div v-else class="status-msg">No resume variant selected.</div>
                    </div>

                    <div>
                        <div class="doc-preview-toolbar">
                            <strong>Cover Letter</strong>
                            <div v-if="hasCoverLetterPreview" class="ai-letter-actions">
                                <div v-if="coverUsedInfo.hasFile" class="view-mode-toggle" role="group" aria-label="Cover letter submission payload">
                                    <button type="button" class="view-mode-btn" :class="{ active: reviewCoverPayload === 'file' }" @click="reviewCoverPayload = 'file'">
                                        {{ coverUsedInfo.kind }} File
                                    </button>
                                    <button type="button" class="view-mode-btn" :class="{ active: reviewCoverPayload === 'text' }" @click="reviewCoverPayload = 'text'">
                                        Plain Text
                                    </button>
                                </div>
                                <div v-else class="view-mode-toggle" role="group" aria-label="Cover letter preview format">
                                    <button type="button" class="view-mode-btn" :class="{ active: !reviewCoverTextPreview }" @click="reviewCoverTextPreview = false">
                                        Doc
                                    </button>
                                    <button type="button" class="view-mode-btn" :class="{ active: reviewCoverTextPreview }" @click="reviewCoverTextPreview = true">
                                        Plain Text
                                    </button>
                                </div>
                                <DocExportMenu @export="exportCoverLetter" />
                            </div>
                        </div>
                        <template v-if="hasCoverLetterPreview">
                            <DocPreviewFrame
                                v-if="reviewCoverPayload === 'file' || (!coverUsedInfo.hasFile && !reviewCoverTextPreview)"
                                :html="coverPreviewHtml"
                                :title="`Cover Letter - ${activeVacancy.full_position_name || 'Application'}`"
                                :subtitle="reviewCoverPayload === 'file' ? `Will use attached file: ${coverLetterFileName} (${coverUsedInfo.kind})` : `Will fill form text: Plain Text (${letterWordCount} words)`"
                                frame-title="Submit Cover Letter Preview"
                            />
                            <div v-else class="ai-letter-panel">
                                <pre class="ai-history-response">{{ letterText || `[Attached File: ${coverLetterFileName}]` }}</pre>
                                <span class="status-msg">
                                    {{ `Will fill form text: Plain Text (${letterWordCount} words)` }}
                                </span>
                            </div>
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
                        {{ submissionMode === 'manual' ? 'Open' : 'Autofill' }}
                    </button>
                    <button type="button" class="primary-btn" :disabled="submitting" aria-label="Confirm and Submit" @click="confirmAndSubmit">
                        {{ submitting ? 'Submitting...' : 'Submit' }}
                    </button>
                    <span class="status-msg">{{ applyStatus }}</span>
                </div>
            </div>

            <iframe ref="printFrame" title="Document Print Frame" class="ao-print-frame"></iframe>
        </template>
    </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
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
import DocCarousel from '../components/DocCarousel.vue';
import DocExportMenu from '../components/DocExportMenu.vue';
import DocPreviewFrame from '../components/DocPreviewFrame.vue';
import FormMapPanel from '../components/FormMapPanel.vue';
import { callBackendAiTask, resetBackendAiSession } from '../services/backendAiClient.js';
import {
    mergeTailoredResumeStructure,
    parseCoverLetterStructure,
    parseResumeStructure,
    removeBulletFromJobAndSyncSkills,
    serializeResumeStructure,
} from '../services/documentStructure.js';
import {
    buildCoverLetterHtml,
    buildResumeHtml,
    evaluateResumeLayout,
    LETTER_TEMPLATES,
    RESUME_TEMPLATES,
} from '../services/documentTemplates.js';
import {
    buildTailoredResumeFile,
    exportCoverLetterAsMarkdown,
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
const reviewFileInput = ref(null);
const coverFileInput = ref(null);

const selectedVacancyId = ref('');
const fallbackVacancy = ref(null);
const selectedResumeId = ref('');
const currentStep = ref(1);
const showResumeUploader = ref(false);
const showCoverUploader = ref(false);

const rememberResume = ref(false);
const rememberCvStrategy = ref(false);
const rememberLetterChoice = ref(false);
const rememberSubmissionMode = ref(false);
const reviewResumePayload = ref('text');
const reviewResumeTextPreview = ref(false);
const reviewCoverPayload = ref('text');
const reviewCoverTextPreview = ref(false);

const selectedMissingSkills = ref(new Set());
const selectedIssueIds = ref(new Set());
const selectedTailorActions = ref(new Set());
const tailoredAnalysisResult = ref(null);

const TAILOR_ACTION_OPTIONS = [
    { id: 'add_same_skill_bullets', label: 'Add Skill Bullets', requiresFlag: true, prompt: 'Add concise bullets emphasizing matching technical skills.' },
    { id: 'add_summary', label: 'Add / Tailor Summary', requiresFlag: true, prompt: 'Add or refine the About Me / Summary section for this role.' },
    { id: 'add_skills_section', label: 'Organize Skills Section', requiresFlag: true, prompt: 'Ensure a structured Skills section highlights key technologies.' },
    { id: 'add_experience', label: 'Enhance Experience', requiresFlag: true, prompt: 'Clarify experience dates, project depth, and measurable outcomes.' },
    { id: 'add_education', label: 'Add Education Section', requiresFlag: true, prompt: 'Add an Education section with degree, institution, or relevant coursework.' },
    { id: 'add_links', label: 'Add Links Section', requiresFlag: true, prompt: 'Add a Links or Portfolio section referencing relevant technical profiles or projects.' },
    { id: 'condense_one_page', label: 'Condense to 1 Page', requiresFlag: true, prompt: 'Keep phrasing tight so the resume fits on 1 page.' },
    { id: 'translate_language', label: 'Adapt Language', requiresFlag: true, prompt: 'Match the language of the job posting.' },
    { id: 'conservative', label: 'Minimal Edits', requiresFlag: false, prompt: 'Keep edits conservative and preserve original phrasing.' },
    { id: 'assertive', label: 'Stronger Verbs', requiresFlag: false, prompt: 'Use stronger action verbs and impact framing.' },
];

const coverLetterMimeType = ref('');
const coverChoice = ref('template');
const isBoilerplateSeeded = ref(false);
let coverTouchStartX = 0;

const COVER_CHOICES = [
    { id: 'template', label: 'Use Template', desc: 'Pick a structured template pre-filled for this role' },
    { id: 'ai', label: 'Generate with AI', desc: 'Tailor a letter using your resume & instructions' },
    { id: 'manual', label: 'Type Manually', desc: 'Edit a pretyped boilerplate or upload your own file' },
];
const coverChoiceIndex = computed(() => Math.max(0, COVER_CHOICES.findIndex((c) => c.id === coverChoice.value)));
const currentCoverChoice = computed(() => COVER_CHOICES[coverChoiceIndex.value] || COVER_CHOICES[0]);

const APPLY_STEPS = [
    { id: 1, label: 'Resume' },
    { id: 2, label: 'Match & Tailor' },
    { id: 3, label: 'Cover Letter' },
    { id: 4, label: 'Review' },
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
const useTailoredForApplication = ref(false);
const tailoredSavedVariantId = ref('');
const customTailoredFileName = ref('');
const skipNextResumeReload = ref(false);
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

function detectDocFormatTag(doc, textFallback = '') {
    const fname = String(doc?.file_name || '').trim();
    const mime = String(doc?.mime_type || '').toLowerCase();
    if (fname) {
        const lower = fname.toLowerCase();
        if (lower.endsWith('.pdf') || mime === 'application/pdf') return { kind: 'PDF', detail: `Will upload PDF: ${fname}`, hasFile: true };
        if (lower.endsWith('.docx') || mime.includes('wordprocessingml')) return { kind: 'DOCX', detail: `Will upload DOCX: ${fname}`, hasFile: true };
        if (lower.endsWith('.doc') || mime === 'application/msword') return { kind: 'DOC', detail: `Will upload DOC: ${fname}`, hasFile: true };
        if (lower.endsWith('.md') || lower.endsWith('.markdown')) return { kind: 'MD', detail: `Will upload MD: ${fname}`, hasFile: true };
        if (lower.endsWith('.txt') || mime === 'text/plain') return { kind: 'TXT', detail: `Will upload TXT: ${fname}`, hasFile: true };
        return { kind: 'FILE', detail: `Will upload file: ${fname}`, hasFile: true };
    }
    if (String(textFallback || doc?.plain_text || '').trim()) {
        return { kind: 'Plain Text', detail: 'Plain Text only (no file attached)', hasFile: false };
    }
    return { kind: 'None', detail: 'None', hasFile: false };
}

const isUsingTailoredInReview = computed(() => Boolean(useTailoredForApplication.value && tailoredCvResult.value && activeResume.value));

function nextNaturalResumeInfo() {
    const existingTitles = new Set(
        store.profileResumes.map((r) => String(r.title || '').trim().toLowerCase())
    );
    const existingFiles = new Set(
        store.profileResumes.map((r) => String(r.file_name || '').replace(/\.[^.]+$/, '').trim().toLowerCase())
    );
    let n = Math.max(2, store.profileResumes.length + 1);
    while (existingTitles.has(`resume ${n}`) || existingFiles.has(`resume${n}`)) {
        n++;
    }
    return { title: `Resume ${n}`, fileBase: `Resume${n}` };
}

const predictedTailoredFileMeta = computed(() => {
    const resume = activeResume.value;
    const tailored = tailoredCvResult.value;
    if (!resume || !tailored) return { file_name: '', mime_type: '' };
    if (tailoredSavedVariantId.value && tailoredSavedVariantId.value === resume.id && resume.file_name) {
        return { file_name: resume.file_name, mime_type: resume.mime_type || 'application/pdf' };
    }
    const sample = `${activeProfileObj.value?.first_name || ''} ${activeProfileObj.value?.last_name || ''} ${tailored.tailored_plain_text || ''}`;
    const isAsciiLatin = /^[\t\n\r\x20-\x7E\xA0-\xFF]*$/.test(
        sample.replace(/[\u2022\u25CF\u25AA\u2013\u2014\u2018\u2019\u201C\u201D\u00A0]/g, '-')
    );
    const defaultExt = isAsciiLatin ? '.pdf' : '.doc';
    const defaultMime = isAsciiLatin ? 'application/pdf' : 'application/msword';
    if (customTailoredFileName.value) {
        const stem = customTailoredFileName.value.replace(/\.[^.]+$/, '');
        return { file_name: `${stem}${defaultExt}`, mime_type: defaultMime };
    }
    const natural = nextNaturalResumeInfo();
    return { file_name: `${natural.fileBase}${defaultExt}`, mime_type: defaultMime };
});

const reviewResume = computed(() => {
    const base = activeResume.value;
    if (!base) return null;
    if (!isUsingTailoredInReview.value) return base;
    const tailored = tailoredCvResult.value;
    const displayTitle =
        tailoredSavedVariantId.value && tailoredSavedVariantId.value === base.id
            ? base.title
            : nextNaturalResumeInfo().title;
    return {
        ...base,
        title: displayTitle,
        summary: tailored.tailored_summary || base.summary,
        plain_text: tailored.tailored_plain_text,
        skills: tailored.structured?.skills || base.skills || [],
        file_name: predictedTailoredFileMeta.value.file_name || base.file_name || null,
        mime_type: predictedTailoredFileMeta.value.mime_type || base.mime_type || null,
    };
});

const reviewResumeLayoutInfo = computed(() => {
    if (!reviewResume.value) return { html: '', estimatedPages: 1, summaryDropped: false };
    if (isUsingTailoredInReview.value) return tailoredLayoutInfo.value;
    return resumeLayoutInfo.value;
});

const resumeUsedInfo = computed(() => detectDocFormatTag(activeResume.value, activeResume.value?.plain_text));
const reviewResumeUsedInfo = computed(() => detectDocFormatTag(reviewResume.value, reviewResume.value?.plain_text));

const coverUsedInfo = computed(() => {
    if (coverLetterFileName.value) {
        return detectDocFormatTag({ file_name: coverLetterFileName.value, mime_type: coverLetterMimeType.value }, letterText.value);
    }
    if (letterText.value.trim()) {
        return { kind: 'Plain Text', detail: `Plain Text (${letterWordCount.value} words)`, hasFile: false };
    }
    return { kind: 'None', detail: 'None', hasFile: false };
});

function getResumeSlideSubtitle(r) {
    const info = detectDocFormatTag(r, r?.plain_text);
    return `${info.detail} · Updated ${formatDate(r?.updated_at)}`;
}

watch(
    () => reviewResumeUsedInfo.value.hasFile,
    (hasFile) => {
        reviewResumePayload.value = hasFile ? 'file' : 'text';
    },
    { immediate: true }
);

watch(
    () => coverUsedInfo.value.hasFile,
    (hasFile) => {
        reviewCoverPayload.value = hasFile ? 'file' : 'text';
    },
    { immediate: true }
);

const baseIssues = computed(() => {
    const src = tailoredAnalysisResult.value || analysisResult.value;
    const raw = Array.isArray(src?.issues) ? [...src.issues] : [];
    if (combinedMissingSkills.value.length > 0 && !raw.some((it) => it.id === 'missing_skills')) {
        raw.unshift({
            id: 'missing_skills',
            skills: combinedMissingSkills.value.map((s) => s.name),
            label: `Has Missing Skill: ${combinedMissingSkills.value.map((s) => s.name).join(', ')}`,
            impactPts: -Math.max(4, Math.min(30, combinedMissingSkills.value.length * 5)),
            actionType: 'add_same_skill_bullets',
            actionPrompt: '',
        });
    }
    return raw;
});

const remainingMissingSkills = computed(() =>
    combinedMissingSkills.value.filter((s) => !selectedMissingSkills.value.has(s.name))
);

const remainingMissingSkillsCount = computed(() => remainingMissingSkills.value.length);

const activeIssues = computed(() =>
    baseIssues.value.map((issue) => {
        if (issue.id !== 'missing_skills') return issue;
        const allNames = combinedMissingSkills.value.length
            ? combinedMissingSkills.value.map((s) => s.name)
            : (issue.skills || []);
        const remainingNames = allNames.filter((name) => !selectedMissingSkills.value.has(name));
        const shownNames = remainingNames.length > 0 ? remainingNames : allNames;
        const scaledImpact = allNames.length > 0 && remainingNames.length > 0
            ? Math.min(-1, Math.round((issue.impactPts * remainingNames.length) / allNames.length))
            : issue.impactPts;
        return {
            ...issue,
            label: `Has Missing Skill: ${shownNames.join(', ')}`,
            impactPts: scaledImpact,
        };
    })
);

const flaggedActionTypes = computed(() => {
    const set = new Set();
    for (const issue of activeIssues.value) {
        if (issue.actionType) set.add(issue.actionType);
    }
    return set;
});

function isTailorActionEnabled(act) {
    if (!act?.requiresFlag) return true;
    return flaggedActionTypes.value.has(act.id);
}

const allMissingSkillsSelected = computed(
    () =>
        combinedMissingSkills.value.length > 0 &&
        combinedMissingSkills.value.every((s) => selectedMissingSkills.value.has(s.name))
);

function isIssueSelected(issue) {
    if (issue.id === 'missing_skills') {
        return allMissingSkillsSelected.value;
    }
    return selectedIssueIds.value.has(issue.id);
}

function syncAssembledPromptFromSelections() {
    const parts = [];
    if (selectedMissingSkills.value.size > 0) {
        parts.push(`Add bullet points or skills showcasing: ${Array.from(selectedMissingSkills.value).join(', ')}.`);
    }
    for (const issue of activeIssues.value) {
        if (issue.id !== 'missing_skills' && selectedIssueIds.value.has(issue.id) && issue.actionPrompt) {
            parts.push(issue.actionPrompt);
        }
    }
    for (const opt of TAILOR_ACTION_OPTIONS) {
        if (isTailorActionEnabled(opt) && selectedTailorActions.value.has(opt.id) && opt.prompt) {
            parts.push(opt.prompt);
        }
    }
    cvAdditionalPrompt.value = parts.join(' ');
}

function toggleMissingSkill(skillName) {
    const next = new Set(selectedMissingSkills.value);
    if (next.has(skillName)) next.delete(skillName);
    else next.add(skillName);
    selectedMissingSkills.value = next;

    const nextActions = new Set(selectedTailorActions.value);
    if (next.size > 0) nextActions.add('add_same_skill_bullets');
    else nextActions.delete('add_same_skill_bullets');
    selectedTailorActions.value = nextActions;

    const nextIssues = new Set(selectedIssueIds.value);
    if (combinedMissingSkills.value.length > 0 && combinedMissingSkills.value.every((s) => next.has(s.name))) {
        nextIssues.add('missing_skills');
    } else {
        nextIssues.delete('missing_skills');
    }
    selectedIssueIds.value = nextIssues;
    syncAssembledPromptFromSelections();
}

function toggleAllMissingSkills() {
    const nextActions = new Set(selectedTailorActions.value);
    const nextIssues = new Set(selectedIssueIds.value);
    if (allMissingSkillsSelected.value) {
        selectedMissingSkills.value = new Set();
        nextActions.delete('add_same_skill_bullets');
        nextIssues.delete('missing_skills');
    } else {
        selectedMissingSkills.value = new Set(combinedMissingSkills.value.map((s) => s.name));
        if (selectedMissingSkills.value.size > 0) {
            nextActions.add('add_same_skill_bullets');
            nextIssues.add('missing_skills');
        }
    }
    selectedTailorActions.value = nextActions;
    selectedIssueIds.value = nextIssues;
    syncAssembledPromptFromSelections();
}

function toggleIssueSelection(issue) {
    if (issue.id === 'missing_skills') {
        toggleAllMissingSkills();
        return;
    }
    const next = new Set(selectedIssueIds.value);
    const nextActions = new Set(selectedTailorActions.value);
    if (next.has(issue.id)) {
        next.delete(issue.id);
        if (issue.actionType) {
            const stillUsedByOther = activeIssues.value.some(
                (other) => other.id !== issue.id && next.has(other.id) && other.actionType === issue.actionType
            );
            if (!stillUsedByOther) nextActions.delete(issue.actionType);
        }
    } else {
        next.add(issue.id);
        if (issue.actionType) {
            nextActions.add(issue.actionType);
        }
    }
    selectedIssueIds.value = next;
    selectedTailorActions.value = nextActions;
    syncAssembledPromptFromSelections();
}

function toggleTailorAction(actionId) {
    const opt = TAILOR_ACTION_OPTIONS.find((a) => a.id === actionId);
    if (!opt || !isTailorActionEnabled(opt)) return;
    const next = new Set(selectedTailorActions.value);
    if (next.has(actionId)) next.delete(actionId);
    else next.add(actionId);
    selectedTailorActions.value = next;
    syncAssembledPromptFromSelections();
    if (rememberCvStrategy.value && activeProfileId.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, {
            cvActions: Array.from(selectedTailorActions.value),
            resumeTemplate: selectedResumeTemplate.value,
            targetPages: Number(targetPages.value) || 0,
        });
    }
}

function renderResumeItemHtml(r) {
    return buildResumeHtml({
        profile: activeProfileObj.value,
        resume: r,
        templateId: selectedResumeTemplate.value,
        targetPages: targetPages.value,
    });
}

function buildBoilerplateText(style = letterTemplateStyle.value) {
    const vac = activeVacancy.value;
    const p = activeProfileObj.value || {};
    const r = activeResume.value;
    const fullName = `${p.first_name || ''} ${p.last_name || ''}`.trim() || p.profile_name || '[Your Name]';
    const roleTitle = vac?.full_position_name || 'this position';
    const company = companyLabel.value || '';
    const companyPart = company ? ` at ${company}` : '';
    const skillsList = (r?.skills && r.skills.length ? r.skills : (analysisResult.value?.coveredSkills || [])).slice(0, 5);
    const skillsPart = skillsList.length ? skillsList.join(', ') : 'relevant engineering and problem-solving skills';

    if (style === 'concise_startup') {
        return [
            `Hi ${company || 'Hiring'} Team,`,
            '',
            `I would love to join as ${roleTitle}. My hands-on experience with ${skillsPart} directly aligns with what your team is building.`,
            '',
            'I enjoy shipping reliable features quickly, collaborating across product and engineering, and taking ownership from idea to production.',
            '',
            'Best regards,',
            fullName,
        ].join('\n');
    }
    if (style === 'technical_impact') {
        return [
            'Dear Hiring Team,',
            '',
            `I am applying for the ${roleTitle} role${companyPart}. My core experience spans ${skillsPart}, closely matching your technical requirements.`,
            '',
            'Highlights I bring:',
            '- Designing and shipping maintainable, well-tested production systems',
            '- Improving reliability, observability, and delivery speed',
            '- Partnering across teams to turn ambiguous requirements into clean software',
            '',
            'Thank you for reviewing my application.',
            '',
            'Best regards,',
            fullName,
        ].join('\n');
    }
    return [
        'Dear Hiring Team,',
        '',
        `I am writing to express my interest in the ${roleTitle} position${companyPart}. With practical experience in ${skillsPart}, my background aligns closely with your team's goals.`,
        '',
        r?.summary
            ? r.summary.trim()
            : 'In my recent roles, I have delivered dependable production solutions and collaborated effectively across teams to achieve measurable outcomes.',
        '',
        'Thank you for your time and consideration. I welcome the opportunity to discuss how I can contribute.',
        '',
        'Sincerely,',
        fullName,
    ].join('\n');
}

const hasCoverLetterPreview = computed(() => Boolean(coverLetterFileName.value || letterText.value.trim()));

const coverPreviewHtml = computed(() => {
    const body = coverChoice.value === 'template'
        ? (letterText.value.trim() || buildBoilerplateText(letterTemplateStyle.value))
        : (letterText.value || (coverLetterFileName.value ? `[Attached Cover Letter: ${coverLetterFileName.value}]` : ''));
    if (!body) return '';
    return buildCoverLetterHtml({
        profile: activeProfileObj.value,
        vacancyTitle: activeVacancy.value?.full_position_name || '',
        companyName: companyLabel.value || '',
        bodyText: body,
        templateId: letterTemplateStyle.value,
    });
});

function selectCoverChoice(choiceId) {
    coverChoice.value = choiceId;
    if (choiceId === 'manual' && !letterText.value.trim()) {
        letterText.value = buildBoilerplateText(letterTemplateStyle.value);
        isBoilerplateSeeded.value = true;
    }
    if (rememberLetterChoice.value && activeProfileId.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, {
            coverChoice: coverChoice.value,
            letterTemplateStyle: letterTemplateStyle.value,
        });
    }
}

function goToCoverChoiceSlide(idx) {
    const wrapped = (idx + COVER_CHOICES.length) % COVER_CHOICES.length;
    selectCoverChoice(COVER_CHOICES[wrapped].id);
}

function onCoverTouchStart(e) {
    coverTouchStartX = e.changedTouches?.[0]?.clientX ?? 0;
}

function onCoverTouchEnd(e) {
    const endX = e.changedTouches?.[0]?.clientX ?? 0;
    const dx = endX - coverTouchStartX;
    if (dx > 50) goToCoverChoiceSlide(coverChoiceIndex.value - 1);
    else if (dx < -50) goToCoverChoiceSlide(coverChoiceIndex.value + 1);
}

function applySelectedCoverTemplate(overwrite = true) {
    if (!overwrite && letterText.value.trim()) return;
    if (
        overwrite &&
        letterText.value.trim() &&
        isLetterDirty.value &&
        !isBoilerplateSeeded.value &&
        !confirm('Replace your current cover letter edits with this template?')
    ) {
        return;
    }
    letterText.value = buildBoilerplateText(letterTemplateStyle.value);
    isBoilerplateSeeded.value = true;
    letterStatus.value = 'Applied cover letter template.';
}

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

function applyProfileRememberedDefaults({ forceResumeDefault = false } = {}) {
    const pid = activeProfileId.value;
    const defs = store.getProfileApplyDefaults(pid);

    const hasValidSelected = Boolean(
        selectedResumeId.value && store.profileResumes.some((r) => r.id === selectedResumeId.value)
    );
    if (defs.resumeId && store.profileResumes.some((r) => r.id === defs.resumeId)) {
        rememberResume.value = true;
        if (forceResumeDefault || !hasValidSelected) {
            selectedResumeId.value = defs.resumeId;
        }
    } else {
        rememberResume.value = false;
        if (forceResumeDefault || !hasValidSelected) {
            selectedResumeId.value = store.activeResumeId || store.profileResumes[0]?.id || '';
        }
    }

    if (Array.isArray(defs.cvActions) && defs.cvActions.length) {
        selectedTailorActions.value = new Set(defs.cvActions);
        rememberCvStrategy.value = true;
    } else if (defs.cvStrategy) {
        cvStrategy.value = defs.cvStrategy;
        selectedTailorActions.value = new Set([defs.cvStrategy]);
        rememberCvStrategy.value = true;
    } else {
        rememberCvStrategy.value = false;
    }

    if (defs.coverChoice || defs.letterTemplateStyle) {
        if (defs.letterTemplateStyle) letterTemplateStyle.value = defs.letterTemplateStyle;
        if (defs.coverChoice && COVER_CHOICES.some((c) => c.id === defs.coverChoice)) {
            coverChoice.value = defs.coverChoice;
        }
        rememberLetterChoice.value = true;
    } else {
        rememberLetterChoice.value = false;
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
    ([nextPid], prev) => {
        const profileChanged = Boolean(prev && nextPid !== prev[0]);
        applyProfileRememberedDefaults({ forceResumeDefault: profileChanged });
    },
    { immediate: true }
);

watch(
    () => activeVacancy.value?.id,
    () => {
        currentStep.value = 1;
        showResumeUploader.value = false;
        showCoverUploader.value = false;
        useTailoredForApplication.value = false;
        tailoredSavedVariantId.value = '';
        customTailoredFileName.value = '';
        applyProfileRememberedDefaults({ forceResumeDefault: true });
    },
    { immediate: true }
);

watch(
    () => [activeVacancy.value?.id, selectedResumeId.value],
    async () => {
        if (skipNextResumeReload.value) {
            skipNextResumeReload.value = false;
            refreshAnalyzer();
            return;
        }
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
        store.saveProfileApplyDefaults(activeProfileId.value, {
            resumeId: selectedResumeId.value,
            resumeTemplate: selectedResumeTemplate.value,
            targetPages: Number(targetPages.value) || 0,
        });
    }
    await loadStateForVacancyAndResume();
}

function onRememberResumeToggle() {
    if (!activeProfileId.value) return;
    if (rememberResume.value && selectedResumeId.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, {
            resumeId: selectedResumeId.value,
            resumeTemplate: selectedResumeTemplate.value,
            targetPages: Number(targetPages.value) || 0,
        });
        store.notify('Remembered resume choice & settings for this profile.', 'success');
    } else {
        store.clearProfileApplyDefaults(activeProfileId.value, ['resumeId', 'resumeTemplate', 'targetPages']);
    }
}

function onRememberCvStrategyToggle() {
    if (!activeProfileId.value) return;
    if (rememberCvStrategy.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, {
            cvActions: Array.from(selectedTailorActions.value),
            resumeTemplate: selectedResumeTemplate.value,
            targetPages: Number(targetPages.value) || 0,
        });
        store.notify('Remembered tailoring actions & template for this profile.', 'success');
    } else {
        store.clearProfileApplyDefaults(activeProfileId.value, ['cvActions', 'cvStrategy']);
    }
}

function onLetterTemplateChanged() {
    if (rememberLetterChoice.value && activeProfileId.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, {
            coverChoice: coverChoice.value,
            letterTemplateStyle: letterTemplateStyle.value,
        });
    }
}

function onRememberLetterChoiceToggle() {
    if (!activeProfileId.value) return;
    if (rememberLetterChoice.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, {
            coverChoice: coverChoice.value,
            letterTemplateStyle: letterTemplateStyle.value,
        });
        store.notify('Remembered cover letter choice & template for this profile.', 'success');
    } else {
        store.clearProfileApplyDefaults(activeProfileId.value, ['coverChoice', 'letterTemplateStyle']);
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
    if (rememberResume.value || rememberCvStrategy.value) {
        store.saveProfileApplyDefaults(activeProfileId.value, {
            resumeTemplate: selectedResumeTemplate.value,
            targetPages: Number(targetPages.value) || 0,
        });
    }
    refreshAnalyzer();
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
        coverLetterPendingFile.value = null;
        isBoilerplateSeeded.value = false;
        coverChoice.value = 'template';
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
    coverLetterPendingFile.value = null;
    isBoilerplateSeeded.value = false;
    selectedMissingSkills.value = new Set();
    selectedIssueIds.value = new Set();
    tailoredAnalysisResult.value = null;
    tailoredCvResult.value = null;
    const savedCoverChoice = store.getProfileApplyDefaults(profId).coverChoice;
    if (savedCoverChoice && COVER_CHOICES.some((c) => c.id === savedCoverChoice)) {
        coverChoice.value = savedCoverChoice;
        if (savedCoverChoice === 'manual' && !letterText.value.trim()) {
            letterText.value = buildBoilerplateText(letterTemplateStyle.value);
            isBoilerplateSeeded.value = true;
        }
    } else {
        coverChoice.value = lastLoadedText.value.trim() ? 'manual' : 'template';
    }
    refreshAnalyzer();
}

function refreshAnalyzer() {
    if (!activeVacancy.value) {
        analysisResult.value = null;
        return;
    }
    analysisResult.value = analyzeVacancyAndResume(activeVacancy.value, activeResume.value, {
        profile: activeProfileObj.value,
        templateId: selectedResumeTemplate.value,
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
        const parsedResumeCtx = parseResumeStructure(resume.plain_text || '', {
            summary: resume.summary,
            skills: resume.skills || [],
            profile: personalData,
        });
        const structuredResumeText = sanitizeTextForAi(
            serializeResumeStructure(parsedResumeCtx) || resume.plain_text || `${resume.title || ''}\nSkills: ${(resume.skills || []).join(', ')}`,
            personalData
        );
        if (useBackendAi.value) {
            const vacText = sanitizeTextForAi(`${vac.full_position_name || ''}\n\n${vac.description || ''}`, personalData);
            const backendRes = await callBackendAiTask(
                store.settings.server_base_url,
                '/api/ai/match',
                {
                    vacancyId: vac.id,
                    positionName: vac.full_position_name || null,
                    vacancyText: vacText,
                    resumeText: structuredResumeText,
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
                () => callExtension('ai_evaluate_match', {
                    vacancyId: vac.id,
                    resumeId: resume.id,
                    vacancy: vac,
                    resume: { ...resume, plain_text: structuredResumeText },
                }, 45000),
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
            res = await evaluateVacancyMatch(vac, { ...resume, plain_text: structuredResumeText }, {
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

        const chosenActions = Array.from(selectedTailorActions.value);
        let backendStrategy = 'add_same_skill_bullets';
        if (chosenActions.includes('conservative')) backendStrategy = 'conservative';
        else if (chosenActions.includes('assertive')) backendStrategy = 'assertive';
        else if (selectedMissingSkills.value.size > 0 && !chosenActions.includes('add_same_skill_bullets')) backendStrategy = 'bridge_missing_skills';
        else if (chosenActions.includes('add_summary') || chosenActions.includes('add_skills_section')) backendStrategy = 'summary_and_keywords';

        const effectiveStrategy = chosenActions.join(',') || cvStrategy.value;
        const docLang = detectTextLanguage(sanitizedBaseResume);
        const requestedAddedSkills = Array.from(selectedMissingSkills.value);
        const resumeContext = {
            skillGroups: origParsed.skillGroups,
            skills: origParsed.skills,
            jobs: origParsed.experience.map((e, index) => ({
                index,
                role: e.role,
                dateRange: e.dateRange,
                stack: e.stack,
                bullets: e.bullets,
            })),
            requestedMissingSkills: requestedAddedSkills,
        };
        const syncRuleText = requestedAddedSkills.length
            ? `Sync rules: Add ${requestedAddedSkills.join(', ')} in Skills, the matching job Stack, and a job bullet. If removing a bullet, prune reliant skills from Stack & Skills.`
            : `Sync rules: Add any new bullet skill to that job's Stack and Skills. If removing a bullet, prune reliant skills from Stack & Skills.`;
        const fullAdditionalPrompt = [cvAdditionalPrompt.value.trim(), syncRuleText].filter(Boolean).join('\n');
        const boundedBackendPrompt = fullAdditionalPrompt.slice(0, 980);

        if (useBackendAi.value) {
            const vacText = sanitizeTextForAi(`${vac.full_position_name || ''}\n\n${vac.description || ''}`, personalData);
            const backendRes = await callBackendAiTask(
                store.settings.server_base_url,
                '/api/ai/tailor-cv',
                {
                    sessionId: cvSessionId.value,
                    vacancyId: vac.id,
                    strategy: backendStrategy,
                    vacancyText: vacText,
                    originalResumeText: sanitizedBaseResume,
                    additionalPrompt: boundedBackendPrompt,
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
                strategy: effectiveStrategy,
                additionalPrompt: fullAdditionalPrompt,
                resumeContext,
                personalData,
                requestConsentFn: () => store.requestAiConsent(getEndpointLabel()),
            });
            modelUsed = rawOutput.model || 'local-cosine';
        }

        const merged = mergeTailoredResumeStructure(origParsed, rawOutput, personalData, { requestedAddedSkills });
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
        useTailoredForApplication.value = true;
        tailoredSavedVariantId.value = '';
        customTailoredFileName.value = '';
        tailoredAnalysisResult.value = analyzeVacancyAndResume(
            vac,
            {
                ...resume,
                summary: res.tailored_summary || resume.summary,
                plain_text: res.tailored_plain_text,
                skills: res.structured?.skills || resume.skills || [],
            },
            { profile: activeProfileObj.value, templateId: selectedResumeTemplate.value }
        );
        store.notify('CV tailored and selected for your application.', 'success');
    } catch (err) {
        store.notify(formatAiError('CV Tailoring', err), 'error', 6000);
    } finally {
        tailoringCv.value = false;
        aiStageLabel.value = '';
    }
}

function updateTailoredJobDate(jobIndex, nextDateRange) {
    const resume = activeResume.value;
    const vac = activeVacancy.value;
    if (!tailoredCvResult.value?.structured || !resume || !vac) return;
    const cloned = structuredClone(JSON.parse(JSON.stringify(tailoredCvResult.value.structured)));
    const exp = cloned.experience?.[jobIndex];
    if (!exp) return;
    exp.dateRange = String(nextDateRange || '').trim();
    const nextSerialized = serializeResumeStructure(cloned);
    const nextResult = {
        ...tailoredCvResult.value,
        structured: cloned,
        tailored_plain_text: nextSerialized,
    };
    tailoredCvResult.value = nextResult;
    useTailoredForApplication.value = true;
    tailoredAnalysisResult.value = analyzeVacancyAndResume(
        vac,
        {
            ...resume,
            summary: nextResult.tailored_summary || resume.summary,
            plain_text: nextResult.tailored_plain_text,
            skills: cloned.skills || [],
        },
        { profile: activeProfileObj.value, templateId: selectedResumeTemplate.value }
    );
}

function removeTailoredBullet(jobIndex, bulletIndex) {
    const resume = activeResume.value;
    const vac = activeVacancy.value;
    if (!tailoredCvResult.value?.structured || !resume || !vac) return;
    const res = removeBulletFromJobAndSyncSkills(tailoredCvResult.value.structured, jobIndex, bulletIndex);
    const nextResult = {
        ...tailoredCvResult.value,
        structured: res.structured,
        tailored_plain_text: res.serializedText,
    };
    tailoredCvResult.value = nextResult;
    useTailoredForApplication.value = true;
    tailoredAnalysisResult.value = analyzeVacancyAndResume(
        vac,
        {
            ...resume,
            summary: nextResult.tailored_summary || resume.summary,
            plain_text: nextResult.tailored_plain_text,
            skills: res.structured.skills || [],
        },
        { profile: activeProfileObj.value, templateId: selectedResumeTemplate.value }
    );
    if (res.removedSkills.length) {
        store.notify(`Removed bullet and pruned reliant skill(s): ${res.removedSkills.join(', ')}.`, 'info');
    }
}

async function resetCvSession() {
    if (cvSessionId.value && useBackendAi.value) {
        await resetBackendAiSession(store.settings.server_base_url, cvSessionId.value).catch(() => {});
    }
    cvSessionId.value = null;
    tailoredCvResult.value = null;
    useTailoredForApplication.value = false;
    tailoredSavedVariantId.value = '';
    customTailoredFileName.value = '';
    tailoredAnalysisResult.value = null;
    selectedMissingSkills.value = new Set();
    selectedIssueIds.value = new Set();
    cvAdditionalPrompt.value = '';
}

async function resetLetterSession() {
    if (letterSessionId.value && useBackendAi.value) {
        await resetBackendAiSession(store.settings.server_base_url, letterSessionId.value).catch(() => {});
    }
    letterSessionId.value = null;
    letterAdditionalPrompt.value = '';
}

async function onCoverHeaderReset() {
    if (coverChoice.value === 'ai' && letterSessionId.value) {
        await resetLetterSession();
        letterStatus.value = 'Started a new AI letter session.';
        return;
    }
    applySelectedCoverTemplate(true);
}

async function saveTailoredResumeAsVariant({ silent = false } = {}) {
    const resume = activeResume.value;
    const tailored = tailoredCvResult.value;
    if (!resume || !tailored) return null;

    const existingVariant = tailoredSavedVariantId.value
        ? store.profileResumes.find((r) => r.id === tailoredSavedVariantId.value)
        : null;
    const targetId = existingVariant ? existingVariant.id : newId();

    const natural = nextNaturalResumeInfo();
    const chosenFileBase = customTailoredFileName.value
        ? customTailoredFileName.value.replace(/\.[^.]+$/, '')
        : (existingVariant?.file_name ? existingVariant.file_name.replace(/\.[^.]+$/, '') : natural.fileBase);
    const variantTitle = existingVariant?.title || (customTailoredFileName.value
        ? customTailoredFileName.value.replace(/\.[^.]+$/, '').slice(0, 150)
        : natural.title);
    const variantSkills = tailored.structured?.skills || resume.skills || [];
    const variantPayload = {
        id: targetId,
        profile_id: resume.profile_id,
        title: variantTitle,
        summary: tailored.tailored_summary || resume.summary || null,
        plain_text: tailored.tailored_plain_text,
        skills: variantSkills,
    };
    const fileArtifact = await buildTailoredResumeFile({
        profile: activeProfileObj.value || {},
        templateId: selectedResumeTemplate.value,
        targetPages: targetPages.value,
        structuredOverride: tailored.structured || null,
        resume: variantPayload,
        fileBaseName: chosenFileBase,
    });
    await store.saveResume(variantPayload, {
        file_name: fileArtifact.file_name,
        mime_type: fileArtifact.mime_type,
        file_data_b64: fileArtifact.file_data_b64,
        clear_file: false,
    });
    skipNextResumeReload.value = true;
    selectedResumeId.value = store.activeResumeId || targetId;
    tailoredSavedVariantId.value = store.activeResumeId || targetId;
    customTailoredFileName.value = fileArtifact.file_name;
    useTailoredForApplication.value = true;
    if (!silent) {
        store.notify(
            existingVariant
                ? `Updated "${variantTitle}" (${fileArtifact.file_name}). Keep editing anytime.`
                : `Saved "${variantTitle}" (${fileArtifact.file_name}). Keep editing anytime.`,
            'success'
        );
    }
    return store.activeResumeId || targetId;
}

function triggerReviewFilePicker() {
    reviewFileInput.value?.click();
}

async function onReviewFilePicked(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
        store.notify(`File "${file.name}" exceeds the 10 MB limit.`, 'error');
        return;
    }
    try {
        const b64 = await fileToBase64(file);
        const extracted = await extractTextFromFile(file).catch(() => ({ text: '', method: 'none' }));
        const text = extracted.text || '';
        const detectedSkills = text ? detectSkillsFromText(text) : [];
        const profId = activeProfileId.value || (await ensureDefaultProfile()).id;
        store.activeProfileId = profId;

        const baseTitle = file.name.replace(/\.[^.]+$/, '').slice(0, 150) || nextNaturalResumeInfo().title;
        let uniqueTitle = baseTitle;
        if (store.profileResumes.some((r) => r.title && r.title.trim().toLowerCase() === uniqueTitle.toLowerCase())) {
            uniqueTitle = `${baseTitle} (${nextNaturalResumeInfo().title})`.slice(0, 150);
        }

        const existingByName = store.profileResumes.find(
            (r) => r.file_name && r.file_name.trim().toLowerCase() === file.name.trim().toLowerCase()
        );
        if (existingByName) {
            skipNextResumeReload.value = true;
            selectedResumeId.value = existingByName.id;
            useTailoredForApplication.value = false;
            reviewResumePayload.value = 'file';
            store.notify(`Selected existing resume "${existingByName.file_name}".`, 'info');
            return;
        }

        await store.saveResume(
            {
                id: newId(),
                profile_id: profId,
                title: uniqueTitle,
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
        skipNextResumeReload.value = true;
        selectedResumeId.value = store.activeResumeId || '';
        useTailoredForApplication.value = false;
        reviewResumePayload.value = 'file';
        store.notify(`Attached "${file.name}" for this application.`, 'success');
    } catch (err) {
        logger.error('ReviewApplyPage.onReviewFilePicked', err);
        store.notify(`Could not attach "${file.name}": ${err.message}`, 'error');
    }
}

async function downloadReviewResumeFile() {
    const r = reviewResume.value;
    if (!r) return;
    try {
        if (isUsingTailoredInReview.value) {
            const artifact = await buildTailoredResumeFile({
                profile: activeProfileObj.value || {},
                templateId: selectedResumeTemplate.value,
                targetPages: targetPages.value,
                structuredOverride: tailoredCvResult.value?.structured || null,
                resume: r,
                fileBaseName: (r.file_name || 'Resume2').replace(/\.[^.]+$/, ''),
            });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(artifact.blob);
            a.download = r.file_name || artifact.file_name;
            a.click();
            URL.revokeObjectURL(a.href);
            return;
        }
        const row = await db.resumes.get(r.id);
        if (row?.file_data) {
            const blob = row.file_data instanceof Blob
                ? row.file_data
                : new Blob([row.file_data], { type: row.mime_type || 'application/octet-stream' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = row.file_name || 'Resume.pdf';
            a.click();
            URL.revokeObjectURL(a.href);
        } else if (row?.file_data_b64 || r.file_data_b64) {
            const blob = base64ToBlob(row?.file_data_b64 || r.file_data_b64, r.mime_type || 'application/pdf');
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = r.file_name || 'Resume.pdf';
            a.click();
            URL.revokeObjectURL(a.href);
        } else {
            exportSelectedResume('pdf');
        }
    } catch (err) {
        store.notify(`Could not download file: ${err.message}`, 'error');
    }
}

async function onRenameReviewResumeFile(newName) {
    try {
        if (isUsingTailoredInReview.value && tailoredSavedVariantId.value !== selectedResumeId.value) {
            customTailoredFileName.value = newName;
            store.notify(`File name set to "${newName}".`, 'info');
            return;
        }
        if (activeResume.value?.id) {
            await store.renameResumeFile(activeResume.value.id, newName);
            customTailoredFileName.value = newName;
            store.notify(`Renamed attached file to "${newName}".`, 'success');
        }
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

async function onRenameCarouselResumeFile({ item, fileName }) {
    if (!item?.id) return;
    try {
        await store.renameResumeFile(item.id, fileName);
        store.notify(`Renamed attached file to "${fileName}".`, 'success');
    } catch (err) {
        store.notify(err.message, 'error');
    }
}

function exportReviewResume(format) {
    if (isUsingTailoredInReview.value) {
        exportTailoredResume(format);
    } else {
        exportSelectedResume(format);
    }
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

function exportSelectedResume(format) {
    if (!activeResume.value) return;
    const payload = {
        profile: activeProfileObj.value || {},
        resume: activeResume.value,
        templateId: selectedResumeTemplate.value,
        targetPages: targetPages.value,
    };
    if (format === 'pdf') exportResumeAsPdf(payload, printFrame.value);
    else if (format === 'doc') exportResumeAsWord(payload);
    else exportResumeAsMarkdown(payload);
}

function exportCoverLetter(format) {
    const body = letterText.value.trim() || buildBoilerplateText(letterTemplateStyle.value);
    const payload = {
        profile: activeProfileObj.value || {},
        vacancyTitle: activeVacancy.value?.full_position_name || '',
        companyName: companyLabel.value || '',
        bodyText: body,
        templateId: letterTemplateStyle.value,
    };
    if (format === 'pdf') exportCoverLetterAsPdf(payload, printFrame.value);
    else if (format === 'doc') exportCoverLetterAsWord(payload);
    else exportCoverLetterAsMarkdown(payload);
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
            if (
                !isLetterDirty.value ||
                isBoilerplateSeeded.value ||
                !letterText.value.trim() ||
                confirm('Replace current cover letter text with uploaded file contents?')
            ) {
                letterText.value = extracted.text;
                isBoilerplateSeeded.value = false;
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
        coverChoice.value = 'manual';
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
        coverLetterPendingFile.value = null;
        isBoilerplateSeeded.value = false;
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
        if (isUsingTailoredInReview.value && tailoredSavedVariantId.value !== selectedResumeId.value) {
            await saveTailoredResumeAsVariant({ silent: true });
        }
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
                skipResumeFile: reviewResumePayload.value === 'text',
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
        if (isUsingTailoredInReview.value && tailoredSavedVariantId.value !== selectedResumeId.value) {
            await saveTailoredResumeAsVariant({ silent: true });
        }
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
