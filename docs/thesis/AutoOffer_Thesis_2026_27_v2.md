<!-- TITLE PAGE -->
<div class="title-page" align="center">

**EUROPEAN HUMANITIES UNIVERSITY**  
Academic Department of Informatics  
Study program: Informatics

<br><br>

**ARTSIOM CHYSLOU**  
4th year student

<br><br>

**INFORMATION SYSTEM FOR AUTOMATED JOB SELECTION AND APPLICATION SUBMISSION USING ARTIFICIAL INTELLIGENCE TECHNOLOGIES**

<br>

**BACHELOR PROJECT**

<br><br>

<div align="right">

Supervisor: Prof. Dr. Y. Mischeryakov  
Project type: individual project

</div>

<br><br><br>

Vilnius, 2027

</div>

---page-break---

<!-- DECLARATION -->
<div class="declaration-page">

**Declaration of authenticity of the bachelor/master thesis/project**

<br><br>

<div align="center">

<u>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Artsiom Chyslou&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u>  
(name of the author)

<br>

<u>Information System for Automated Job Selection and Application Submission Using Artificial Intelligence Technologies</u>  
(title of the final thesis/project in English)

</div>

<br>

I confirm that this bachelor/master thesis/project is the result of my own original work. The thesis/project does not contain any violations listed in the "Regulation on the Independence of Written and Creative Work at the European Humanities University". I certify that I have read this Regulation, including the consequences that may result from the discovery of violations of academic ethics by me. Also, neither the entire thesis/project nor any part of it has been submitted to any other higher education institution as a thesis, academic paper, or final project.

<br><br>

______________________  
(author's signature)

</div>

---page-break---

**Abstract**

Artsiom Chyslou  
Information System for Automated Job Selection and Application Submission Using Artificial Intelligence Technologies

*Keywords: job application automation, browser extension, semantic matching, privacy by design, progressive web application*

The object of the project is the process of searching for jobs, checking fit, writing cover letters, and submitting applications on hiring websites. The subject is browser-side extraction, local form autofill, dynamic selector updates, semantic matching, and client-encrypted storage. The goal is to specify, design, and build AutoOffer—an assistive system that automates vacancy collection, resume matching, letter drafting, and form entry while keeping candidate data on the user's device. Main objectives: (1) measure the manual workflow, check legal and platform rules, and benchmark competing tools; (2) design a split extension, PWA, registry API, and AI architecture; (3) write traceable requirements; (4) build the client, server, polyglot database, container, and AI modules; and (5) verify quality, security, and speed. I gathered requirements from 2026 hiring surveys, EU legal texts, and timed manual trials, then built the system with a Chromium MV3 extension, Vue 3, Dexie.js, Spring Boot 4 (Java 26), PostgreSQL 16 (`pgvector`), ClickHouse 24.8, Redis 7.4, and Docker Compose. Candidate profiles and credentials stay encrypted in IndexedDB (0% sent to the server), backend tests hit 88.73% line coverage, the Alpine `jlink` container shrinks by 56.7% to 289 MB, and Playwright checks hold across 240–3840 px screens.

---page-break---

**Резюме**

Артём Числов  
Информационная система автоматизированного подбора вакансий и подачи откликов с использованием технологий искусственного интеллекта

*Ключевые слова: автоматизация поиска работы, браузерное расширение, семантическое сопоставление, приватность по проектированию, прогрессивное веб-приложение*

Объектом проекта является процесс поиска работы, оценки соответствия требованиям, подготовки сопроводительного письма и подачи отклика на сайтах трудоустройства. Предметом является клиентское извлечение данных, локальное заполнение форм, динамическое обновление селекторов, семантическое сопоставление и хранение личных данных с шифрованием на устройстве пользователя. Цель проекта — спроектировать и разработать систему AutoOffer, которая автоматизирует сбор вакансий, оценку резюме, подготовку писем и заполнение форм, не передавая персональные данные на сервер. Основные задачи: (1) измерить ручной процесс, проанализировать правовые ограничения и аналоги; (2) спроектировать распределённую архитектуру расширения, PWA, серверного реестра и ИИ; (3) сформулировать требования; (4) реализовать клиент, сервер, три базы данных, контейнеры и ИИ-оркестратор; (5) проверить качество, безопасность и производительность автотестами и замерами. Требования собраны на основе отчётов рынка труда 2026 года, анализа норм ЕС и собственных замеров; система построена на Chromium Manifest V3, Vue 3, Dexie.js, Spring Boot 4 (Java 26), PostgreSQL 16 (`pgvector`), ClickHouse 24.8, Redis 7.4 и Docker Compose. Профили и учётные записи остаются зашифрованными в IndexedDB, покрытие серверного кода тестами составляет 88.73%, образ Alpine `jlink` уменьшен на 56.7% до 289 МБ, а адаптивность подтверждена Playwright на экранах от 240 до 3840 пикселей.

---page-break---

# CONTENTS

---page-break---

# ABBREVIATIONS

| Abbreviation | Expansion |
| :--- | :--- |
| ADR | Architecture Decision Record |
| AI | Artificial Intelligence |
| API | Application Programming Interface |
| ATS | Applicant Tracking System |
| BA | Business Analysis |
| BABOK | Business Analysis Body of Knowledge |
| CI/CD | Continuous Integration and Continuous Delivery |
| CORS | Cross-Origin Resource Sharing |
| CSP | Content Security Policy |
| CSS | Cascading Style Sheets |
| DDL | Data Definition Language |
| DFD | Data Flow Diagram |
| DOM | Document Object Model |
| E2E | End-to-End |
| ER | Entity–Relationship |
| ETL | Extract, Transform, Load |
| GDPR | General Data Protection Regulation |
| GWT | Given / When / Then |
| HMAC | Hash-based Message Authentication Code |
| HTTPS | Hypertext Transfer Protocol Secure |
| JWT | JSON Web Token |
| KB | Knowledge Base |
| KPI | Key Performance Indicator |
| LLM | Large Language Model |
| MoSCoW | Must, Should, Could, Won't |
| MV3 | Manifest Version 3 |
| NFR | Non-Functional Requirement |
| OLAP | Online Analytical Processing |
| OLTP | Online Transaction Processing |
| ORM | Object–Relational Mapping |
| PII | Personally Identifiable Information |
| PWA | Progressive Web App |
| RAG | Retrieval-Augmented Generation |
| RBAC | Role-Based Access Control |
| REST | Representational State Transfer |
| SBERT | Sentence-BERT |
| SLA | Service-Level Agreement |
| SPA | Single Page Application |
| SSE | Server-Sent Events |
| ToS | Terms of Service |
| URL | Uniform Resource Locator |
| US | User Story |
| UUID | Universally Unique Identifier |
| WCAG | Web Content Accessibility Guidelines |
| XPath | XML Path Language |

---page-break---

# INTRODUCTION

Applying for software engineering jobs takes too much repetitive typing. A candidate checks three or four job boards, filters out irrelevant listings, guesses whether their resume matches a wall of requirements, tweaks a cover letter, and re-types the same phone number, GitHub URL, and job history into multi-page forms. According to 2026 U.S. job-seeker surveys, an average search burns 46.2 hours across 62.6 applications—about 44 minutes per submission.[^1][^2] More than half (58%) of applicants say re-entering resume fields they already uploaded as a PDF is one of the worst parts of applying.[^3]

Commercial auto-apply tools speed this up, yet they ask for too much trust. Cloud platforms want the candidate's full resume, contact details, and often job-board login credentials stored on vendor servers, creating clear exposure under the General Data Protection Regulation (GDPR).[^4] Open-source browser scripts go the other way: they run locally, then break the moment a job board changes a CSS class name in its Document Object Model (DOM). Candidates should not have to choose between leaking personal data and maintaining brittle DOM scrapers.

The **object** of this project is the process of searching for jobs, checking qualification fit, writing cover letters, and submitting applications on hiring websites. The **subject** is browser-side DOM extraction and local form autofill, paired with central declarative selector updates, semantic resume matching, and client-encrypted storage.

The **goal** is to specify, design, and build AutoOffer—an assistive system that automates vacancy collection, match scoring, cover-letter drafting, and form filling while keeping all personal data on the user's device. Five **objectives** break this down:
1. Measure the manual job-application workflow, check GDPR/database laws and job-board terms of service, and benchmark existing automation tools.
2. Design a split architecture across a Chromium browser extension, a Progressive Web App (PWA) dashboard, a lightweight backend registry, and privacy-scoped AI orchestration.
3. Specify functional, non-functional, and legal requirements using epics, MoSCoW-prioritized user stories, Given/When/Then acceptance criteria, and risk controls.
4. Build the full stack: extension and Vue 3 SPA, Spring Boot REST API, PostgreSQL + ClickHouse + Redis + IndexedDB persistence, Docker Compose deployment with monitoring, and RAG-backed AI tasks.
5. Verify the implementation through unit, integration, security, concurrency, container, and cross-viewport Playwright checks.

**Methods.** I collected market numbers from 2026 job-search surveys and hiring benchmarks[^1][^2][^3][^5][^6][^7][^8], timed 15 manual applications myself to set a clean baseline, reviewed EU privacy and database legislation, and benchmarked three competing tools. Technical choices were documented as Architecture Decision Records (ADRs) and verified with Checkstyle, JaCoCo, Testcontainers (`pgvector/pg16`), and Playwright across 9 screen sizes.

**Scientific and practical significance.** Practically, AutoOffer shows that semantic CV diffs, multi-step form probing, and skill demand analytics do not require centralizing candidate CVs or logins. Methodologically, the system pairs three database models (OLTP in PostgreSQL, OLAP in ClickHouse, and AES-GCM-encrypted NoSQL in IndexedDB) with declarative Manifest V3 selector governance and a dual-path AI pipeline (server RAG on scrubbed text vs. client-only BYOK/Ollama execution). That split gives browser-assisted tools a concrete pattern for keeping personal state local without giving up central updates.

---page-break---

# 1. ANALYTICAL PART

## 1.1. Current state analysis: AS-IS and TO-BE models

### 1.1.1. AS-IS process description

Without automation, every step in the job hunt is manual (Appendix 3, Image A.3.1). The candidate opens multiple browser tabs for sites like Indeed, ZipRecruiter, and We Work Remotely, types filters, clicks through pagination, skims descriptions, and estimates skill overlap by eye. Next comes editing a resume and cover letter in a separate editor, uploading the file, and re-typing contact details, links, and work history into web forms—followed by logging the submission manually in a spreadsheet.

Survey figures from 2026 put the average at 62.6 applications per job hunt and roughly 44 minutes per application (46.2 hours total).[^1][^2] About 62% of candidates spend 10 to 60 minutes tailoring a resume for a single role.[^6] That grind wears people down: applicants abandon half-filled forms[^5] or stop updating their tracking sheets, leading to missed follow-ups and duplicate submissions.

### 1.1.2. Time and data loss analysis

Table 1.1 maps out where time and data get lost across the five manual stages.

<div align="right">Table 1.1</div>
<div align="center"><strong>Time and data losses in the AS-IS process</strong></div>

| Stage | Activity | Empirical Loss |
| :--- | :--- | :--- |
| 1 | Manual platform surfing | 62.6 applications and 6.6 months per search on average;[^1][^2] 85% spend most search time on online applications[^7] |
| 2 | Relevance assessment and resume tailoring | 62% spend 10–60 min tailoring a resume per application;[^6] 48% call tailoring the hardest task[^3] |
| 3 | Motivational text drafting | 83% of hiring managers read most cover letters,[^6] adding a recurring writing step per submission |
| 4 | Multi-field form input | 58% cite re-entering resume data as a top frustration; 61% encounter upload/form errors; 43% abandon within 15 min[^3] |
| 5 | Manual spreadsheet logging | Records are forgotten or inconsistent, risking duplicate applications and missed follow-ups |

*Source:* Compiled by the author from the cited 2026 survey and platform reports.

That 44-minute survey average bundles everything together, including rewriting a resume from scratch, so it does not work as a clean before/after test for form handling. To establish an apples-to-apples baseline for KPI 1 (Section 2.1), I timed 15 manual applications from opening a posting to hitting submit using an already-prepared resume and an external AI cover-letter draft. The median took 5 min 19 s (mean 5 min 37 s, range 3 min 52 s to 7 min 35 s).

Redundant form fields are not a minor annoyance either—Indeed reports that re-entering resume data drives form abandonment for 52% of Gen Z and 51% of millennial applicants.[^5] On top of that, Greenhouse's benchmark across 640 million applications shows submissions per opening more than doubling from 116 in 2022 to 244 in 2025,[^8] and Huntr's dataset of 139,927 applications links tailored resumes to a 4.23% interview rate vs. 2.07% for generic ones.[^7] Blind mass applying hurts interview odds; cutting form friction and improving tailoring fidelity is where automation pays off.

### 1.1.3. TO-BE process description

AutoOffer automates the mechanical clicks and text matching but leaves final review and submission to the user (Appendix 3, Image A.3.2). The extension runs background collection only on whitelisted sites that gave written permission; on any other site, nothing is collected unless the user clicks "Save Current Vacancy" on an open tab. The backend strips recruiter names, emails, and phone numbers from public descriptions, deduplicates postings with SHA-256 hashes, and counts skill demand. An AI assistant scores job fit and drafts CV edits or cover letters using user-selected strategies, the extension fills form fields from the encrypted local profile, and the PWA records the status once the user confirms submission. Table 1.2 compares the two workflows.

<div align="right">Table 1.2</div>
<div align="center"><strong>Comparison of AS-IS and TO-BE application workflows</strong></div>

| Stage | AS-IS | TO-BE |
| :--- | :--- | :--- |
| Search | Manual tab visits and pagination | Background collection on permitted whitelist; manual click save elsewhere |
| Assessment | Manual reading of every posting | AI semantic match score with matched and missing skill lists |
| Cover letter | Written from scratch in separate files | Strategy- and template-driven draft edited in-place |
| Form input | Manual retyping across every form | Declarative and heuristic form mapping from local profile; user confirms |
| Tracking | Error-prone manual spreadsheets | Automatic local lifecycle log in IndexedDB |
| Data location | Scattered local files and vendor clouds | Client-side IndexedDB with Web Crypto AES-GCM-256 key |

*Source:* Compiled by the author.

## 1.2. Review of theoretical and practical sources

AutoOffer's design rests on three practical constraints: EU privacy and database law, Chrome's Manifest V3 security rules, and Transformer-based semantic matching. Table 1.3 lists the specific laws, papers, and standards that shaped the codebase.

<div align="right">Table 1.3</div>
<div align="center"><strong>Theoretical, legal, and technical sources</strong></div>

| Source | Type | Contribution to AutoOffer |
| :--- | :--- | :--- |
| Regulation (EU) 2016/679 (GDPR)[^4] | Legal act | Data minimization, purpose limitation, Art. 25 privacy by design, Art. 17 takedowns |
| Directive 96/9/EC;[^9] CJEU *Ryanair v PR Aviation*[^10] | Legal act; case law | Database *sui generis* right and contractual ToS limits; justifies `url_only` vs. `full` storage |
| Vaswani et al.; Devlin et al.; Reimers & Gurevych[^11][^12][^13] | Scientific papers | Transformer attention, BERT, and Sentence-BERT cosine embeddings for semantic matching |
| Carlini et al.; Chrome Web Store Policies & MV3[^14][^15][^16][^17] | Paper; platform policy | Privilege separation; ban on remotely executed code; declarative selector data |
| MDN WebExtensions; W3C IndexedDB 3.0; WCAG 2.1[^18][^19][^20] | Technical standards | Content-script isolation, transactional browser storage, AA accessibility compliance |
| Fielding; Bass et al.; Russell & Norvig[^21][^22][^23] | Dissertation; textbooks | Stateless cacheable REST APIs, quality tactics, human-in-the-loop assistive agent |
| Cavoukian; ISO/IEC/IEEE 29148; ISO/IEC 25010; BABOK[^24][^25][^26][^27] | Methodology | Privacy by design, testable requirements, quality attributes, analysis structure |

*Source:* Compiled by the author.

Three hard engineering rules follow directly from these sources:
1. **Privacy by architecture, not promises.** If a candidate's resume, contact fields, and tokens never leave IndexedDB on the local machine, a breach on the AutoOffer server cannot leak them.[^4][^24]
2. **Data-only layout fixes.** Chrome Manifest V3 bans downloading or running remote JavaScript, and Chrome Web Store reviews take hours to days.[^15][^16][^17] Shipping DOM selectors as plain CSS/XPath JSON strings (validated against XSS and injection) fixes broken scrapers in minutes without pushing new code.
3. **Embeddings over brittle keywords.** A vacancy asking for "Spring Boot microservices" and a CV listing "Java REST APIs" will not match on exact strings, whereas Sentence-BERT cosine similarity and RAG rules catch that overlap.[^13]

## 1.3. Competing tools and analog analysis

I benchmarked three existing tools against AutoOffer's target capabilities: **Sonara AI** (cloud auto-apply), **LazyApply** (commercial browser extension), and **Job-Hunter** (open-source local bot).[^28][^29] Comparison was based on published product documentation, public GitHub source code, and third-party reviews across five criteria: local data privacy, layout resilience, semantic matching, tailored cover letters, and multi-site extensibility. Table 1.4 summarizes the side-by-side comparison, and Table A.5.1 in Appendix 5 holds the full 5-point scoring matrix.

<div align="right">Table 1.4</div>
<div align="center"><strong>Summary of competitive analog capabilities</strong></div>

| Criterion | Sonara AI | LazyApply | Job-Hunter | AutoOffer (Target) |
| :--- | :--- | :--- | :--- | :--- |
| Local data privacy | No (cloud profile) | No (vendor server) | Yes (local execution) | Yes (local IndexedDB + AES-GCM) |
| Layout resilience | Moderate | Low (breaks on DOM edits) | Low (hardcoded scripts) | High (central registry + heuristics) |
| Semantic matching | Yes (cloud) | No (title filter) | No (keyword/none) | Yes (backend RAG / client LLM / cosine) |
| Tailored letter | Unconfirmed[^28] | Yes (AI letters) | No (static templates) | Yes (templated + editable drafts) |
| Extensibility | Low (partner boards) | Moderate (fixed list) | Low (hardcoded sites) | Moderate (permission whitelist + manual save) |

*Source:* Author's benchmarking from product docs, GitHub source, and published reviews; scored matrix in Appendix 5, Table A.5.1.

None of the three competitors combines local encrypted storage, centrally curated declarative selectors with heuristic fallback, and semantic AI tailoring. Cloud tools like Sonara AI handle matching well but centralize user profiles; open-source scripts like Job-Hunter keep data local but break on DOM edits. Commercial tools do support more pre-configured boards out of the box—AutoOffer deliberately trades broad unsolicited scraping for strict permission whitelisting and manual one-tab capture.

## 1.4. Chapter summary and requirements traceability

Four practical bottlenecks came out of the analysis: repetitive manual entry (P1), fragile hardcoded scrapers (P2), slow fit checks and letter writing (P3), and server-side privacy exposure in competing tools (P4). Table 1.5 links each problem to its solution module, requirement epic, and measurable KPI.

<div align="right">Table 1.5</div>
<div align="center"><strong>Traceability from analytical problems to epics and KPIs</strong></div>

| Problem | Target Capability | Epic | Target KPI |
| :--- | :--- | :--- | :--- |
| P1. High manual effort | Permission-based background collection + manual Save button + form autofill | E1, E3, E5 | KPI 1: median time ≤ 64 s (-80% vs. baseline) |
| P2. Fragile hardcoded parsers | Declarative CSS/XPath selector registry with local heuristics | E2 | KPI 3: propagation ≤ 10 min |
| P3. Slow fit & letter prep | Semantic match scoring, CV diff tailoring, and editable letters | E4 | KPI 4: correlation ≥ 0.70 |
| P4. Cloud privacy exposure | Local-first IndexedDB storage + pseudonymous device identity | E7 | KPI 2: 100% local personal attributes |

*Source:* Compiled by the author.

---page-break---

# 2. SYSTEM REQUIREMENTS

## 2.1. Vision, business goals, and KPIs

**Vision.** AutoOffer cuts out the repetitive hunting, matching, and form-typing work of applying for jobs without asking users to upload their careers to a central server. A Chromium extension handles browser interaction, a Vue 3 PWA serves as the workspace, a lightweight backend distributes selectors and runs skill analytics, and AI workflows run either on scrubbed server text or directly from the client.

Five goals drive the spec: **G1** cut application time; **G2** keep candidate PII and logins strictly on the client device; **G3** survive job-board layout changes via central selector updates; **G4** improve application quality with semantic match scores and tailored cover letters; and **G5** expose market skill demand trends. Table 2.1 pins those goals to four measurable KPIs.

<div align="right">Table 2.1</div>
<div align="center"><strong>Key performance indicators and measurement baselines</strong></div>

| KPI | Indicator | Baseline | Target | Verification Method |
| :--- | :--- | :--- | :--- | :--- |
| KPI 1 | Median time from opening a vacancy to submitting (ready resume, AI letter) | 5 min 19 s (15 timed manual trials: Indeed 10, ZipRecruiter 3, WWR 2) | ≥ 80% reduction (≤ 64 s in semi-automated mode) | Timed trials of ≥ 15 applications on the same boards |
| KPI 2 | Share of personal attributes kept on the client device | 0% (cloud auto-apply tools) | 100% local; zero PII on backend beyond random UUID | Network traffic capture & PostgreSQL DB audit |
| KPI 3 | Selector propagation latency after a markup update | Hours to days (store review)[^16] | ≤ 10 min via registry sync | Controlled selector publish & client sync timing |
| KPI 4 | Correlation between automated match score and expert rating | r = 0 (manual process; keyword baseline computed) | Pearson/Spearman r ≥ 0.70 | Blinded comparison across labeled resume–vacancy pairs |

*Source:* Compiled by the author.

## 2.2. Stakeholders and user personas

Eight stakeholder groups interact with or constrain AutoOffer: active job seekers, passive market monitors, target job boards, AI API providers, browser vendors, the registry administrator, the developer, and community contributors (full register in Appendix 5, Table A.5.2). Two user personas grounded feature priority decisions:
- **Anna (23, Junior Frontend Developer):** Applies across multiple boards, gets tired of re-typing education and portfolio links, and wants clear match scores, editable cover letters, and skill hotwords to spot gaps in her stack.
- **Mikhail (35, Senior Backend Specialist):** Maintains separate CV variants (architecture, cloud, leadership), refuses to hand personal files or logins to external servers, and insists on reviewing every form before clicking submit.

## 2.3. Scope, assumptions, and constraints

In scope: the Chromium MV3 extension, the central selector/whitelist/vacancy registry API, PII sanitization and SHA-256 deduplication, the offline-capable responsive PWA, semantic AI workflows, Docker Compose deployment, and heuristic extraction prototyping on an uncatalogued board (`work.ua`).

Out of scope: server-side storage of candidate profiles, resumes, or credentials; automatic captcha cracking; native iOS/Android apps; user accounts or billing; server-side cross-device sync (replaced by local JSON export/import); and background scraping of any board without written whitelist permission. Work was constrained by a single developer across the 2026/27 academic cycle and Chromium MV3's ban on remote code execution.

## 2.4. Solution concept and architectural alternatives

AutoOffer uses **decentralized execution with centralized configuration** (Image 2.1). The extension runs inside the user's normal authenticated browser tabs, queries the backend whitelist before any automated scan, applies cached selectors or DOM heuristics, fills forms from IndexedDB,[^19] and posts only sanitized public job text (or `url_only` references). The PWA handles profiles, CV variants, match diffs, and status logs locally, while the server runs selector moderation, ETL pipelines, and optional scrubbed RAG prompts.

```mermaid
flowchart LR
    User(["Job Seeker"]) --> EXT["Chromium MV3 Extension\n(DOM Extract + Form Autofill)"]
    User --> PWA["Vue 3 PWA Dashboard\n(Local IndexedDB + Review UI)"]
    EXT <-->|"External RPC"| PWA
    EXT -->|"GET whitelist/selectors\nPOST public vacancies"| API["Spring Boot Registry & ETL API\n(PostgreSQL + ClickHouse + Redis)"]
    PWA -->|"GET analytics / POST /api/ai/*"| API
    API -->|"Sanitized Prompts"| LLM["External / Local LLM API"]
    PWA -.->|"Optional Server-Bypass (BYOK)"| LLM
```

<div align="center">Image 2.1. Context diagram of the AutoOffer architecture</div>

I weighed three architecture options against privacy, modifiability, and availability[^22] (Table 2.2): a central cloud scraper (A1), a standalone desktop app (A2), and the chosen Extension + PWA + Registry API (A3). Cloud scraping breaks G2 by storing user credentials on a server and gets blocked by anti-bot IP filters. A desktop app avoids store reviews yet feels clumsy on phones and stays disconnected from live browser sessions. A3 keeps logins inside the user's browser and delivers layout updates as JSON data.

<div align="right">Table 2.2</div>
<div align="center"><strong>Evaluation of architectural alternatives</strong></div>

| Alternative | Strengths | Weaknesses | Decision |
| :--- | :--- | :--- | :--- |
| A1. Centralized cloud scraper | 24/7 scheduled runs; no extension install | Server-side credential liability; anti-bot IP bans | Rejected |
| A2. Standalone desktop app | Full OS control; no store review | Detached from browser sessions; poor mobile UX | Rejected |
| A3. Extension + PWA + registry API | Zero server PII; native auth; mobile PWA; data-only selector updates | Requires Chromium extension install | Accepted |

*Source:* Compiled by the author.

## 2.5. Functional requirements

Functional scope covers 9 epics and 33 user stories prioritized with MoSCoW: 22 *Must*, 7 *Should*, and 4 *Could* (Table 2.3). All 33 stories appear in Appendix 2 (Table A.2.1); Table 2.4 lists acceptance criteria for the *Must* stories that enforce legal rules, security checks, and core automation.

<div align="right">Table 2.3</div>
<div align="center"><strong>Epics and MoSCoW distribution of user stories</strong></div>

| ID | Epic | Total | Must | Should | Could | Business Goals |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| E1 | Vacancy Collection | 5 | 5 | 0 | 0 | G1, G3 |
| E2 | Dynamic Selector Registry | 4 | 3 | 0 | 1 | G3 |
| E3 | Application Submission and Form Filling | 7 | 3 | 2 | 2 | G1, G2, G3, G4 |
| E4 | AI Matching and Cover Letters | 3 | 3 | 0 | 0 | G4 |
| E5 | User Dashboard and Tracking | 4 | 3 | 1 | 0 | G1, G2 |
| E6 | Skills Analytics | 2 | 0 | 2 | 0 | G5 |
| E7 | Privacy and Pseudonymous Onboarding | 4 | 2 | 2 | 0 | G2 |
| E8 | Mobile and Tablet Access | 2 | 1 | 0 | 1 | G1 |
| E9 | Deployment and API Documentation | 2 | 2 | 0 | 0 | G1 |
| **Total** | | **33** | **22** | **7** | **4** | |

*Source:* Appendix 2, Table A.2.1.

<div align="right">Table 2.4</div>
<div align="center"><strong>Key Must user stories and Given/When/Then acceptance criteria</strong></div>

| Story | Acceptance Criteria (Given / When / Then) |
| :--- | :--- |
| **US 1.1** Permission-based background scraping | **Given** target roles and websites are configured; **When** automation starts; **Then** the extension queries the backend whitelist first, skips unpermitted sites with a user notice, and scrapes permitted sites in background tabs up to the page limit. |
| **US 1.3** Sanitization and deduplication | **Given** clients submit a posting; **When** processed; **Then** emails, phones, and personal names are stripped (`url_only` stored for unpermitted boards) and SHA-256 deduplication prevents duplicate records. |
| **US 1.5** Manual Save Vacancy button | **Given** a posting is open in the user's tab; **When** the user clicks Save Vacancy; **Then** full text saves locally without background scraping, and the server receives only the URL (or full text only if permitted and Private Mode is off). |
| **US 2.4** Admin selector review | **Given** a selector proposal is in the queue; **When** an administrator reviews it; **Then** schema checks reject scripts/URLs, a diff against the active rule is displayed, and publication requires explicit approval. |
| **US 3.4** Semi-automated form review | **Given** a form is populated from the local profile; **When** semi-automated mode is active; **Then** execution pauses, filled inputs are highlighted, and submission occurs only after an explicit user confirmation. |
| **US 4.1 & 4.3** AI match & editable letter | **Given** a vacancy and resume variant; **When** evaluated or drafted; **Then** a 0–100 score with matched/missing skills and an editable cover letter are shown, prompting before overwriting manual edits. |
| **US 7.1 & 7.2** Pseudonymous onboarding & local storage | **Given** a new install; **When** contacting the backend or saving a profile; **Then** a random UUID identifies the device and zero profile fields, resumes, or credentials are transmitted to or stored on the AutoOffer backend. |

*Source:* Compiled by the author.

During early BA prototyping, I ran an initial proof-of-principle test of the heuristic extractor on one uncatalogued regional board (`work.ua`), capturing 93 complete vacancies into the prototype PWA. Because the final spec restricts background scraping exclusively to whitelisted boards with written permission, uncatalogued boards in production work only via the manual Save Vacancy button (US 1.5).

## 2.6. Use case scenarios

Two core flows describe day-to-day operation (sequence diagram in Appendix 3, Image A.3.3):
- **Use Case 1 (Background Vacancy Extraction):** The user starts a batch from the popup or Jobs page. The extension checks `permission_status = 'granted'` against the registry, opens background tabs for permitted boards, applies cached selectors (or local heuristics if missing), paginates with 1.5–3.5 s randomized delays, saves postings locally, and syncs scrubbed public data if Private Use Only is off. Unpermitted boards are skipped with a prompt to save tabs manually.
- **Use Case 2 (Semi-Automated Submission with AI Assistance):** In the PWA's Review & Apply screen, the user picks a resume variant, runs match scoring and CV/cover-letter tailoring, edits the output, triggers extension autofill, solves any captcha or highlighted unmapped field if prompted, and clicks Confirm to submit and log `Applied` locally.

## 2.7. Non-functional, regulatory, and risk summary

Six ISO/IEC 25010:2023[^26] non-functional requirements set hard bounds: DOM card extraction under 800 ms (NFR 1), selector registry latency `p95 < 200 ms` (NFR 2), 100% client-side PII isolation (NFR 3), 99.5% registry uptime (NFR 4), responsive layout across 360–3840 px (NFR 5), and ≥ 80% heuristic extraction accuracy across unmapped whitelisted listing pages (NFR 6). Full definitions are in Appendix 5, Table A.5.3.

**Regulatory and legal compliance.** Keeping profiles, resumes, and encrypted API keys in IndexedDB satisfies GDPR Art. 25 and Art. 5 by construction[^4]: the backend sees only random device UUIDs, server logs, and scrubbed job descriptions. Stripping recruiter emails, phones, and names on ingestion rests on GDPR Art. 6(1)(f) legitimate interest, backed by an anonymous Art. 17 takedown queue. Checking the November 2026 terms of service for Indeed, ZipRecruiter, and We Work Remotely confirmed bans on unauthorized automated scraping;[^30][^31][^32] paired with EU Database Directive 96/9/EC Art. 7 and *Ryanair v PR Aviation*,[^9][^10] that forced three guardrails: mandatory permission whitelisting, `url_only` central persistence for unpermitted platforms, and a Private Use Only switch blocking all server uploads. Accessibility targets WCAG 2.1 Level AA (`>= 4.5:1` contrast, keyboard navigation, semantic roles).[^20]

**Risk summary.** Seven risks (R1–R7; Appendix 5, Table A.5.4) were tracked; the two High/High items are selector breakage (R1, mitigated via central hotfixes, rollback, and heuristic/AI repair) and board ToS bans (R7, mitigated via the whitelist gate, manual-only capture, `url_only` DB rules, and Private Mode). Together, Chapter 2 locks down 9 epics, 33 stories, 6 NFRs, 4 KPIs, and the legal bounds for Chapter 3.

---page-break---

# 3. TECHNICAL IMPLEMENTATION

## 3.1. Overall system architecture and technology stack

AutoOffer splits across four runtime tiers (Image 3.1): (1) a Chromium Manifest V3 extension (`src/client/extension`) that reads DOM cards, probes multi-step forms, and injects autofill events; (2) an offline-capable Vue 3 PWA (`src/client/pwa`) managing candidate state, PDF/DOCX parsing, CV diffing, and skill charts; (3) a Spring Boot 4.1.2 (Java 26) backend (`src/server/AutoOffer`) enforcing whitelist and privacy invariants; and (4) Docker Compose persistence and monitoring services. Table 3.1 lists the stack.

<div align="right">Table 3.1</div>
<div align="center"><strong>Implemented AutoOffer technology stack</strong></div>

| Layer | Technologies | Key Responsibility |
| :--- | :--- | :--- |
| Browser Extension | JavaScript (Vite), Chrome MV3 APIs, Dexie.js v10, Web Crypto | Selector-driven scraping, dry-run form probing, multi-frame autofill, AES-GCM secret storage |
| PWA Dashboard | Vue 3, Pinia, Vue Router, Vite, `pdfjs-dist`, `mammoth`, Vitest, Playwright | Offline-first SPA, local PDF/DOCX parsing & template rebuilding, CV diff viewer, admin console |
| Backend & ETL | Java 26 (Virtual Threads), Spring Boot 4.1.2, Spring Security, JPA, Liquibase | Layered REST API, HMAC device auth, BCrypt+JWT admin auth, scheduled OLAP ETL, AI orchestrator |
| Distributed Cache | Redis 7.4 (`spring-boot-starter-data-redis`) | TTL caching (whitelist, dictionaries, selectors, hotwords, AI responses/embeddings) & rate limiting |
| OLTP & RAG Store | PostgreSQL 16 (`pgvector/pgvector:pg16`) | 3NF registry, sanitized vacancies, RBAC roles, Markdown KB chunks with HNSW vector & GIN `tsvector` |
| OLAP Warehouse | ClickHouse 24.8 | 3-layer columnar analytics (`raw_vacancies` -> `stg_vacancies` -> `dm_skill_demand`) |
| Observability & CI/CD | Prometheus, Alertmanager, Loki, Promtail, Grafana, GitHub Actions, Trivy | Metrics scraping, alert rules, JSON stdout logs with `X-Request-Id`, Checkstyle/JaCoCo/Trivy gates |

*Source:* Compiled from repository configuration (`build.gradle`, `package.json`, `docker-compose.yml`).

```mermaid
flowchart TB
    subgraph Client["Client Device (Browser Sandbox)"]
        EXT["Chrome MV3 Extension\nbackground.js + content.js + popup"]
        PWA["Vue 3 PWA Dashboard\nPinia + Router + pdfjs/mammoth"]
        IDB[("IndexedDB (Dexie v10)\nAES-GCM-256 + 31 stores")]
        EXT <-->|External Messaging| PWA
        EXT --> IDB
        PWA --> IDB
    end

    subgraph Backend["Server Stack (Docker Compose)"]
        API["Spring Boot 4.1.2 (Java 26 Virtual Threads)\nSecurity Filters -> Controllers -> Services"]
        REDIS[("Redis 7.4\n48MB LRU Cache & Rate Limit")]
        PG[("PostgreSQL 16 + pgvector\nOLTP Registry & RAG KB")]
        CH[("ClickHouse 24.8\nOLAP Skill & Salary Marts")]
        OBS["Prometheus + Alertmanager + Loki + Promtail + Grafana"]
        API --> REDIS
        API --> PG
        API -->|Incremental ETL & OLAP Queries| CH
        API -->|/actuator/prometheus & JSON stdout| OBS
    end

    EXT -->|"HTTPS (X-Device-Id + Bearer)"| API
    PWA -->|"HTTPS (Device / Admin JWT)"| API
    API -->|"Routed Sanitized Prompts"| LLM["Primary / Fast / Fallback LLM API"]
    PWA -.->|"Optional Server-Bypass (BYOK / Vision)"| LLM
```

<div align="center">Image 3.1. System component and integration architecture</div>

## 3.2. Back-end engineering

**Context.** The API needs to enforce GDPR Art. 25 isolation, Directive 96/9/EC `url_only` vs. `full` storage policies, admin selector moderation, and ClickHouse ETL without blowing through a tight RAM limit.

**Decision.** I built a layered Spring Boot 4.1.2 (Java 26) service with thin controllers, seven service interfaces (`VacancyService`, `RegistryService`, `DictionaryService`, `SelectorService`, `RemovalRequestService`, `AdminModerationService`, `DeviceAuthService`), Hibernate JPA (`ddl-auto: validate`) for entities and views, and parameterized `NamedParameterJdbcTemplate` calls for PL/pgSQL functions. `DeviceTokenAuthFilter` checks `X-Device-Id` + HMAC-SHA-256 tokens; `AdminJwtFilter` validates HS256 JWTs for `/api/admin/**`. Read endpoints cache in Redis (`CacheConfig`) with explicit TTLs and `@CacheEvict` on writes. `GlobalExceptionHandler` maps validation, guardrail, rate-limit, and PostgreSQL SQLSTATE codes into uniform `ErrorResponseBody` JSON payloads without exposing database internals, and `CorrelationIdFilter` threads `X-Request-Id` into MDC logs and ClickHouse HTTP headers.

**Alternatives considered.** Splitting into four Spring Boot microservices over RabbitMQ would multiply idle JVM and broker overhead past the host's RAM budget. Node.js/Fastify offered faster startup yet lacked Liquibase/JPA schema validation and compile-time type safety.

**Consequences.** DB triggers, column grants, and `VacancyServiceImpl.sanitizePersonalNames` + SQL `sanitize_description` block bad data even if a client sends malformed JSON. A security hardening pass also sanitized ClickHouse `positionQuery` filters in `AiToolRegistry`, tightened XSS/CSS/XPath checks and nesting limits (`<= 10`) in `SelectorServiceImpl`, enforced `nosniff` / `DENY` / `no-referrer` / `default-src 'none'` headers, removed wildcard CORS defaults, and locked `/actuator/prometheus` to admins or internal Docker subnets. The trade-off is living with a single deployable monolith rather than scaling AI or ETL processes independently.

## 3.3. Front-end architecture

**Context.** The early PWA prototype mutated the DOM directly without routing, central error recovery, or automated tests. Once the app grew to ten screens (vacancies, apply, applications, jobs, platforms, AI history, profile, settings, and admin), imperative DOM scripts could not hold up.

**Decision.** I structured `src/client/pwa` as a Vue 3 SPA using Pinia (`useAppStore`), lazy-loaded hash routes (`src/router/index.js`), clean directory boundaries (`components/`, `pages/`, `services/`, `composables/`, `stores/`, `models/`, `utils/`, `styles/`), and JSDoc `@typedef` contracts (`src/models/types.js`). `httpClient.js` funnels all API calls and converts HTTP `4xx`/`5xx` and timeout failures into `ToastContainer.vue` notifications, backed by `ErrorBoundary.vue` (`onErrorCaptured` + `unhandledrejection`). A Vite `writeBundle` hook injects every compiled JS/CSS chunk name into `dist/sw.js` so offline reloads work immediately after the first visit.

**Alternatives considered.** Keeping vanilla JS Web Components did not scale for multi-view state or Vitest testing. Moving to React or Angular would have forced duplicating the browser extension's ES modules for IndexedDB validation and Web Crypto encryption instead of importing them directly.

**Consequences.** Route-level code splitting keeps first load light, and `pdfjs-dist` + `mammoth` parse binary resumes right inside the browser. Static type checking relies on JSDoc + `jsconfig.json` rather than full TypeScript (`vue-tsc`) compilation—a deliberate shortcut so the vanilla JS extension and Vue SPA share one codebase.

## 3.4. Adaptive user interface

**Context.** Users check vacancies on phones and foldables, edit cover letters on tablets, and run batch jobs on desktop or ultrawide monitors. Every screen has to stay readable, keyboard-friendly (WCAG 2.1 AA), and free of horizontal scrolling.

**Decision.** I built a CSS custom property system (`src/client/pwa/src/styles/main.css`) coupled to `useDeviceInfo.js`, which tags `data-device`, `data-orientation`, and `data-touch` reactively. Multi-column grids step down cleanly (`3 columns` -> `2` at `<= 980 px` -> `1` at `<= 680 px`, reaching `240 px` smartwatch and `280 px` foldable breakpoints, and centering cleanly up to `4K`). Below `768 px`, `.applications-table` switches from a wide table into stacked cards using `data-label` attributes. On screens `<= 680 px`, navigation moves to a bottom tab bar with inline SVG icons and hides via `visualViewport` (`ao-keyboard-open`) whenever a soft keyboard opens so inputs are not covered. Coarse-pointer media rules keep touch targets at `>= 44 px`, and `SettingsPage.vue` lets users toggle light/dark themes, `100%`/`110%`/`120%` text scaling, and layout density.

**Alternatives considered.** Separate mobile templates would double UI maintenance; pulling in Vuetify would bloat the offline Service Worker cache and fight custom CSS tokens.

**Consequences.** Playwright tests check zero horizontal overflow and `>= 44 px` touch targets across 9 viewports (`240 px` to `3840 px`), and Lighthouse hits 100 on both Accessibility and Performance. The downside is having to maintain `data-label` CSS rules whenever table columns change. Image 3.2 shows the live PWA at desktop, tablet, and mobile widths.

<!-- SCREENSHOTS:adaptive-ui -->

<div align="center">Image 3.2. Rendered adaptive UI across desktop (1280 px), tablet (768 px), and mobile (360 px) viewports</div>

## 3.5. Polyglot databases (OLTP, OLAP, and client NoSQL)

**Context.** AutoOffer has to enforce three storage guarantees at once: zero server-side candidate PII, strict relational integrity for selectors and whitelists, and fast skill demand aggregations that do not lock OLTP writes.

**Decision.** Persistence splits across three engines (Image 3.3):
1. **PostgreSQL 16 (`pgvector/pgvector:pg16`, OLTP & RAG):** Versioned with Liquibase (`01__schema.sql` to `V7`), storing 3NF dictionaries, deduplicated vacancies (`vacancies_single_location` CHECK allowing at most one of `region_id`, `country_id`, or `city_id`), versioned selectors, Art. 17 takedown tickets, and Markdown RAG chunks (`vector(1536)` + generated `tsvector`). `03__roles.sql` locks down column-level grants across `app_read`, `app_write`, and `app_admin`, and `01-init-roles.sh` keeps `DB_MIGRATOR_USER` separate from the non-superuser runtime role.
2. **ClickHouse 24.8 (OLAP):** Uses a three-tier pipeline: `raw_vacancies` (`MergeTree`), `stg_vacancies` (`ReplacingMergeTree(updated_at)` with EUR FX normalization and `is_quality_ok` filtering), and `dm_skill_demand` (`SummingMergeTree`) populated by `mv_stg_to_skill_demand` and queried through `v_top_skills_by_position` (`dense_rank()`). `VacancyEtlService` syncs incremental watermarks every 10 minutes.
3. **IndexedDB via Dexie.js v10 (Client NoSQL):** Stores profiles, resume/letter variants, binary files, match scores, application statuses, AutoApply queues, URL blacklists, form maps, and custom answers locally. `validation.js` checks field types and enums on every write, and `crypto.js` encrypts device tokens, platform logins, and AI keys with a non-extractable Web Crypto `AES-GCM-256` `CryptoKey`.

```mermaid
flowchart LR
    IDB[("Client IndexedDB\nDexie v10 + AES-GCM-256\nProfiles, Resumes, Apps, Form Maps")] -->|"POST /api/vacancies\n(Sanitized / URL-only)"| PG[("PostgreSQL 16 + pgvector\n3NF OLTP Registry\nRBAC + Triggers + HNSW")]
    PG -->|"Incremental Watermark\nupdated_at > last_synced_at"| ETL["VacancyEtlService"]
    ETL --> RAW[("ClickHouse raw_vacancies\nMergeTree")]
    ETL --> STG[("ClickHouse stg_vacancies\nReplacingMergeTree + FX EUR")]
    STG -->|"mv_stg_to_skill_demand"| DM[("ClickHouse dm_skill_demand\nSummingMergeTree")]
    DM --> VIEW["v_top_skills_by_position\nGET /api/analytics/*"]
```

<div align="center">Image 3.3. Polyglot database data flow across IndexedDB, PostgreSQL, and ClickHouse</div>

**Alternatives considered.** Putting resumes in PostgreSQL violated G2; running heavy `ARRAY JOIN` skill rankings directly in PostgreSQL risked OLTP lock contention; skipping ClickHouse meant giving up columnar compression and isolated OLAP materialized views.

**Consequences.** Legal `url_only` rules and PII scrubbing live inside PostgreSQL triggers (`upsert_vacancy` + `trg_vacancies_storage_policy`), and Testcontainers tests verify `42501` permission denials on restricted columns. The operational cost is running three databases and having to call `rebuildSkillDemandMart()` after OLTP updates so ClickHouse `SummingMergeTree` does not double-count edited postings.

## 3.6. API documentation

**Context.** The browser extension, PWA, and admin console need exact request, auth, and error schemas separating public endpoints, dual-header device auth (`X-Device-Id` + Bearer), and admin JWT routes.

**Decision.** I wrote a code-aligned OpenAPI 3.1.0 spec (`docs/api/openapi.yaml`) backed by modular docs under `docs/api/` (`/guides`, `/reference`, `/examples/autooffer.http`, `/schemas`, `CHANGELOG.md`). Springdoc exposes Swagger UI in `local` mode (disabled in `prod`), and `.github/workflows/ci-cd.yml` runs `@redocly/cli lint` against `redocly.yaml` plus a static `redoc.html` build on every push and PR. Image 3.4 traces the request and error contract.

```mermaid
sequenceDiagram
    autonumber
    participant Client as Extension / PWA / Admin
    participant Filter as CorrelationId + Security Filters
    participant API as Controller + Bean Validation
    participant Data as Service + Cache + PG/CH

    Client->>Filter: HTTP Request + optional X-Request-Id
    Filter->>Filter: Bind requestId in MDC & Response Header
    alt Invalid or missing token on protected route
        Filter-->>Client: 401 UNAUTHORIZED (ErrorResponseBody)
    else Authorized or Public
        Filter->>API: Dispatch & Validate DTOs
        API->>Data: Execute Business Logic / PL/pgSQL / ETL
        alt Guardrail, Rate Limit, or DB Policy Violation
            Data-->>Client: 400 / 403 / 404 / 409 / 429 (ErrorResponseBody)
        else Success
            Data-->>Client: 200 / 201 / 202 / 204 JSON + X-Request-Id
        end
    end
```

<div align="center">Image 3.4. API request, authentication, and error-handling lifecycle</div>

**Alternatives considered.** Relying solely on runtime Swagger UI leaves out sequence diagrams, onboarding guides, and offline linting; third-party SaaS doc portals drift from Git and lock features behind paywalls.

**Consequences.** Every route is linted in CI and mockable locally with Stoplight Prism. Currently `redoc.html` ships as a downloadable CI artifact rather than a hosted GitHub Pages subpath, and consumer-driven Pact tests are not set up yet.

## 3.7. Containerization and CI/CD

**Context.** Running 9 containers on a low-RAM server requires fast, reproducible builds, non-root processes, isolated networks, zero hardcoded secrets, and tight JVM memory ceilings so containers do not get OOM-killed.

**Decision.** I built a multi-stage `Dockerfile` on `alpine:3.21` using a custom `jlink` Java 26 JRE (`Dockerfile.base`) and Spring Boot layered JAR extraction (`-Djarmode=tools`). Running as `USER 1001:1001` with `-XX:MaxRAMPercentage=40.0 -XX:+UseSerialGC -Xss256k`, BuildKit Gradle caches, and `.dockerignore` cut the app image by **56.7% from 668 MB to 289 MB**. `docker-compose.yml` separates services across `db-internal` (`internal: true`), `monitoring-internal` (`internal: true`), and `app-public` (`:8080` and `:3000`; Image 3.5), with healthchecks and resource limits on all 9 services. Overlays cover local dev (`docker-compose.override.yml` with JDWP `:5005`), tests (`docker-compose.test.yml`), full production (`docker-compose.prod.yml` using `/run/secrets/*`), and a 2-container `docker-compose.prod-lite.yml` (`postgres` + `app`, booting in 27.67 s at 344.63 MiB total RAM). GitHub Actions (`ci-cd.yml`) runs Checkstyle, JUnit + Testcontainers, an 80% JaCoCo gate, Redocly lint, Trivy scans, GHCR push, and SSH deploy.

```mermaid
flowchart TB
    Public["app-public (bridge)\n:8080 -> app | :3000 -> grafana"]
    subgraph DBNet["db-internal (internal: true)"]
        PG["autooffer-postgres\npgvector/pg16 (256M)"]
        CH["autooffer-clickhouse\n24.8-alpine (640M)"]
        RED["autooffer-redis\n7.4-alpine (64M)"]
    end
    subgraph MonNet["monitoring-internal (internal: true)"]
        PROM["Prometheus (160M)"]
        AM["Alertmanager (48M)"]
        LOKI["Loki (160M)"]
        TAIL["Promtail (64M)"]
        GRAF["Grafana (160M)"]
    end
    APP["autooffer-server\nAlpine jlink JRE 26 (289 MB, 384M limit)"]
    Public --> APP
    Public --> GRAF
    APP <--> DBNet
    APP <--> MonNet
    PROM --> AM
    PROM --> GRAF
    TAIL --> LOKI --> GRAF
```

<div align="center">Image 3.5. Container deployment and network isolation topology</div>

**Alternatives considered.** Standard Ubuntu Temurin JRE images weighed 668 MB and idled at 93.66% RAM (359.6 MiB / 384 MiB); Google Distroless lacked BusyBox `wget`/shell, which would force spawning a second JVM just for container healthchecks.

**Consequences.** All 9 full-stack containers and both `prod-lite` containers pass healthchecks. The catches: adding a library that needs a new JDK module requires updating `jlink --add-modules` in `Dockerfile.base`, and `alertmanager.yml` still points to a placeholder local webhook until Slack/Telegram credentials are supplied.

## 3.8. AI assistant and domain orchestration

**Context.** Users want semantic match scores, CV tailoring that does not invent fake experience, cover letters, and DOM selector repair—plus a one-click option to bypass the AutoOffer backend completely.

**Decision.** Instead of an open-ended chatbot, I built a structured task orchestrator (`AutoOffer.ai.*`) on Java 26 Virtual Threads with SSE progress events (`preprocessing`, `tools_and_rag`, `generating`; Image 3.6). Requests pass `AiRateLimiter` (20 req/min), `AiInputGuardrail` (length caps, prompt-injection filters, PII redaction), and `AiPreprocessingService` (EN/RU/LT detection, intent routing, tech typo fixes). `AiContextService` manages session turns, rolling compression at `>= 6` turns, and `ai_call_history`. `AiToolRegistry` exposes 5 tools across PostgreSQL, ClickHouse, and `pgvector` RAG (`MarkdownKbIngestionService` indexing 100 built-in `.md` guides). `ModelRouter` sends cheap triage/compression to `fastModel` (`gpt-4o-mini`/flash) and heavy reasoning to `primaryModel` (`gpt-4o`/pro), failing over to `fallbackProvider` (e.g., Ollama `llama3.2`), before `AiPostprocessingService` validates JSON, checks CV grounding against the original resume, and strips unsafe selectors. Client-side `pdfjs-dist`, `mammoth`, `textDiff.js`, and `documentTemplates.js` parse files, compute line-by-line similarity/drift, and rebuild PDF/Word/Markdown locally, keeping image vision calls strictly on the client (`aiClient.js`).

```mermaid
flowchart LR
    UI["PWA / Extension UI\n(Local PDF/DOCX + PII Scrub)"] -->|use_backend_ai = false| BYOK["Client BYOK / Ollama / Vision"]
    UI -->|use_backend_ai = true| API["AiTaskController (Virtual Threads / SSE)"]
    API --> RL["AiRateLimiter (429)"] --> GR["AiInputGuardrail (400)"]
    GR --> PRE["AiPreprocessingService\n(Lang, Intent, Typos)"]
    PRE --> TOOLS["AiToolRegistry + pgvector RAG\n(PG, ClickHouse, 100 .md KB)"]
    TOOLS --> MR["ModelRouter\n(Fast / Primary + Fallback)"]
    MR --> POST["AiPostprocessingService\n(Ground Check + Citation Verify)"]
    POST --> HIST["PostgreSQL ai_call_history\n+ Micrometer Metrics"]
```

<div align="center">Image 3.6. Dual-path AI orchestration and privacy pipeline</div>

**Alternatives considered.** A free-form `/chat` endpoint produced inconsistent JSON for CV diffs and selector checks; uploading raw candidate PDFs to the backend broke privacy guarantees.

**Consequences.** Users can inspect every prompt, model, citation, token count, and cost in `/ai-history` or shut off backend AI altogether. Without an `LLM_API_KEY`, vector embeddings stay `NULL` and RAG falls back cleanly to PostgreSQL `tsvector` lexical ranking.

## 3.9. Deployment, verification, and section summary

Deployments run through `.github/workflows/ci-cd.yml` (pushing GHCR images and deploying via SSH + Docker secrets with `/actuator/health/readiness` checks) and `.github/workflows/static.yml` (publishing `src/client/pwa/dist` to GitHub Pages). Live grant audits (`audit_grants.sql`) and ClickHouse row counts verify end-to-end persistence and isolation.

Chapter 3 covered the implemented four-tier codebase, security/privacy hardening, polyglot persistence, OpenAPI 3.1.0 contracts, 289 MB Alpine `jlink` containers, and dual-path AI task orchestrator.

---page-break---

# 4. RETROSPECTIVE

All 22 *Must* stories across Epics E1–E9 shipped in the repository, along with the *Should* and *Could* stories for skill analytics (E6), JSON backup export/import (US 7.3), Private Use Only mode (US 7.4), installable PWA Service Worker caching (US 8.2), captcha pause/resume (US 3.5), PDF/Word export (US 3.6), and community selector sharing (US 2.3). Beyond the original BA backlog, I also added multi-step dry-run form probing (`vacancy_form_maps`), reusable `custom_answers`, queued batch execution (`autoapply_jobs`), an exact URL blacklist, a moderation Admin Console (`/admin`), and the RAG-backed AI Task Orchestrator with `/ai-history`.

Automated checks produced the following measured results:
- **Backend quality & tests:** `./gradlew check` passes Checkstyle (`maxWarnings = 0`) with **88.73% LINE** (606/683) and **72.07% BRANCH** (129/179) JaCoCo coverage across unit tests, MockMvc security/controller tests, a concurrency run (12 parallel virtual-thread requests under 10 s), RAG retrieval checks (`Precision@3 >= 0.80`, `Recall@3 >= 0.80`), and `pgvector/pg16` Testcontainers suites verifying Liquibase migrations and column grants.
- **Containerization:** The Alpine `jlink` image dropped from 668 MB to **289 MB** (-56.7%); `prod-lite` boots in **27.67 s** using **344.63 MiB** total RAM (-54.0%), and 9/9 full-stack containers pass healthchecks.
- **Frontend & Adaptive UI:** Vitest unit/integration suites pass across components, Pinia stores, and live endpoints; Playwright verifies zero horizontal overflow across 9 viewports (`240 px`–`3840 px`), small-screen modal ergonomics, `>= 44 px` touch targets, and immediate offline Service Worker reloads; and Lighthouse scores **100 Performance**, **100 Accessibility**, **100 Best Practices**, and **91 SEO**.
- **Post-review security fixes:** After internal review, I masked SQL constraint errors in `GlobalExceptionHandler`, sanitized ClickHouse `positionQuery` filters in `AiToolRegistry`, expanded XSS/CSS/XPath checks in `SelectorServiceImpl`, `AiPostprocessingService`, and `validation.js`, locked `/actuator/prometheus` to admins/internal networks, added strict HTTP security headers, removed wildcard CORS and `:-admin` Grafana password fallbacks, and injected compiled Vite chunks into `sw.js`.

Five gaps and intentional trade-offs remain open:
1. **KPI 1–4 live human trials:** Unit, integration, security, and concurrency benchmarks are done, yet the 15-application semi-automated timing trials (KPI 1), 10-minute live propagation check (KPI 3), and 40-pair blinded expert rating (KPI 4) require live user runs on external boards once permission grants exist.
2. **Monolithic backend:** The server runs as one Spring Boot process without RabbitMQ/Kafka so it fits inside a 384M container limit; splitting out separate services is future work.
3. **ClickHouse mart reconciliation & `DB_APP_USER`:** Editing existing OLTP vacancies requires calling `/api/admin/etl/rebuild-mart` or ClickHouse `SummingMergeTree` double-counts revised rows, and `DB_APP_USER` currently inherits `app_admin` rather than splitting separate read/write/admin pools.
4. **Placeholder Alertmanager receiver & optional embeddings:** `alertmanager.yml` still points to a local placeholder webhook until Telegram/Slack/email credentials are supplied, and `pgvector` chunk embeddings stay `NULL` (falling back to `tsvector`) unless `LLM_API_KEY` is configured.
5. **JSDoc vs. TypeScript:** The PWA uses JSDoc `@typedef` contracts instead of strict `.ts` / `vue-tsc` builds so it can import the vanilla JS extension modules directly.

**Lessons learned.** Moving all personal state to IndexedDB simplified GDPR compliance by design, yet keeping extension background scripts, Pinia stores, and database hooks synchronized took extra discipline. Testing column-level PostgreSQL grants against real `pgvector/pg16` Testcontainers caught subtle ORM `UPDATE` failures early that in-memory H2 tests would have missed.

AutoOffer delivers a working, tested privacy-first automation stack while leaving live external trials, Alertmanager routing, and microservice extraction clearly scoped for follow-up work.

---page-break---

# CONCLUSION

Each of the five objectives set in the introduction produced a verified artifact or empirical finding:

1. **Process, legal, and competitive analysis:** 2026 hiring surveys put manual effort at 44 minutes per submission, and my own 15 timed trials on Indeed, ZipRecruiter, and We Work Remotely yielded a 5 min 19 s median just for reading, matching, and form entry with prepared materials. Reviewing those three boards' terms alongside GDPR and Directive 96/9/EC ruled out unsolicited central scraping and mandated the permission whitelist and `url_only` storage policy.
2. **Decentralized system architecture:** Splitting the Chromium MV3 extension, Vue 3 PWA, Spring Boot 4 API, and polyglot storage (PostgreSQL 16 + `pgvector`, ClickHouse 24.8, Redis 7.4, and IndexedDB) keeps candidate resumes and credentials encrypted in the browser while preserving central selector hotfixes and skill analytics.
3. **Requirements specification:** Nine epics, 33 MoSCoW user stories, Given/When/Then criteria, six ISO/IEC 25010:2023 NFRs, and seven tracked risks connect every user pain point directly to testable code and database rules.
4. **Full-stack implementation:** All core modules are built—AES-GCM-256 local storage, browser PDF/DOCX parsing and rebuilding, dry-run form probing, three-layer ClickHouse ETL, OpenAPI 3.1.0 contracts, 289 MB Alpine `jlink` containers, and dual-path AI orchestration with 100 Markdown RAG guides and injection guardrails.
5. **Verification and evaluation:** Automated runs confirm 88.73% backend line coverage (including real `pgvector/pg16` grant checks), zero horizontal overflow from 240 px to 3840 px with offline Service Worker caching, 100 Lighthouse Accessibility/Performance scores, a 56.7% smaller container image, and sub-10s handling of 12 parallel virtual-thread AI requests; live external KPI human trials, Alertmanager webhook credentials, and splitting the monolith into services remain future work.

---page-break---

# REFERENCES

Adzuna. "Sonara.ai Review [2026]: What Works, What Doesn't & a Better Alternative." *Adzuna Blog*. Accessed November 12, 2026. https://adzuna.co.uk/blog/sonara-ai-review-2025/.

Anderson, S. "Job-Hunter: Automated Job Application Bot." GitHub repository, 2024. https://github.com/thesandarson/Job-Hunter.

Bass, Len, Paul Clements, and Rick Kazman. *Software Architecture in Practice*. 4th ed. Boston, MA: Addison-Wesley, 2021.

Carlini, Nicholas, Adrienne Porter Felt, and David Wagner. "An Evaluation of the Google Chrome Extension Security Architecture." In *Proceedings of the 21st USENIX Security Symposium*, 97–111. Bellevue, WA: USENIX Association, 2012.

Cavoukian, Ann. *Privacy by Design: The 7 Foundational Principles*. Toronto: Information and Privacy Commissioner of Ontario, 2009.

Clegg, Dai, and Richard Barker. *Case Method Fast-Track: A RAD Approach*. Wokingham, UK: Addison-Wesley, 1994.

ClickHired. "State of the Job Hunt 2026: What 10 New Surveys Reveal About AI, ATS Filters, and Ghost Jobs." August 11, 2026. https://clickhired.ai/blog/state-of-the-job-hunt-2026.

Cohn, Mike. *User Stories Applied: For Agile Software Development*. Boston, MA: Addison-Wesley, 2004.

Court of Justice of the European Union. *Ryanair Ltd v PR Aviation BV*, Case C-30/14, ECLI:EU:C:2015:10 (January 15, 2015).

Devlin, Jacob, Ming-Wei Chang, Kenton Lee, and Kristina Toutanova. "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding." In *Proceedings of the 2019 Conference of the North American Chapter of the Association for Computational Linguistics*, 4171–4186. Minneapolis, MN: ACL, 2019.

European Parliament and Council. "Directive 96/9/EC of 11 March 1996 on the Legal Protection of Databases." *Official Journal of the European Communities* L 77 (1996): 20–28.

European Parliament and Council. "Regulation (EU) 2016/679 of 27 April 2016 on the Protection of Natural Persons with Regard to the Processing of Personal Data (General Data Protection Regulation)." *Official Journal of the European Union* L 119 (2016): 1–88.

Fielding, Roy Thomas. "Architectural Styles and the Design of Network-Based Software Architectures." PhD diss., University of California, Irvine, 2000.

Google. "Chrome Web Store Program Policies." Chrome for Developers. Accessed November 12, 2026. https://developer.chrome.com/docs/webstore/program-policies.

Google. "Chrome Web Store Review Process." Chrome for Developers. Accessed November 12, 2026. https://developer.chrome.com/docs/webstore/review-process.

Google. "Manifest V3." Chrome for Developers. Accessed November 12, 2026. https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3.

Greenhouse. *The Hire Standard: 2026 Benchmark Report*. March 2026. https://www.greenhouse.com/recruiting-benchmarks.

Huntr. *The Q1 2026 Job Search Trends Report*. 2026. https://huntr.co/research/job-search-trends-q1-2026.

Indeed Editorial Team. "Indeed's New Research Shows Just How Exhausted Job Seekers Really Are—and Points to Solutions." *Indeed Career Guide*, September 24, 2026. https://www.indeed.com/career-advice/news/job-seeker-burnout-state-of-the-job-seeker-report.

Indeed. "Indeed Terms of Service." Accessed November 12, 2026. https://www.indeed.com/legal.

International Institute of Business Analysis. *A Guide to the Business Analysis Body of Knowledge (BABOK Guide)*. Version 3. Toronto: IIBA, 2015.

International Organization for Standardization. *Systems and Software Engineering — Life Cycle Processes — Requirements Engineering*. ISO/IEC/IEEE 29148:2018. Geneva: ISO, 2018.

International Organization for Standardization. *Systems and Software Engineering — Systems and Software Quality Requirements and Evaluation (SQuaRE) — Product Quality Model*. ISO/IEC 25010:2023. 2nd ed. Geneva: ISO, 2023.

Monster Research Institute. "The Application Black Box: 60% Say Silence Is Their Biggest Job Search Frustration." May 1, 2026. https://www.monster.com/career-advice/research/application-black-box-report.

Mozilla Developer Network. "Browser Extensions." MDN Web Docs. Accessed November 12, 2026. https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions.

Reimers, Nils, and Iryna Gurevych. "Sentence-BERT: Sentence Embeddings Using Siamese BERT-Networks." In *Proceedings of the 2019 Conference on Empirical Methods in Natural Language Processing*, 3982–3992. Hong Kong: ACL, 2019.

Resume Genius. "50+ Job Search Statistics for 2026." April 22, 2026. https://resumegenius.com/blog/job-hunting/job-search-statistics.

Russell, Stuart, and Peter Norvig. *Artificial Intelligence: A Modern Approach*. 4th ed. Hoboken, NJ: Pearson, 2020.

United Way of the National Capital Area. "How Long Does It Take to Find a Job? 2026 Survey." May 2026. https://unitedwaynca.org/blog/how-long-does-it-take-to-find-a-job-2026-survey/.

Vaswani, Ashish, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, and Illia Polosukhin. "Attention Is All You Need." In *Advances in Neural Information Processing Systems* 30, 5998–6008. Red Hook, NY: Curran Associates, 2017.

We Work Remotely. "API Terms and Guidelines." Accessed November 12, 2026. https://weworkremotely.com/api-terms-and-guidelines.

World Wide Web Consortium. "Indexed Database API 3.0." W3C Technical Report. Accessed November 12, 2026. https://www.w3.org/TR/IndexedDB/.

World Wide Web Consortium. "Web Content Accessibility Guidelines (WCAG) 2.1." W3C Recommendation, June 5, 2018. https://www.w3.org/TR/WCAG21/.

ZipRecruiter, Inc. "Terms of Use." Accessed November 12, 2026. https://www.ziprecruiter.com/terms.

[^1]: United Way of the National Capital Area, "How Long Does It Take to Find a Job? 2026 Survey," May 2026, https://unitedwaynca.org/blog/how-long-does-it-take-to-find-a-job-2026-survey/.
[^2]: ClickHired, "State of the Job Hunt 2026: What 10 New Surveys Reveal About AI, ATS Filters, and Ghost Jobs," August 11, 2026, https://clickhired.ai/blog/state-of-the-job-hunt-2026.
[^3]: Monster Research Institute, "The Application Black Box: 60% Say Silence Is Their Biggest Job Search Frustration," May 1, 2026, https://www.monster.com/career-advice/research/application-black-box-report.
[^4]: European Parliament and Council, "Regulation (EU) 2016/679 (General Data Protection Regulation)," *Official Journal of the European Union* L 119 (2016): 1–88.
[^5]: Indeed Editorial Team, "Indeed's New Research Shows Just How Exhausted Job Seekers Really Are—and Points to Solutions," *Indeed Career Guide*, September 24, 2026, https://www.indeed.com/career-advice/news/job-seeker-burnout-state-of-the-job-seeker-report.
[^6]: Resume Genius, "50+ Job Search Statistics for 2026," April 22, 2026, https://resumegenius.com/blog/job-hunting/job-search-statistics.
[^7]: Huntr, *The Q1 2026 Job Search Trends Report*, 2026, https://huntr.co/research/job-search-trends-q1-2026.
[^8]: Greenhouse, *The Hire Standard: 2026 Benchmark Report*, March 2026, https://www.greenhouse.com/recruiting-benchmarks.
[^9]: European Parliament and Council, "Directive 96/9/EC of 11 March 1996 on the Legal Protection of Databases," *Official Journal of the European Communities* L 77 (1996): 20–28.
[^10]: Court of Justice of the European Union, *Ryanair Ltd v PR Aviation BV*, Case C-30/14, ECLI:EU:C:2015:10 (January 15, 2015).
[^11]: Ashish Vaswani et al., "Attention Is All You Need," in *Advances in Neural Information Processing Systems* 30 (Red Hook, NY: Curran Associates, 2017), 5998–6008.
[^12]: Jacob Devlin et al., "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding," in *Proc. NAACL-HLT* (Minneapolis, MN: ACL, 2019), 4171–4186.
[^13]: Nils Reimers and Iryna Gurevych, "Sentence-BERT: Sentence Embeddings Using Siamese BERT-Networks," in *Proc. EMNLP* (Hong Kong: ACL, 2019), 3982–3992.
[^14]: Nicholas Carlini, Adrienne Porter Felt, and David Wagner, "An Evaluation of the Google Chrome Extension Security Architecture," in *Proc. 21st USENIX Security Symposium* (Bellevue, WA: USENIX Association, 2012), 97–111.
[^15]: Google, "Chrome Web Store Program Policies," Chrome for Developers, accessed November 12, 2026, https://developer.chrome.com/docs/webstore/program-policies.
[^16]: Google, "Chrome Web Store Review Process," Chrome for Developers, accessed November 12, 2026, https://developer.chrome.com/docs/webstore/review-process.
[^17]: Google, "Manifest V3," Chrome for Developers, accessed November 12, 2026, https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3.
[^18]: Mozilla Developer Network, "Browser Extensions," MDN Web Docs, accessed November 12, 2026, https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions.
[^19]: World Wide Web Consortium, "Indexed Database API 3.0," W3C Technical Report, accessed November 12, 2026, https://www.w3.org/TR/IndexedDB/.
[^20]: World Wide Web Consortium, "Web Content Accessibility Guidelines (WCAG) 2.1," W3C Recommendation, June 5, 2018, https://www.w3.org/TR/WCAG21/.
[^21]: Roy Thomas Fielding, "Architectural Styles and the Design of Network-Based Software Architectures" (PhD diss., University of California, Irvine, 2000).
[^22]: Len Bass, Paul Clements, and Rick Kazman, *Software Architecture in Practice*, 4th ed. (Boston, MA: Addison-Wesley, 2021).
[^23]: Stuart Russell and Peter Norvig, *Artificial Intelligence: A Modern Approach*, 4th ed. (Hoboken, NJ: Pearson, 2020).
[^24]: Ann Cavoukian, *Privacy by Design: The 7 Foundational Principles* (Toronto: Information and Privacy Commissioner of Ontario, 2009).
[^25]: International Organization for Standardization, *ISO/IEC/IEEE 29148:2018* (Geneva: ISO, 2018).
[^26]: International Organization for Standardization, *ISO/IEC 25010:2023*, 2nd ed. (Geneva: ISO, 2023).
[^27]: International Institute of Business Analysis, *BABOK Guide*, version 3 (Toronto: IIBA, 2015).
[^28]: Adzuna, "Sonara.ai Review [2026]: What Works, What Doesn't & a Better Alternative," *Adzuna Blog*, accessed November 12, 2026, https://adzuna.co.uk/blog/sonara-ai-review-2025/.
[^29]: S. Anderson, "Job-Hunter: Automated Job Application Bot," GitHub repository, 2024, https://github.com/thesandarson/Job-Hunter.
[^30]: Indeed, "Indeed Terms of Service," accessed November 12, 2026, https://www.indeed.com/legal.
[^31]: ZipRecruiter, Inc., "Terms of Use," accessed November 12, 2026, https://www.ziprecruiter.com/terms.
[^32]: We Work Remotely, "API Terms and Guidelines," accessed November 12, 2026, https://weworkremotely.com/api-terms-and-guidelines.

---page-break---

# APPENDICES

<div align="right">APPENDIX 1</div>

## User Guide

### 1. Installing and Pairing the Browser Extension and PWA
1. Load the AutoOffer Chrome extension (`src/client/extension/dist`) via `chrome://extensions` (Developer Mode -> Load unpacked) or install it from the Chrome Web Store.
2. Open the extension popup to grab your Extension ID and launch the PWA Dashboard (`https://kazuki-stud.github.io/AutoOffer/`).
3. Pairing happens automatically over the `AUTOOFFER_EXTENSION_AVAILABLE` window bridge; if manual pairing is needed, paste the 32-character Extension ID into **Settings -> Chrome Extension ID**.

### 2. Managing Profiles, Resumes, and Privacy Settings
1. Open **Profile** to set up candidate profiles (e.g., Backend vs. Full-Stack), set target roles, locations, and keywords, and attach `.pdf`, `.docx`, `.txt`, or `.md` resumes. Files parse inside the browser with `pdfjs-dist` and `mammoth`.
2. In **Settings**, toggle **Use AutoOffer Backend AI Orchestrator** (uses server keys, Markdown RAG, and ClickHouse tools on scrubbed text) or turn it off / enable **Private use only** to run everything on the user's own client API key, local Ollama server, or offline cosine similarity.
3. Adjust formality, length, technical depth, and language under **Display & Accessibility Preferences** and **AI Assistant Configuration**, and back up or restore full JSON snapshots locally (encrypted device keys are excluded).

### 3. Collecting Vacancies and Running AutoApply
1. On **Jobs** or inside the extension popup, pick websites, roles, and page limits. Background automation skips unpermitted boards automatically; on any open tab, click **Save Current Vacancy** to pull that single posting locally.
2. On **Vacancies**, filter by format, seniority, skills (`+` include, `-` exclude, `|` OR), salary, and status, delete unwanted URLs into the exact-match blacklist, or click **Probe Forms** to inspect multi-step application forms without submitting.
3. Click **Review & Apply** on a vacancy to run the deterministic local matcher, AI fit scorer, CV tailoring with line-by-line similarity/drift diff, cover-letter generator, local PDF/`.doc`/`.md` document rebuilder, and semi-automated form autofill.
4. Track submissions in **Applications**, inspect every AI call and leave feedback in **History** (`/ai-history`), and manage platform whitelists, selector queues, and GDPR Art. 17 removals in **Admin** (`/admin`).

---page-break---

<div align="right">APPENDIX 2</div>

## Complete Product Backlog

<div align="right">Table A.2.1</div>
<div align="center"><strong>Complete product backlog (9 epics, 33 user stories)</strong></div>

| ID | Story Statement | Priority | Verification / Acceptance Summary |
| :--- | :--- | :--- | :--- |
| US 1.1 | Permission-based background platform scraping | Must | Queries backend whitelist; skips unpermitted boards; scrapes permitted boards up to page limit |
| US 1.2 | Heuristic DOM extraction on whitelisted sites | Must | Scores vacancy links, detects repeating cards, caches discovered selectors |
| US 1.3 | Server sanitization and deduplication pipeline | Must | Strips PII; stores `url_only` for unpermitted boards; SHA-256 deduplication |
| US 1.4 | Vacancy filter configuration | Must | Stores roles, locations, keywords, page limit locally; validates non-empty roles and limit >= 1 |
| US 1.5 | Manual Save vacancy button | Must | Extracts open tab locally; sends URL (or full text if permitted & Private Mode off) |
| US 2.1 | Periodic selector fetching | Must | Downloads declarative CSS/XPath rules over HTTPS without extension restart |
| US 2.2 | Dynamic selector application without restart | Must | Applies newest selector version immediately with rollback on validation failure |
| US 2.3 | Share selectors configured for unlisted boards | Could | Submits declarative selector proposal to review queue |
| US 2.4 | Administrator review of selector sets | Must | Rejects scripts/URLs; displays active diff; publishes only after explicit approval |
| US 3.1 | Automated form field mapping | Must | Maps local profile attributes to inputs and dispatches native change events |
| US 3.2 | Heuristic mapping of unfamiliar form fields | Should | Label/ARIA/placeholder matching and custom reusable answers |
| US 3.3 | Resume variant choice per application | Must | Selected variant drives matching, letter generation, and file upload |
| US 3.4 | Manual and semi-automated submission controls | Must | Highlights filled fields and pauses for explicit Confirm click |
| US 3.5 | Captcha detection alert and resume | Could | Pauses autofill on captcha iframe/badge and resumes after user solves |
| US 3.6 | Export resume variant as PDF or Word | Should | Client-side local template rendering to PDF print and `.doc` |
| US 3.7 | Share working field mapping | Could | Submits form field selector mapping to review queue |
| US 4.1 | Semantic resume–vacancy match score | Must | Displays 0–100 score with matched and missing skill lists |
| US 4.2 | Personalized cover letter generation | Must | Generates role-aligned draft referencing achievements |
| US 4.3 | In-place cover letter editing | Must | Preserves manual edits and confirms before overwriting |
| US 5.1 | Local profile and resume management | Must | Persists profiles and variants in IndexedDB with zero server PII transfer |
| US 5.2 | Search filter preference persistence | Must | Restores saved roles, websites, and limits across sessions |
| US 5.3 | Application lifecycle status tracking | Must | Tracks company, role, timestamp, match score, notes, and status transitions |
| US 5.4 | Extension connection status notification | Should | Displays paired vs. standalone status badge in PWA header |
| US 6.1 | Most frequent skills per target role | Should | Aggregates skill hotwords from PostgreSQL MV and ClickHouse |
| US 6.2 | Visual skill frequency chart | Should | Renders responsive SVG bar chart in PWA (`HotwordsChart.vue`) |
| US 7.1 | Zero-registration pseudonymous onboarding | Must | Generates random client UUID; HMAC-SHA-256 device token |
| US 7.2 | Local storage of sensitive data | Must | Zero personal data or credentials transmitted to AutoOffer backend |
| US 7.3 | Local JSON backup export/import | Should | Moves local IndexedDB data across devices without central storage |
| US 7.4 | Private use only switch | Should | Blocks all vacancy uploads and backend AI calls when active |
| US 8.1 | Responsive dashboard on mobile viewports | Must | Reflows cleanly across 240–3840 px without horizontal scroll |
| US 8.2 | Installable PWA with offline caching | Could | Web manifest + Service Worker precaching compiled assets |
| US 9.1 | Single-command containerized deployment | Must | `docker compose up -d` starts healthy stack with automated migrations |
| US 9.2 | Machine-readable API specification | Must | Validated OpenAPI 3.1.0 specification matching controller contracts |

*Source:* Compiled from Chapter 2 and BA backlog.

---page-break---

<div align="right">APPENDIX 3</div>

## Full-Size Process and Database Diagrams

```mermaid
flowchart TD
    A([Start Job Search]) --> B[Open multiple job board tabs]
    B --> C[Enter search filters & paginate manually]
    C --> D[Open posting & read description]
    D --> E[Estimate skill fit mentally]
    E --> F[Write/edit tailored resume & cover letter]
    F --> G[Retype profile & links into form fields]
    G --> H[Submit application & log in spreadsheet]
    H --> I{More postings?}
    I -->|Yes| C
    I -->|No| J([End])
```

<div align="center">Image A.3.1. AS-IS manual job application workflow</div>

```mermaid
flowchart TD
    A([Start]) --> B[Extension checks registry whitelist]
    B -->|Granted| C[Background extract + local heuristics]
    B -->|None / Pending| D[User clicks Save Current Vacancy on open tab]
    C --> E[Backend strips PII, deduplicates & updates ClickHouse]
    D --> E
    E --> F[PWA Review & Apply: Match + CV Diff + Cover Letter]
    F --> G[Extension probes & autofills form from encrypted local profile]
    G --> H[User verifies highlighted fields & confirms submission]
    H --> I[Local application status updated in IndexedDB]
```

<div align="center">Image A.3.2. TO-BE automated workflow with AutoOffer</div>

```mermaid
sequenceDiagram
    participant U as Candidate
    participant E as Extension & PWA
    participant B as Backend Registry & AI
    participant W as Job Board

    E->>B: GET /api/registry/whitelist & selectors
    E->>W: Scrape permitted boards / Save manual tab
    E->>B: POST /api/vacancies (public/URL-only)
    U->>E: Open Review & Apply
    E->>B: POST /api/ai/match & tailor-cv (sanitized)
    B-->>E: Score, gaps, CV diff, citations
    E->>W: Autofill form & highlight fields
    U->>W: Confirm & Submit
    E->>E: Save Applied status in IndexedDB
```

<div align="center">Image A.3.3. Main interaction sequence diagram</div>

```mermaid
erDiagram
    direction LR
    devices ||--o{ platforms_dict : "proposes"
    admins ||--o{ platforms_dict : "approves"
    platforms_dict ||--o{ vacancies : "hosts"
    companies_dict ||--o{ vacancies : "employs"
    positions_dict ||--o{ vacancies : "categorizes"
    regions_dict ||--o{ countries_dict : "contains"
    countries_dict ||--o{ cities_dict : "contains"
    vacancies ||--o{ vacancy_skills : "requires"
    skills ||--o{ vacancy_skills : "tagged"
    platforms_dict ||--o{ selectors : "scopes"
    devices ||--o{ ai_task_sessions : "owns"
    ai_task_sessions ||--o{ ai_call_history : "logs"
    ai_kb_documents ||--o{ ai_kb_chunks : "chunks"
```

<div align="center">Image A.3.4. Core PostgreSQL OLTP and RAG entity-relationship diagram</div>

---page-break---

<div align="right">APPENDIX 4</div>

## Criterion Compliance Checklists

<div align="right">Table A.4.1</div>
<div align="center"><strong>Compliance summary across all technical criteria</strong></div>

| Criterion | Implemented Requirements | Partial / Deferred Items | Verification Evidence |
| :--- | :--- | :--- | :--- |
| **Back-End** | Spring Boot 4.1.2, JPA+JDBC layered SOLID design, OpenAPI 3.1.0, `GlobalExceptionHandler`, JSON logging + `X-Request-Id`, Redis cache, Prometheus/Loki/Grafana, CI/CD + Trivy, **88.73% line coverage** | Single Spring Boot process (no microservices/RabbitMQ); Alertmanager uses placeholder webhook | `./gradlew check`, `.github/workflows/ci-cd.yml` |
| **Front-End** | Vue 3 + Vite + Pinia + Vue Router (10 lazy routes), modular folders, `httpClient.js`, `ErrorBoundary.vue`, `ToastContainer.vue`, Service Worker precache, ESLint + Prettier, Vitest + Playwright | JSDoc `@typedef` contracts instead of strict `.ts` / `vue-tsc` compilation | `npm run lint`, `npm test`, `npm run test:e2e`, Lighthouse 100 |
| **Adaptive UI** | 9 viewports (`240 px`–`3840 px`), `useDeviceInfo.js`, mobile bottom nav + keyboard hide, `>= 44 px` touch targets, Dark/Light themes, scale/density controls, WCAG 2.1 AA, 3-device screenshots | External Figma interactive prototype link submitted separately | `e2e/pwa.spec.js`, `docs/02-technical/assets/screenshots/` |
| **Databases** | PostgreSQL 16 (3NF, Liquibase V1–V7, column RBAC, triggers, views/MVs, `audit_grants.sql`) + ClickHouse 24.8 (3 layers + MVs + window views + ETL) + Dexie v10 NoSQL (Web Crypto `AES-GCM-256`, validation hooks) | `SummingMergeTree` needs manual mart rebuild on updates; `DB_APP_USER` inherits `app_admin` | `PostgresGrantsAndLiquibaseIntegrationTest`, `database-live-verification.txt` |
| **API Docs** | OpenAPI 3.1.0 (`openapi.yaml`), Redocly CLI lint & static Redoc HTML build, Prism mock guide, `/guides`, `/reference`, `/examples`, `/schemas`, `CHANGELOG.md`, sequence diagrams | Static Redoc built as CI artifact rather than hosted URL; no Pact consumer contracts | `api-docs-lint` CI job |
| **Containers** | Multi-stage `Dockerfile` + custom Alpine `jlink` `Dockerfile.base` (**289 MB**, `-56.7%`), `.dockerignore`, BuildKit cache, non-root `USER 1001`, 3 isolated networks, `dev`/`test`/`prod`/`prod-lite` overlays, Docker Secrets, 9/9 healthchecks | Static `jlink` module list; Promtail mounts read-only Docker socket | `docker compose ps`, `README.md` Section 7 |
| **AI Assistant** | Dual-path `UI -> Backend -> LLM` & Client-BYOK/Vision bypass, `system_core` + 5 templates, guardrail + rate limiter, `ModelRouter` fast/primary/fallback, 100 `.md` RAG guides (`pgvector` + `tsvector`), 5 PG/CH/RAG tools, CV diff/drift, `/ai-history`, Virtual Threads | `pgvector` embeddings require configured `LLM_API_KEY`; scanned image PDFs require Vision/paste | `AiCoreUnitTests`, `AiContextAndCoverageTests`, `AiBenchmarkAndConcurrencyTests` |

*Source:* Compiled from criterion ADR documents in `docs/02-technical/`.

---page-break---

<div align="right">APPENDIX 5</div>

## Large Analytical Tables and Schema Reference

<div align="right">Table A.5.1</div>
<div align="center"><strong>Scored competitive benchmark of job automation analogs (from BA Section 1.3)</strong></div>

| Criterion | Sonara AI | LazyApply | Job-Hunter | Score Basis |
| :--- | :--- | :--- | :--- | :--- |
| Local data privacy | 0 (cloud profile/logins) | 0 (vendor server) | 1 (runs locally) | 1 = fully local |
| Layout resilience | 0.5 (vendor-side fixes) | 0 (breaks on DOM edits) | 0 (hardcoded DOM) | 1 = declarative + heuristic |
| Semantic match scoring | 1 (cloud matching) | 0 (title filter) | 0 (keyword/none) | 1 = semantic score |
| Tailored cover letter | 0 (unconfirmed)[^28] | 1 (AI letters) | 0 (static templates) | 1 = contextual letter |
| Universal extensibility | 0 (partner boards) | 0.5 (fixed list) | 0 (hardcoded scripts) | 1 = open extensibility |
| **Total (max 5)** | **1.5** | **1.5** | **1.0** | AutoOffer not scored |

*Source:* Author's competitive benchmarking.

<div align="right">Table A.5.2</div>
<div align="center"><strong>Stakeholder register</strong></div>

| Stakeholder | Interest | Influence | Role in AutoOffer |
| :--- | :--- | :--- | :--- |
| Active job seekers | High | High | Primary operators of extension and PWA |
| Passive market monitors | Medium | Low | Query aggregated skill hotwords analytics |
| Target job boards | High | High | Host postings; grant written whitelist permission |
| AI API providers | Medium | Medium | Execute routed or client-direct LLM inference |
| Browser vendors | High | High | Enforce Manifest V3 policies and review extensions |
| Registry administrator | Medium | High | Approves/rejects selectors, whitelists, and Art. 17 removals |
| Developer | Medium | Medium | Maintains deployment, tests, and OpenAPI contract |
| Community contributors | Low | Medium | Submit selector and form-mapping proposals |

*Source:* Compiled by the author.

<div align="right">Table A.5.3</div>
<div align="center"><strong>Non-functional requirements (ISO/IEC 25010:2023)</strong></div>

| ID | Quality Characteristic | Measurable Criterion | Verification Method |
| :--- | :--- | :--- | :--- |
| NFR 1 | Time behaviour | Card extraction from one page DOM completes within 800 ms | Browser Performance API timing |
| NFR 2 | Time behaviour | Selector registry responds in under 200 ms for 95% of requests | Load test latency percentiles |
| NFR 3 | Confidentiality & privacy | Zero personal fields or credentials transmitted to AutoOffer backend | Network capture & DB audit |
| NFR 4 | Availability | Selector distribution and deduplication services reach 99.5% uptime | Uptime / Prometheus monitoring |
| NFR 5 | Interaction capability | PWA remains usable across 360–3840 px viewports (extended to 240 px) | Playwright E2E viewport suite |
| NFR 6 | Fault tolerance | Heuristics extract title–URL pairs on >= 80% of unmapped permitted pages | Saved listing corpus test |

*Source:* Compiled by the author.

<div align="right">Table A.5.4</div>
<div align="center"><strong>Project risk register and mitigations</strong></div>

| ID | Risk | Prob. | Impact | Mitigation |
| :--- | :--- | :--- | :--- | :--- |
| R1 | Board redesign breaks selectors | High | High | Registry hotfixes, local rollback, heuristics, AI selector repair |
| R2 | Anti-bot challenges interrupt scraping | Medium | Medium | 1.5–3.5 s delays, page limits, captcha pause for user resolution |
| R3 | AI API cost or rate limits | Medium | Medium | Response/embedding Redis caches, model routing, Ollama fallback, BYOK |
| R4 | Malicious selectors submitted | Low | High | Declarative-only regex/syntax check + mandatory admin review (US 2.4) |
| R5 | Browser evicts local storage | Low | Medium | `navigator.storage.persist()` + one-click JSON backup export/import |
| R6 | Resume sent to AI exposes PII | Medium | High | Local PII redaction, GDPR opt-in consent, local/offline cosine modes |
| R7 | Board terms restrict automated access | High | High | Mandatory whitelist check, manual Save Vacancy, `url_only` DB policy, Private Mode |

*Source:* Compiled by the author.

---page-break---

<div align="right">APPENDIX 6</div>

## Statements

### A.6.1. Declaration of Artificial Intelligence Tools Usage

<div align="right">Table A.6.1</div>
<div align="center"><strong>AI tools used during project analysis, implementation, and documentation</strong></div>

| Tool | Purpose | Parts of the Project |
| :--- | :--- | :--- |
| Perplexity | Literature search and retrieval of 2026 job-market statistics (verified against primary sources by author) | Introduction, Section 1.1–1.3 |
| Google AI Studio (Gemini Flash / Pro) | Architecture planning, ADR structuring, and drafting requirement/document outlines | BA planning, Section 2–3 structure |
| Local Qwen 3.6 35B-A3B (Continue / Aider) | Code generation, test scaffolding, and refactoring under author review | Client Extension, Vue 3 PWA, Spring Boot modules |
| Claude / OpenAI Codex | Editing, formatting, proofreading, and structuring technical ADR documentation and Chicago citations | Technical documentation (`docs/`), Thesis text refinement |

*Note on individual project and organizational consent:* This Bachelor Project is an individual project completed solely by Artsiom Chyslou (no team contribution table required). The project was not commissioned by an external organization and uses no proprietary or confidential company datasets; all test data and Markdown knowledge base guides were authored synthetically or collected from public specifications.
