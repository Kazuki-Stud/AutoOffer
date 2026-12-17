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

The object of the project is the process of job search, qualification assessment, cover letter preparation, and application submission on employment websites. The subject is client-side automated extraction, local form filling, dynamic selector distribution, semantic matching, and privacy-preserving storage. The goal is to specify, design, and implement an assistive system, AutoOffer, that automates vacancy discovery, resume matching, cover letter tailoring, and form filling while keeping personal data on the client device. Main objectives: (1) analyze the manual process, legal boundaries, and analogs; (2) design a decentralized extension, Progressive Web App (PWA), registry backend, and AI architecture; (3) specify requirements; (4) implement client, server, polyglot database, container, and AI modules; and (5) verify quality, security, and performance metrics. Requirements were gathered via 2026 survey desk research, regulatory review, and benchmarking; the system was built with a Chromium MV3 extension, Vue 3, Dexie.js, Spring Boot 4 (Java 26), PostgreSQL 16 (pgvector), ClickHouse 24.8, Redis 7.4, and Docker Compose. As a result, 100% of candidate profiles and credentials stay encrypted locally, backend tests reach 88.73% line coverage, the Alpine `jlink` image shrinks by 56.7% to 289 MB, and Playwright verifies responsive UI across 240–3840 px.

---page-break---

**Резюме**

Артём Числов  
Информационная система автоматизированного подбора вакансий и подачи откликов с использованием технологий искусственного интеллекта

*Ключевые слова: автоматизация поиска работы, браузерное расширение, семантическое сопоставление, приватность по проектированию, прогрессивное веб-приложение*

Объектом проекта является процесс поиска работы, оценки соответствия требованиям, подготовки сопроводительного письма и подачи отклика на сайтах трудоустройства. Предметом является клиентское автоматизированное извлечение данных, локальное заполнение форм, динамическое распространение селекторов, семантическое сопоставление резюме и приватное хранение данных на устройстве пользователя. Цель проекта — разработать ассистивную информационную систему AutoOffer, автоматизирующую сбор вакансий, оценку соответствия резюме, адаптацию сопроводительных писем и заполнение форм откликов при сохранении всех персональных данных на клиентском устройстве. Основные задачи: (1) проанализировать ручной процесс отклика, правовые ограничения и аналоги; (2) спроектировать децентрализованную архитектуру; (3) сформулировать функциональные и нефункциональные требования; (4) реализовать клиентскую, серверную, полиглотную базу данных, контейнеризированную инфраструктуру и ИИ-модули; (5) верифицировать систему по измеримым метрикам качества, безопасности и производительности. Применены методы анализа отчётов рынка труда 2026 года, правового анализа и бенчмаркинга; система реализована на базе расширения Chromium Manifest V3, Vue 3, Dexie.js, Spring Boot 4 (Java 26), PostgreSQL 16 (pgvector), ClickHouse 24.8, Redis 7.4 и Docker Compose. В результате создана рабочая система, в которой 100% персональных данных и учётных записей шифруются локально, покрытие серверного кода тестами составляет 88.73%, размер контейнерного образа снижен на 56.7% до 289 МБ, а адаптивный интерфейс подтверждён автотестами на экранах от 240 до 3840 пикселей.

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

Searching for a job in the information technology sector has become a fragmented, repetitive activity. A candidate routinely monitors several independent job boards, filters thousands of postings, compares long technical requirement lists against personal experience, drafts a tailored motivational letter, and retypes identical contact and career details into multi-step application forms. Published 2026 surveys of U.S. job seekers illustrate the magnitude of this routine: an average search requires 62.6 applications and 46.2 hours of application work—roughly 44 minutes per application[^1][^2]—and 58% of respondents cite re-entering resume information already present in an uploaded file as one of the most frustrating parts of applying.[^3]

Existing commercial tools attempt to reduce this workload but force an unacceptable trade-off between convenience and privacy. Cloud auto-apply platforms require candidates to upload full resumes, contact attributes, and sometimes job-board credentials to vendor servers, creating exposure under the General Data Protection Regulation (GDPR).[^4] Conversely, standalone script-based extensions rely on hardcoded Document Object Model (DOM) selectors that break whenever a job board updates its layout, and lack semantic matching or compliant data governance. There is therefore a clear practical need for an assistive system that automates mechanical extraction and form filling, supports candidate decisions with semantic AI analysis, adapts dynamically to layout updates, and keeps personal data strictly on the client device.

The **object** of this project is the process of job search, qualification assessment, cover letter preparation, and application submission on employment websites. The **subject** is client-side automated data extraction and local form filling, combined with dynamic selector distribution, semantic resume matching, and privacy-preserving client storage.

The **goal** of the project is to specify, design, and implement an assistive information system, AutoOffer, that automates vacancy discovery, resume relevance evaluation, cover letter tailoring, and application form filling across employment websites while keeping all personal data on the client device. To achieve this goal, five **objectives** were defined and executed:
1. Analyze the manual application workflow, regulatory boundaries, and competing tools to identify structural bottlenecks and compliance constraints.
2. Design a decentralized multi-component architecture combining a Chromium browser extension, a Progressive Web App (PWA) dashboard, a lightweight selector and analytics backend, and privacy-preserving AI orchestration.
3. Formulate functional, non-functional, and regulatory requirements using epics, MoSCoW-prioritized user stories, acceptance criteria, and risk mitigation controls.
4. Implement the full stack—client extension and Vue 3 SPA, Spring Boot REST API, polyglot persistence (PostgreSQL, ClickHouse, Redis, IndexedDB), containerized deployment with observability, and RAG-enabled AI task workflows.
5. Verify the completed system through automated unit, integration, and end-to-end tests, security and grant audits, container benchmarks, and measurable quality metrics.

**Methods.** Requirements were gathered through desk research of 2026 job-seeker surveys and platform benchmarks[^1][^2][^3][^5][^6][^7][^8], regulatory and platform terms-of-service analysis, and competitive benchmarking of existing automation tools. Engineering decisions were structured using Architecture Decision Records (ADRs), normalized relational and columnar modeling, automated static analysis, Testcontainers database testing, and cross-viewport Playwright verification.

**Scientific and practical significance.** Practically, AutoOffer demonstrates a deployable open-source blueprint showing that high-degree job application automation (including semantic matching, CV diff tailoring, multi-step form probing, and market skill analytics) does not require centralizing candidate resumes or credentials. Methodologically, the project combines three database paradigms (OLTP, OLAP, and encrypted browser NoSQL) with declarative Manifest V3 selector governance and dual-path AI orchestration (server-managed RAG vs. client-only BYOK/offline execution), providing a reusable privacy-by-design reference architecture for browser-assisted enterprise workflows.

---page-break---

# 1. ANALYTICAL PART

## 1.1. Current state analysis: AS-IS and TO-BE models

### 1.1.1. AS-IS process description

In the baseline manual workflow (Appendix 3, Image A.3.1), the candidate executes every operation without systemic support: (1) opens multiple browser tabs for independent platforms such as Indeed, ZipRecruiter, and We Work Remotely; (2) enters search queries, sets location/role filters, and pages through listings; (3) opens individual postings and mentally estimates skill overlap; (4) drafts or adjusts a motivational letter and resume highlights in external documents; (5) initiates the application and manually retypes contact data, residence, links, and work history into web forms; and (6) logs the submission in a personal spreadsheet.

Published 2026 survey data report an average of 62.6 applications per search and roughly 44 minutes per application (46.2 hours total),[^1][^2] while 62% of job seekers spend 10–60 minutes tailoring a resume alone for a single application.[^6] Repetitive data entry causes severe application fatigue, leading many candidates to abandon incomplete forms midway[^5] or neglect tracking spreadsheets, which results in missed follow-ups and duplicate submissions.

### 1.1.2. Time and data loss analysis

Table 1.1 synthesizes the bottlenecks across the five stages of the manual process from published 2026 empirical surveys and platform reports.

<div align="right">Table 1.1</div>
<div align="center"><strong>Time and data losses in the AS-IS process</strong></div>

| Stage | Activity | Empirical Loss |
| :--- | :--- | :--- |
| 1 | Manual platform surfing | 62.6 applications and 6.6 months per search on average;[^1][^2] 85% spend most search time on online applications[^7] |
| 2 | Relevance assessment and resume tailoring | 62% spend 10–60 min tailoring a resume per application;[^6] 48% call tailoring the hardest task[^3] |
| 3 | Motivational text drafting | 83% of hiring managers read most cover letters,[^6] adding a recurring writing step per submission |
| 4 | Multi-field form input | 58% cite re-entering resume data as a top frustration; 61% encounter upload/form errors; 43% abandon within 15 min[^3] |
| 5 | Manual spreadsheet logging | Qualitative data loss: records are forgotten or inconsistent, risking duplicate applications |

*Source:* Compiled by the author from the cited 2026 survey and platform reports.

Because U.S. survey estimates (44 minutes per application) aggregate respondents' self-reported total effort—including material tailoring—they serve as external market context rather than a direct measurement baseline. For KPI 1 (Section 2.1), the author timed 15 manual applications from opening a posting to submitting with a ready resume and an external AI cover-letter draft, obtaining a median of 5 min 19 s (mean 5 min 37 s). Indeed confirms that redundant form fields after resume upload drive abandonment among 52% of Gen Z and 51% of millennial applicants.[^5] Meanwhile, Greenhouse's benchmark across 640 million applications shows competition doubling from 116 applications per job in 2022 to 244 in 2025,[^8] while Huntr's dataset of 139,927 applications shows tailored resumes achieving a 4.23% interview rate versus 2.07% for untailored submissions.[^7] This justifies focusing AutoOffer on quality tailoring and friction removal rather than blind mass submission.

### 1.1.3. TO-BE process description

In the target AutoOffer workflow (Appendix 3, Image A.3.2), mechanical extraction, sanitization, and field mapping are automated while final judgment and submission consent remain with the user: (1) the extension collects listings in the background solely from whitelisted platforms with granted written permission, while any other page is captured only when the user clicks "Save Current Vacancy"; (2) the backend strips personal identifiers (names, emails, phones) from public descriptions, deduplicates postings via SHA-256, and aggregates skill hotwords; (3) the AI assistant computes match scores and tailors CV/letter drafts using explicit user-chosen strategies; (4) the extension inspects and autofills application forms from the encrypted local profile; and (5) upon confirmation, the application lifecycle is logged locally in the PWA. Table 1.2 contrasts the AS-IS and TO-BE workflows.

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

The engineering design is grounded in three bodies of literature: European data-protection and database law, browser extension security and web standards, and Transformer/embedding research. Table 1.3 summarizes how each group informs the system architecture.

<div align="right">Table 1.3</div>
<div align="center"><strong>Theoretical, legal, and technical sources</strong></div>

| Source | Type | Contribution to AutoOffer |
| :--- | :--- | :--- |
| Regulation (EU) 2016/679 (GDPR)[^4] | Legal act | Data minimization, purpose limitation, Art. 25 privacy by design, Art. 17 takedowns |
| Directive 96/9/EC;[^9] CJEU *Ryanair v PR Aviation*[^10] | Legal act; case law | Database *sui generis* right and contractual ToS limits; justifies `url_only` vs. `full` storage |
| Vaswani et al.; Devlin et al.; Reimers & Gurevych[^11][^12][^13] | Scientific papers | Transformer attention, BERT, and Sentence-BERT cosine embeddings for semantic matching |
| Carlini et al.; Chrome Web Store Policies & MV3[^14][^15][^16][^17] | Paper; platform policy | Privilege separation; prohibition of remotely executed code; declarative selector data |
| MDN WebExtensions; W3C IndexedDB 3.0; WCAG 2.1[^18][^19][^20] | Technical standards | Content-script isolation, transactional browser storage, AA accessibility compliance |
| Fielding; Bass et al.; Russell & Norvig[^21][^22][^23] | Dissertation; textbooks | Stateless cacheable REST APIs, quality tactics, human-in-the-loop assistive agent |
| Cavoukian; ISO/IEC/IEEE 29148; ISO/IEC 25010; BABOK[^24][^25][^26][^27] | Methodology | Privacy by design, testable requirements, quality attributes, analysis structure |

*Source:* Compiled by the author.

Three architectural principles follow directly from this review. First, privacy must be structural rather than contractual: if candidate profiles, resumes, and credentials never leave the client device for the AutoOffer backend, a central server breach cannot expose them.[^4][^24] Second, Chrome Manifest V3 strictly bans downloading and executing remote JavaScript, and store reviews delay hotfixes;[^15][^16][^17] therefore, layout repairs must be delivered exclusively as declarative CSS/XPath strings validated against script injection. Third, embedding-based language models and retrieval-augmented domain rules outperform brittle keyword matching by capturing semantic overlap across differently phrased skills.[^13]

## 1.3. Competitive landscape and analog analysis

Three representative analogs were benchmarked: **Sonara AI** (a commercial cloud auto-apply service), **LazyApply** (a commercial auto-apply browser extension), and **Job-Hunter** (an open-source local application bot).[^28][^29] Five evaluation criteria aligned with the core problems were assessed: (1) local data privacy, (2) resilience to layout changes, (3) semantic match scoring, (4) tailored cover letter generation, and (5) universal extensibility across sites. The complete scoring matrix (Table A.5.1) is placed in Appendix 5; Table 1.4 summarizes the key findings.

<div align="right">Table 1.4</div>
<div align="center"><strong>Summary of competitive analog capabilities</strong></div>

| Criterion | Sonara AI | LazyApply | Job-Hunter | AutoOffer (Target) |
| :--- | :--- | :--- | :--- | :--- |
| Local data privacy | No (cloud profile) | No (vendor server) | Yes (local execution) | Yes (local IndexedDB + AES-GCM) |
| Layout resilience | Moderate | Low (breaks on DOM edits) | Low (hardcoded scripts) | High (central registry + heuristics) |
| Semantic matching | Yes (cloud) | No (title filter) | No (keyword/none) | Yes (backend RAG / client LLM / cosine) |
| Tailored letter | Unconfirmed[^28] | Yes (AI letters) | No (static templates) | Yes (templated + editable drafts) |
| Extensibility | Low (partner boards) | Moderate (fixed list) | Low (hardcoded sites) | Moderate (permission whitelist + manual save) |

*Source:* Author's benchmarking; full scored matrix (max 5 points) in Appendix 5, Table A.5.1.

Benchmarking revealed a clear market gap: cloud tools automate matching and letters at the expense of centralizing sensitive resumes and credentials, whereas open-source local scripts preserve privacy but break whenever job boards alter markup. None of the evaluated analogs combines local encrypted storage, centrally curated declarative selectors with heuristic fallback, and semantic AI tailoring. At the same time, existing commercial products remain more mature across supported partner boards, whereas AutoOffer prioritizes legal compliance via its permission whitelist and manual capture model.

## 1.4. Chapter summary and requirements traceability

The analytical investigation confirmed four core problems driving the system specification: excessive manual effort (P1), brittle page-scraping logic (P2), time-consuming fit evaluation and letter drafting (P3), and server-side privacy exposure in competing tools (P4). Table 1.5 maps each problem to a system capability, requirement epic, and target KPI.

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

**Vision.** AutoOffer is a privacy-first employment automation ecosystem that relieves active job seekers from repetitive vacancy hunting, qualification assessment, and form entry. By combining a Chromium extension, a responsive PWA dashboard, a lightweight registry backend, and client-controlled AI workflows, it delivers tailored applications rapidly while keeping personal career data on the user's device.

Five business goals guide the specification: **G1** accelerate the application cycle; **G2** protect candidate privacy by keeping personal records and credentials strictly local; **G3** preserve extraction resilience across site redesigns via dynamic selector distribution; **G4** improve application quality through semantic matching and tailored cover letters; and **G5** provide market visibility via aggregated skill demand analytics. Table 2.1 defines the four primary KPIs.

<div align="right">Table 2.1</div>
<div align="center"><strong>Key performance indicators and measurement baselines</strong></div>

| KPI | Indicator | Baseline | Target | Verification Method |
| :--- | :--- | :--- | :--- | :--- |
| KPI 1 | Median time from opening a vacancy to submitting (ready resume, AI letter) | 5 min 19 s (15 timed manual trials: Indeed 10, ZipRecruiter 3, WWR 2) | ≥ 80% reduction (≤ 64 s in semi-automated mode) | Timed trials of ≥ 15 applications on the same boards |
| KPI 2 | Share of personal attributes kept on the client device | 0% (cloud auto-apply tools) | 100% local; zero PII on backend beyond random UUID | Network traffic capture & PostgreSQL DB audit |
| KPI 3 | Selector propagation latency after a markup update | Hours to days (store review)[^16] | ≤ 10 min via registry sync | Controlled selector publish & client sync timing |
| KPI 4 | Correlation between automated match score and expert rating | r = 0 (manual process; keyword baseline computed) | Pearson/Spearman r ≥ 0.70 | Blinded comparison across labeled resume–vacancy pairs |

*Source:* Compiled by the author.

The KPI 1 baseline (median 5 min 19 s, range 3 min 52 s to 7 min 35 s) measures the exact interval from opening a vacancy to submission using a prepared resume and external AI cover-letter generation, isolating form-handling and review latency from broader search time.

## 2.2. Stakeholders and user personas

Eight stakeholder groups shape the system: active job seekers, passive market monitors, target job boards, AI API providers, browser vendors, the registry administrator, the developer, and community contributors (full register in Appendix 5, Table A.5.2). Two personas anchor functional priorities:
- **Anna (23, Junior Frontend Developer):** Applies across multiple boards, struggles with retyping links and education, and needs match scores, tailored cover letters, and skill hotwords to focus her learning.
- **Mikhail (35, Senior Backend Specialist):** Maintains multiple resume variants (architecture, cloud, management), refuses to upload CVs or logins to third-party servers, and requires semi-automated confirmation before any submission.

## 2.3. Scope, assumptions, and constraints

The project scope covers the Chromium MV3 extension, the central selector/whitelist/vacancy registry backend, sanitization and deduplication, the offline-capable responsive PWA, semantic AI workflows, containerized deployment, and initial heuristic extraction testing on an uncatalogued board (`work.ua`). Explicitly out of scope are central storage of candidate profiles/resumes/credentials, autonomous captcha bypassing, native iOS/Android binaries, server-side user accounts, billing, server-side cross-device profile sync, and automated scraping of boards without granted written permission. Key constraints include single-developer academic delivery within the 2026/27 cycle, strict separation of personal vs. public data, and Chromium Manifest V3 restrictions forbidding remote code execution.

## 2.4. Solution concept and architectural alternatives

AutoOffer adopts a **decentralized execution with centralized configuration** model (Image 2.1). The browser extension executes inside the user's authenticated browser session, checks the backend whitelist before any automated collection, applies cached selectors or local heuristics, fills forms from local storage, and transmits only public vacancy records (or `url_only` references). The PWA manages profiles, resumes, applications, and analytics in local IndexedDB.[^19] The backend distributes approved selectors, enforces storage policies, sanitizes descriptions, and runs analytical pipelines, while AI inference executes either via the server orchestrator (with sanitized text) or directly from the client.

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

Three architectural alternatives were evaluated against privacy, modifiability, and availability[^22] (Table 2.2): a centralized cloud scraper (A1), a standalone desktop app (A2), and the selected Extension + PWA + lightweight registry server (A3). A1 was rejected because holding user logins server-side violates G2 and triggers IP blocking; A2 was rejected due to poor mobile access and browser session friction; A3 isolates credentials inside the browser while enabling instant declarative selector updates.

<div align="right">Table 2.2</div>
<div align="center"><strong>Evaluation of architectural alternatives</strong></div>

| Alternative | Strengths | Weaknesses | Decision |
| :--- | :--- | :--- | :--- |
| A1. Centralized cloud scraper | 24/7 scheduled runs; no extension install | Server-side credential liability; anti-bot IP bans | Rejected |
| A2. Standalone desktop app | Full OS control; no store review | Detached from browser sessions; poor mobile UX | Rejected |
| A3. Extension + PWA + registry API | Zero server PII; native auth; mobile PWA; data-only selector updates | Requires Chromium extension install | Accepted |

*Source:* Compiled by the author.

## 2.5. Functional requirements

Functional requirements are decomposed into 9 epics and 33 user stories prioritized via MoSCoW (22 *Must*, 7 *Should*, 4 *Could*; Table 2.3). The complete backlog with all 33 stories appears in Appendix 2; Table 2.4 presents the acceptance criteria for key *Must* stories governing compliance, security, and core automation.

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

As an initial proof of principle during BA prototyping, the heuristic extractor was tested on one uncatalogued regional board (`work.ua`), capturing 93 complete vacancies into the prototype PWA hub. Because the final specification restricts automated background collection strictly to whitelisted boards with written permission, uncatalogued boards in production operate exclusively through the manual Save Vacancy button (US 1.5).

## 2.6. Use case scenarios

Two primary operational scenarios govern user interaction (sequence flow in Appendix 3, Image A.3.3):
- **Use Case 1 (Background Vacancy Extraction):** The user starts automation; the extension verifies `permission_status = 'granted'` via the registry, opens a background tab, executes search queries using cached selectors (or local heuristics if absent), paginates up to the configured limit with 1.5–3.5 s randomized delays, extracts details, saves locally, and syncs sanitized public data if Private Use Only is disabled. Unpermitted boards are skipped with a prompt to use Save Vacancy.
- **Use Case 2 (Semi-Automated Submission with AI Assistance):** From the PWA, the user opens Review & Apply, selects a resume variant, runs semantic matching and CV/cover-letter tailoring, reviews diffs and edits, triggers extension autofill, resolves any captcha or highlighted unmapped field if prompted, and confirms submission, recording the `Applied` status locally.

## 2.7. Non-functional, regulatory, and risk summary

Six measurable NFRs based on ISO/IEC 25010:2023[^26] constrain quality: DOM card extraction under 800 ms (NFR 1), selector registry response `p95 < 200 ms` (NFR 2), 100% client-side personal data isolation (NFR 3), 99.5% registry uptime (NFR 4), responsive usability from 360 px to 3840 px (NFR 5), and ≥ 80% heuristic extraction accuracy across unmapped whitelisted listing pages (NFR 6). Full definitions are provided in Appendix 5, Table A.5.3.

**Regulatory and legal compliance.** Under GDPR Art. 25 and Art. 5,[^4] keeping candidate profiles, resumes, and encrypted secrets in IndexedDB minimizes central processing to pseudonymous device UUIDs, server logs, and sanitized public postings. Transient server-side removal of recruiter emails, phones, and names operates under Art. 6(1)(f) legitimate interest, supplemented by an anonymous Art. 17 removal-request queue. A review of Indeed, ZipRecruiter, and We Work Remotely terms of service in November 2026 confirmed prohibitions against unauthorized automated scraping;[^30][^31][^32] combined with EU Database Directive 96/9/EC Art. 7 and *Ryanair v PR Aviation*,[^9][^10] this mandated the permission whitelist and `url_only` storage policy for unpermitted platforms, plus a Private Use Only switch blocking all vacancy uploads. Accessibility targets WCAG 2.1 Level AA (`>= 4.5:1` contrast, keyboard navigation, semantic roles).[^20]

**Risk summary.** Seven project risks (R1–R7; Appendix 5, Table A.5.4) were identified, with the highest exposure in layout redesigns breaking selectors (R1) and board terms restricting automated access (R7). R1 is mitigated by central selector updates, local rollback, and heuristic/AI repair; R7 is mitigated by the mandatory whitelist check, manual-only capture on non-whitelisted sites, `url_only` central persistence, and Private Use Only mode.

**Summary.** Chapter 2 established a complete, goal-traceable requirements baseline (9 epics, 33 stories, 6 NFRs, 4 KPIs, compliance controls, and 7 risks), directly governing the technical implementation in Chapter 3.

---page-break---

# 3. TECHNICAL IMPLEMENTATION

## 3.1. Overall system architecture and technology stack

AutoOffer is implemented as a modular four-tier distributed system (Image 3.1): (1) a Chromium Manifest V3 extension (`src/client/extension`) responsible for DOM scraping, multi-frame form probing, and autofill; (2) an offline-capable Vue 3 PWA (`src/client/pwa`) managing candidate state, document extraction/rebuilding, and analytics; (3) a Spring Boot 4.1.2 (Java 26) REST & ETL backend (`src/server/AutoOffer`) enforcing privacy and whitelist invariants; and (4) a polyglot persistence and observability infrastructure running in Docker Compose. Table 3.1 lists the implemented technology stack.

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

**Context.** The backend must enforce GDPR Art. 25 privacy isolation, Directive 96/9/EC `url_only` vs. `full` storage policies, admin moderation of selectors, skill analytics, and automated quality gates within a low-RAM server footprint.

**Decision.** We built a layered Spring Boot 4.1.2 (Java 26) service using thin REST controllers, service interfaces (`VacancyService`, `RegistryService`, `DictionaryService`, `SelectorService`, `RemovalRequestService`, `AdminModerationService`, `DeviceAuthService`), Hibernate JPA (`ddl-auto: validate`) for entities and views, and parameterized `NamedParameterJdbcTemplate` calls for PL/pgSQL functions. Dual stateless filters authenticate devices via `X-Device-Id` + HMAC-SHA-256 tokens (`DeviceTokenAuthFilter`) and administrators via HS256 JWTs (`AdminJwtFilter`). Read endpoints are cached in Redis (`CacheConfig`) with explicit TTLs and `@CacheEvict` on mutations. `GlobalExceptionHandler` maps validation, guardrail, rate-limit, and PostgreSQL SQLSTATE errors into unified `ErrorResponseBody` payloads without leaking internal SQL messages, while `CorrelationIdFilter` propagates `X-Request-Id` into MDC logs and ClickHouse HTTP headers.

**Alternatives considered.** Splitting into four Spring Boot microservices over RabbitMQ was deferred because multiple JVMs and brokers would quadruple idle memory overhead beyond the host RAM budget. Node.js/Fastify was rejected due to weaker compile-time contracts and lack of integrated Liquibase/JPA validation.

**Consequences.** Database triggers, column-level grants, and server-side PII sanitization (`VacancyServiceImpl.sanitizePersonalNames` + SQL `sanitize_description`) enforce compliance even against malformed API calls. A subsequent security hardening pass sanitized ClickHouse filter inputs, tightened selector XSS regexes and nesting bounds, added HTTP security headers (`nosniff`, `DENY`, `no-referrer`, strict CSP), and restricted `/actuator/prometheus` to administrators or internal Docker networks. The main compromise is single-process deployment rather than independent microservice scaling.

## 3.3. Front-end architecture

**Context.** The initial PWA prototype relied on imperative DOM manipulation without routing, centralized HTTP error recovery, or automated testing, making multi-screen workflows (vacancies, review & apply, profile variants, jobs, selectors, AI audit history, and admin moderation) difficult to maintain.

**Decision.** We implemented a Vue 3 SPA (`src/client/pwa`) with Pinia (`useAppStore`), lazy-loaded hash routes (`src/router/index.js` covering `/vacancies`, `/vacancies/:vacancyId`, `/apply/:vacancyId?`, `/applications`, `/jobs`, `/platforms`, `/ai-history`, `/profile`, `/settings`, and `/admin`), modular directories (`components/`, `pages/`, `services/`, `composables/`, `stores/`, `models/`, `utils/`, `styles/`), and JSDoc `@typedef` contracts (`src/models/types.js`). Network requests route through `httpClient.js`, which maps HTTP `4xx`/`5xx` and timeouts into `ToastContainer.vue` alerts, backed by `ErrorBoundary.vue` (`onErrorCaptured` + `unhandledrejection`). A Vite `writeBundle` plugin injects every compiled JS/CSS chunk into `dist/sw.js` so offline reloads succeed immediately after a first visit.

**Alternatives considered.** Retaining vanilla JS Web Components failed SPA maintainability and testability criteria. Rewriting the shared extension database and AI modules in React or Angular was rejected because Vue 3 SFCs directly reuse the extension's ES modules without duplicating IndexedDB validation and crypto logic.

**Consequences.** Code splitting and local `pdfjs-dist` / `mammoth` parsing keep initial loads fast while handling binary documents entirely in the browser. A trade-off is that static typing currently relies on JSDoc + `jsconfig.json` rather than strict TypeScript (`vue-tsc`) compilation.

## 3.4. Adaptive user interface

**Context.** Job seekers inspect vacancies and update application statuses on smartphones and foldables, manage cover letters on tablets, and configure automation batches on desktop and ultrawide monitors. Every interactive screen must remain legible, keyboard-accessible (WCAG 2.1 AA), and free of horizontal overflow.

**Decision.** We designed a responsive CSS custom property architecture (`src/client/pwa/src/styles/main.css`) paired with reactive viewport detection (`useDeviceInfo.js`, setting `data-device`, `data-orientation`, and `data-touch` attributes). Multi-column grids collapse smoothly (`3 columns` -> `2` at `<= 980 px` -> `1` at `<= 680 px`, down to `240 px` smartwatch and `280 px` foldable breakpoints, while widening up to `4K`). Below `768 px`, `.applications-table` transforms into card rows via `data-label` attributes. On mobile (`<= 680 px`), navigation docks to a bottom tab bar with SVG icons and hides automatically via `visualViewport` detection (`ao-keyboard-open`) when soft keyboards appear. Coarse-pointer media queries enforce `>= 44 px` touch targets across buttons, inputs, checkboxes, and modal close controls, while `SettingsPage.vue` exposes dark/light themes, `100%`/`110%`/`120%` text scaling, and layout density toggles.

**Alternatives considered.** Maintaining separate mobile templates would duplicate business logic; adopting a heavy UI kit like Vuetify would bloat the offline bundle and override custom tokens.

**Consequences.** Automated Playwright tests verify zero horizontal overflow and `>= 44 px` touch ergonomics across 9 viewports (`240 px` to `3840 px`), and Lighthouse audits confirm 100 Accessibility and Performance scores. The main trade-off is maintaining responsive `data-label` CSS rules for complex tables. Image 3.2 demonstrates the rendered adaptive layout across desktop, tablet, and mobile viewports.

<!-- SCREENSHOTS:adaptive-ui -->

<div align="center">Image 3.2. Rendered adaptive UI across desktop (1280 px), tablet (768 px), and mobile (360 px) viewports</div>

## 3.5. Polyglot databases (OLTP, OLAP, and client NoSQL)

**Context.** AutoOffer must simultaneously guarantee zero personal data on the server, transactional integrity for the selector/vacancy registry, and fast analytical aggregations over market skills without locking operational writes.

**Decision.** We separated persistence across three database engines (Image 3.3):
1. **PostgreSQL 16 (`pgvector/pgvector:pg16`, OLTP & RAG):** Managed by Liquibase (`01__schema.sql` through `V7`), storing 3NF reference dictionaries, deduplicated vacancies (`vacancies_single_location` CHECK ensuring at most one of `region_id`/`country_id`/`city_id`), versioned selectors, GDPR removal tickets, and Markdown RAG chunks (`vector(1536)` + generated `tsvector`). `03__roles.sql` enforces column-level least privilege across `app_read`, `app_write`, and `app_admin`, while `01-init-roles.sh` separates `DB_MIGRATOR_USER` from the non-superuser runtime user.
2. **ClickHouse 24.8 (OLAP):** Organized into `raw_vacancies` (`MergeTree`), `stg_vacancies` (`ReplacingMergeTree(updated_at)` with EUR currency normalization and `is_quality_ok` flag), and `dm_skill_demand` (`SummingMergeTree`) fed by `mv_stg_to_skill_demand` and queried via `v_top_skills_by_position` (`dense_rank()`). `VacancyEtlService` executes incremental watermark syncs every 10 minutes.
3. **IndexedDB via Dexie.js v10 (Client NoSQL):** Shared local storage holding profiles, resume/cover-letter variants, binary attachments, match results, application states, AutoApply queues, URL blacklists, form maps, and custom answers. `validation.js` enforces field, enum, and cross-field rules on every write, while `crypto.js` encrypts device tokens, platform credentials, and AI API keys using a non-extractable Web Crypto `AES-GCM-256` `CryptoKey`.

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

**Alternatives considered.** Storing resumes in centralized PostgreSQL violated G2; computing heavy `ARRAY JOIN` skill rankings directly in PostgreSQL risked OLTP lock contention; omitting ClickHouse would lose columnar compression and window analytics isolation.

**Consequences.** Legal `url_only` vs. `full` rules and PII scrubbing are enforced declaratively inside the database (`upsert_vacancy` + `trg_vacancies_storage_policy`), and Testcontainers integration tests verify column grants (`42501` denial for unauthorized columns). Compromises include higher operational complexity across three DBMSs and the need to trigger `rebuildSkillDemandMart()` when OLTP updates occur so `SummingMergeTree` does not double-count revised postings.

## 3.6. API documentation

**Context.** Multiple consumers—the extension, the PWA, and administrators—depend on unambiguous contracts distinguishing public endpoints, dual-header device auth (`X-Device-Id` + Bearer token), and admin JWT auth.

**Decision.** We adopted a code-aligned OpenAPI 3.1.0 specification (`docs/api/openapi.yaml`) paired with a modular documentation hub under `docs/api/` (`/guides`, `/reference`, `/examples/autooffer.http`, `/schemas`, `CHANGELOG.md`). Springdoc annotations and `OpenApiConfiguration` expose Swagger UI in `local` mode (disabled in `prod`), while `.github/workflows/ci-cd.yml` runs `@redocly/cli lint` against `redocly.yaml` and builds a static `redoc.html` artifact on every push and pull request. Image 3.4 illustrates the unified request lifecycle and error contract.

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

**Alternatives considered.** Relying solely on runtime Swagger UI lacks onboarding tutorials, architecture diagrams, and offline validation; external SaaS platforms introduce paywalls and drift from Git.

**Consequences.** Every endpoint is version-controlled, linted in CI, and mockable locally via Stoplight Prism. A remaining limitation is that `redoc.html` is currently published as a CI artifact rather than hosted on a dedicated GitHub Pages subpath alongside the PWA, and consumer-driven Pact tests are not yet configured.

## 3.7. Containerization and CI/CD

**Context.** Running the 9-service backend stack locally and on production servers requires reproducible startup, non-root execution, network segmentation, zero baked secrets, and strict memory efficiency to avoid OOM kills inside constrained containers.

**Decision.** We built a multi-stage `Dockerfile` on `alpine:3.21` paired with a reusable custom `jlink` Java 26 JRE (`Dockerfile.base`) and Spring Boot layered extraction (`-Djarmode=tools`). Non-root execution (`USER 1001:1001`), SerialGC tuning (`-XX:MaxRAMPercentage=40.0 -XX:+UseSerialGC -Xss256k`), BuildKit Gradle cache mounts, and a comprehensive `.dockerignore` cut the backend image by **56.7% from 668 MB to 289 MB**. `docker-compose.yml` isolates services across three networks (`db-internal` and `monitoring-internal` marked `internal: true`, plus `app-public` exposing `:8080` and `:3000`; Image 3.5) with healthchecks and CPU/RAM limits on all 9 containers. Environment overlays support local dev (`docker-compose.override.yml` with JDWP `:5005`), isolated testing (`docker-compose.test.yml`), full production (`docker-compose.prod.yml` using `/run/secrets/*`), and a lightweight 2-container `docker-compose.prod-lite.yml` (`postgres` + `app`, booting in 27.67 s with 344.63 MiB total RAM). GitHub Actions (`ci-cd.yml`) runs Checkstyle, JUnit + Testcontainers, the 80% JaCoCo gate, Redocly lint, Trivy filesystem and image scans, GHCR push, and SSH deployment.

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

**Alternatives considered.** Standard Ubuntu Temurin JRE images consumed 668 MB and idled at 93.66% RAM (359.6 MiB / 384 MiB); Google Distroless lacked a built-in shell/BusyBox `wget`, which would have forced spawning a second JVM for healthchecks.

**Consequences.** All 9 full-stack containers (and 2/2 `prod-lite` containers) pass automated healthchecks cleanly. Limitations include maintaining the explicit `jlink --add-modules` list when adding JDK-dependent libraries and using a placeholder webhook in `alertmanager.yml`.

## 3.8. AI assistant and domain orchestration

**Context.** Candidates need semantic matching, CV tailoring with measurable fidelity, cover letter drafting, and DOM selector repair while preserving strict GDPR control—including an option to avoid the AutoOffer backend server completely.

**Decision.** Instead of an unconstrained chatbot, we built a **task-oriented AI orchestrator** (`AutoOffer.ai.*`) running on Java 26 Virtual Threads with SSE progress streaming (`preprocessing`, `tools_and_rag`, `generating`; Image 3.6). Requests pass through `AiRateLimiter` (Redis/local 20 req/min), `AiInputGuardrail` (length caps, prompt-injection blocking, PII redaction), and `AiPreprocessingService` (EN/RU/LT language detection, intent classification, tech typo normalization). `AiContextService` manages session turns, rolling compression (`>= 6` turns), and `ai_call_history`. `AiToolRegistry` invokes 5 domain tools across PostgreSQL, ClickHouse, and `pgvector` RAG (`MarkdownKbIngestionService` indexing 100 built-in `.md` guides). `ModelRouter` routes triage/compression to `fastModel` (`gpt-4o-mini` / flash) and reasoning tasks to `primaryModel` (`gpt-4o` / pro) with automatic failover to `fallbackProvider` (e.g., Ollama `llama3.2`), while `AiPostprocessingService` validates JSON, checks CV grounding against the original resume, and filters unsafe selectors. Client-side `pdfjs-dist`, `mammoth`, `textDiff.js`, and `documentTemplates.js` handle binary parsing, exact similarity/drift diffing, and PDF/Word/Markdown rebuilding locally, while image vision inputs remain strictly client-side (`aiClient.js`).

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

**Alternatives considered.** A free-form `/chat` endpoint produced weaker structure for CV diffs and selector verification; uploading raw PDFs to the backend violated local privacy guarantees.

**Consequences.** Users can audit every AI call (model, prompt, citations, tokens, cost, feedback) in `/ai-history` or switch off backend AI in one click. When an embedding API key is absent, RAG degrades gracefully to PostgreSQL `tsvector` lexical ranking.

## 3.9. Deployment, verification, and section summary

Production rollouts run via `.github/workflows/ci-cd.yml` (pushing verified GHCR images and deploying via SSH + Compose secrets with `/actuator/health/readiness` verification) and `.github/workflows/static.yml` (building and deploying `src/client/pwa/dist` to GitHub Pages). Live PostgreSQL grant audits (`audit_grants.sql`) and ClickHouse row counts confirm end-to-end persistence and isolation.

**Summary.** Chapter 3 detailed the full engineering implementation of AutoOffer across its client extension, Vue 3 adaptive PWA, Spring Boot 4 backend, polyglot OLTP/OLAP/NoSQL storage, OpenAPI 3.1.0 documentation, Alpine `jlink` container stack, and dual-path AI orchestrator.

---page-break---

# 4. RETROSPECTIVE

All 22 *Must* user stories across Epics E1–E9, as well as the *Should* and *Could* stories for skills analytics (E6), JSON backup/export (US 7.3), Private Use Only mode (US 7.4), installable PWA Service Worker caching (US 8.2), captcha pause/resume (US 3.5), PDF/Word export (US 3.6), and community selector sharing (US 2.3), were implemented in the repository. Beyond the initial BA scope, the finished system also includes multi-step dry-run form probing (`vacancy_form_maps`), reusable `custom_answers`, queued AutoApply batch execution (`autoapply_jobs`), an exact URL blacklist, a moderation Admin Console (`/admin`), and a full RAG-enabled AI Task Orchestrator with `/ai-history`.

Automated engineering verification achieved strong quantitative results:
- **Backend quality & tests:** `./gradlew check` passes Checkstyle (`maxWarnings = 0`) and achieves **88.73% LINE** (606/683) and **72.07% BRANCH** (129/179) JaCoCo coverage across unit tests, MockMvc security/controller suites, concurrency benchmarks (12 simultaneous virtual-thread requests under 10 s), RAG retrieval benchmarks (Precision@3 and Recall@3 >= 0.80), and real `pgvector/pg16` Testcontainers tests verifying Liquibase migrations and column-level RBAC.
- **Containerization:** Custom Alpine `jlink` layering reduced the backend image from 668 MB to **289 MB** (-56.7%), with `prod-lite` booting in **27.67 s** using **344.63 MiB** total RAM (-54.0%) and 9/9 full-stack containers passing healthchecks.
- **Frontend & Adaptive UI:** Vitest unit/integration suites pass across components, stores, and live backend endpoints; Playwright verifies zero horizontal overflow across 9 viewports (`240 px` to `3840 px`), modal ergonomics on small screens, `>= 44 px` touch targets, and immediate offline Service Worker reloads; and Lighthouse reached **100 Performance**, **100 Accessibility**, **100 Best Practices**, and **91 SEO**.
- **Security hardening:** Following internal code review, additional fixes were applied to mask SQL constraint messages in `GlobalExceptionHandler`, sanitize ClickHouse filter strings in `AiToolRegistry`, expand XSS/CSS/XPath validation in `SelectorServiceImpl`, `AiPostprocessingService`, and `validation.js`, restrict `/actuator/prometheus` to admin or internal networks, enforce security headers, remove default wildcard CORS and Grafana password fallbacks, and precache all Vite chunks in `sw.js`.

Several items remain **partially fulfilled or reflect deliberate technical compromises**:
1. **KPI 1–4 live human trials:** While automated unit, integration, security, and concurrency benchmarks were completed, formal 15-application semi-automated timing trials (KPI 1), 10-minute live propagation timing (KPI 3), and 40-pair blinded expert correlation scoring (KPI 4) require live user trials on external boards after permission grants and remain a pending evaluation activity.
2. **Monolithic backend vs. microservices:** The backend runs as a single Spring Boot application without RabbitMQ/Kafka in order to stay within low host memory limits; extracting separate services remains future work.
3. **ClickHouse mart reconciliation & `DB_APP_USER` role:** Updating existing OLTP vacancies requires calling `/api/admin/etl/rebuild-mart` to prevent `SummingMergeTree` double-counting, and `DB_APP_USER` inherits `app_admin` rather than splitting separate read/write/admin connection pools.
4. **Placeholder alerting & optional embeddings:** `alertmanager.yml` targets a placeholder local webhook until Slack/Telegram/SMTP credentials are configured, and `pgvector` chunk embeddings remain `NULL` (falling back to `tsvector`) unless `LLM_API_KEY` is supplied.
5. **Client JSDoc vs. TypeScript:** Client modules use JSDoc `@typedef` contracts instead of compile-time `.ts` / `vue-tsc` checking to share code directly with the vanilla MV3 extension.

**Lessons learned.** Separating personal state into client IndexedDB simplified GDPR compliance dramatically, but required strict synchronization discipline across extension background scripts, PWA Pinia stores, and database hooks. Implementing column-level PostgreSQL privileges caught subtle ORM `UPDATE` mismatches early when verified through Testcontainers rather than H2 alone.

**Summary.** AutoOffer delivers a verified, privacy-preserving job automation platform while transparently documenting remaining live-trial validations and architectural trade-offs.

---page-break---

# CONCLUSION

This bachelor project specified, designed, implemented, and verified the AutoOffer information system in accordance with the five objectives established in the introduction:

1. **Process, legal, and competitive analysis:** Analysis of 2026 job-seeker surveys established the high time cost of manual applications (44 minutes average total effort; 5 min 19 s median measured form-handling baseline) and showed that commercial cloud tools trade candidate privacy for convenience while local scripts break on DOM changes. Reviewing Indeed, ZipRecruiter, and We Work Remotely terms together with GDPR and Directive 96/9/EC established the mandatory permission-whitelist and `url_only` storage boundaries.
2. **Decentralized system architecture:** A four-tier architecture combining a Chromium MV3 extension, a Vue 3 PWA, a Spring Boot 4 backend, and polyglot storage (PostgreSQL 16 + pgvector, ClickHouse 24.8, Redis 7.4, and IndexedDB) cleanly separates client-encrypted personal data from public registry and analytical workloads.
3. **Requirements specification:** Nine epics, 33 MoSCoW-prioritized user stories, testable acceptance criteria, six ISO/IEC 25010:2023 non-functional requirements, compliance rules, and seven mitigated project risks provide complete traceability from user pain points to software artifacts.
4. **Full-stack implementation:** All core client, server, database, documentation, containerization, and AI modules were implemented—including AES-GCM-256 local encryption, local PDF/DOCX parsing and template rebuilding, dry-run multi-step form probing, ClickHouse ETL pipelines, OpenAPI 3.1.0 contracts, 289 MB Alpine `jlink` containers, and dual-path AI task orchestration with 100 Markdown RAG guides and prompt-injection defenses.
5. **Verification and evaluation:** Automated verification demonstrated 88.73% backend line coverage (including real `pgvector/pg16` Testcontainers role/grant tests), zero horizontal overflow across 240–3840 px viewports with offline Service Worker precaching, 100 Lighthouse Accessibility/Performance scores, 56.7% container image reduction, and sub-10s handling of 12 concurrent virtual-thread AI requests, while identifying live KPI human trials, microservice decomposition, and Alertmanager receiver wiring as future enhancements.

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
1. Open the AutoOffer Chrome extension (`src/client/extension/dist`) via `chrome://extensions` (Developer Mode -> Load unpacked) or install from Chrome Web Store.
2. Open the extension popup to view your Extension ID and open the PWA Dashboard (`https://kazuki-stud.github.io/AutoOffer/`).
3. The PWA automatically pairs via the `AUTOOFFER_EXTENSION_AVAILABLE` window bridge; if pairing manually, copy the 32-character Extension ID from the popup into **Settings -> Chrome Extension ID**.

### 2. Managing Profiles, Resumes, and Privacy Settings
1. Navigate to **Profile** to create one or more candidate profiles (e.g., Backend vs. Full-Stack), set target roles/locations/keywords, and attach `.pdf`, `.docx`, `.txt`, or `.md` resume variants. Text is extracted locally in the browser using `pdfjs-dist` and `mammoth`.
2. In **Settings**, choose **Use AutoOffer Backend AI Orchestrator** (uses server-managed keys, Markdown RAG, and ClickHouse tools with sanitized text) or disable it / turn on **Private use only** to keep all AI requests on your own client API key, local Ollama instance, or offline cosine similarity.
3. Configure response formality, length, technical level, and language under **Display & Accessibility Preferences** and **AI Assistant Configuration**, and export/import full JSON backups locally (excluding encrypted device keys).

### 3. Collecting Vacancies and Running AutoApply
1. On **Jobs** or in the extension popup, configure search websites, roles, and page limits. Unpermitted job boards are skipped during background automation; on any open posting tab, click **Save Current Vacancy** to save it locally.
2. On **Vacancies**, filter by work format, level, skills (`+` include, `-` exclude, `|` OR), salary, and status; bulk-delete unwanted URLs into the exact-match blacklist; or click **Probe Forms** to inspect multi-step application forms without submitting.
3. Click **Review & Apply** on any vacancy to run the deterministic local analyzer, AI match scorer, CV tailoring with line-by-line similarity/drift diff, cover-letter generator, local PDF/`.doc`/`.md` document rebuilder, and semi-automated form autofill.
4. Track every submission in **Applications**, audit all AI calls and submit feedback in **History** (`/ai-history`), and review platform whitelists, selector queues, and GDPR Art. 17 removals in **Admin** (`/admin`).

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
