import { describe, expect, it } from 'vitest';
import { extractTextFromFile } from '../src/services/documentExtractor.js';
import {
    mergeTailoredResumeStructure,
    parseCoverLetterStructure,
    parseResumeStructure,
    removeBulletFromJobAndSyncSkills,
} from '../src/services/documentStructure.js';
import {
    buildCoverLetterHtml,
    buildResumeHtml,
    buildResumeMarkdown,
    evaluateResumeLayout,
    LETTER_TEMPLATES,
    RESUME_TEMPLATES,
} from '../src/services/documentTemplates.js';
import { buildTailoredResumeFile } from '../src/services/resumeExport.js';
import { sanitizeTextForAi, supportsClientVisionModel } from '../../extension/aiClient.js';

describe('Phase 4: Local Document Extraction, Multi-Templates & Client Vision Gating', () => {
    it('extracts plain text locally from .txt and .md files without network calls', async () => {
        const txtFile = {
            name: 'resume.txt',
            type: 'text/plain',
            text: async () => '  Senior Backend Developer\nJava, PostgreSQL, Docker  ',
        };
        const res = await extractTextFromFile(txtFile);
        expect(res.method).toBe('plain');
        expect(res.text).toContain('Senior Backend Developer');
    });

    it('rebuilds resumes and cover letters locally across multiple templates', () => {
        expect(RESUME_TEMPLATES.length).toBeGreaterThanOrEqual(3);
        expect(LETTER_TEMPLATES.length).toBeGreaterThanOrEqual(3);

        const payload = {
            profile: {
                first_name: 'Ada',
                last_name: 'Lovelace',
                email: 'ada@example.com',
                location: 'London',
            },
            resume: {
                title: 'Principal Engineer',
                summary: 'Built distributed systems.',
                plain_text: 'Led PostgreSQL & Spring Boot migrations.',
                skills: ['Java', 'PostgreSQL'],
            },
        };

        const modernHtml = buildResumeHtml({ ...payload, templateId: 'modern_technical' });
        expect(modernHtml).toContain('Ada Lovelace');
        expect(modernHtml).toContain('skill-badge');

        const execHtml = buildResumeHtml({ ...payload, templateId: 'compact_executive' });
        expect(execHtml).toContain('Arial');

        const md = buildResumeMarkdown(payload);
        expect(md).toContain('# Ada Lovelace');
        expect(md).toContain('## Skills');

        const letterHtml = buildCoverLetterHtml({
            profile: payload.profile,
            vacancyTitle: 'Backend Lead',
            companyName: 'Acme',
            bodyText: 'Dear Team,\n\nSincerely,\n[Your Name]',
            templateId: 'concise_startup',
        });
        expect(letterHtml).toContain('Re: Backend Lead · Acme');
        expect(letterHtml).toContain('Ada Lovelace');
    });

    it('gates client-side image vision strictly to compatible client models', () => {
        expect(supportsClientVisionModel({ provider_name: 'local_cosine', model_name: 'local-cosine' })).toBe(false);
        expect(supportsClientVisionModel({ provider_name: 'openai', model_name: 'gpt-4o-mini' })).toBe(true);
        expect(supportsClientVisionModel({ provider_name: 'gemini', model_name: 'gemini-2.5-flash' })).toBe(true);
        expect(supportsClientVisionModel({ provider_name: 'local', model_name: 'llava:13b' })).toBe(true);
    });

    it('sanitizes header names without corrupting words like testing and parses/merges structured resumes', () => {
        const rawCv = [
            'Jordan Vance Software Engineer',
            'candidate@example.com +1 555 010 9999',
            'SKILLS',
            'Languages: Java, C#, Python.',
            'SUMMARY',
            'Java Backend Developer, Acme Platform March 2026 – Jul 2026',
            'Built web services.',
            '• Automated testing with JUnit.',
            'Stack: Java, Spring Boot',
            'EDUCATION',
            'State University - Computer Science, 2027',
        ].join('\n');

        const sanitized = sanitizeTextForAi(rawCv, { first_name: 'Test', last_name: 'Test' });
        expect(sanitized).toContain('[name redacted]');
        expect(sanitized).not.toContain('Jordan Vance');
        expect(sanitized).toContain('Automated testing with JUnit');
        expect(sanitized).not.toContain('[redacted]ing');

        const parsed = parseResumeStructure(sanitized);
        expect(parsed.experience).toHaveLength(1);
        expect(parsed.experience[0].dateRange).toContain('2026');
        expect(parsed.missingSections.map((m) => m.key)).toContain('summary');

        const merged = mergeTailoredResumeStructure(parsed, {
            tailored_summary: 'Backend Developer with 3+ years of experience.',
            added_bullets: ['Optimized PostgreSQL indexing for batch jobs.'],
        }, null, { requestedAddedSkills: ['Docker'] });
        expect(merged.structured.summary).toContain('Backend Developer');
        expect(merged.structured.experience[0].bullets).toContain('Optimized PostgreSQL indexing for batch jobs.');
        expect(merged.structured.experience[0].stack).toContain('PostgreSQL');
        expect(merged.structured.experience[0].stack).toContain('Docker');
        expect(merged.structured.skills).toContain('PostgreSQL');
        expect(merged.structured.skills).toContain('Docker');
        expect(merged.addedHighlightLines.size).toBeGreaterThanOrEqual(2);

        // Removing the Docker bullet removes Docker from job stack and skills
        const dockerBulletIdx = merged.structured.experience[0].bullets.findIndex((b) => b.includes('Docker'));
        const afterRemove = removeBulletFromJobAndSyncSkills(merged.structured, 0, dockerBulletIdx);
        expect(afterRemove.structured.experience[0].stack).not.toContain('Docker');
        expect(afterRemove.structured.skills).not.toContain('Docker');
        expect(afterRemove.removedSkills).toContain('docker');

        const html = buildResumeHtml({
            profile: { first_name: 'Test', last_name: 'User', email: 'u@example.com' },
            resume: { title: 'My Variant Title', skills: [] },
            structuredOverride: merged.structured,
            highlightAddedLines: merged.addedHighlightLines,
        });
        expect(html).toContain('class="added-line"');
        expect(html).toContain('exp-bullets');
        expect(html).not.toContain('[name redacted]');
        expect(html).not.toContain('My Variant Title');

        const clParsed = parseCoverLetterStructure('Hello, I want this job.');
        expect(clParsed.missingSections.map((s) => s.key)).toEqual(['body', 'closing']);

        const denseCv = [
            'Иван Смирнов',
            'Инженер-разработчик',
            'City • 7 900 111 2233 • @sample_handle • dev@example.com',
            'https://www.behance.net/sample_user',
            'Обо мне',
            'Опытный разработчик распределенных систем и сервисов.',
            'Опыт работы',
            'ООО Пример • Авг 2023 – По настоящее время',
            'Разработка сервисов.',
            ...Array.from({ length: 42 }, (_, idx) => `• Реализовал модуль обработки данных №${idx + 1} для повышения производительности.`),
            'Стек: Java, Spring Boot, PostgreSQL',
            'Образование',
            'Технический университет, 2021',
            'Скиллы',
            'Java, PostgreSQL, Docker',
        ].join('\n');

        const denseSanitized = sanitizeTextForAi(denseCv, null);
        expect(denseSanitized).not.toContain('7 900 111 2233');
        expect(denseSanitized).not.toContain('@sample_handle');
        expect(denseSanitized).not.toContain('behance.net');
        expect(denseSanitized).not.toContain('Иван Смирнов');

        const onePageLayout = evaluateResumeLayout({
            profile: { first_name: 'Test', last_name: 'User', email: 'u@example.com' },
            resume: { title: 'Variant Label', plain_text: denseCv, skills: [] },
            targetPages: 1,
        });
        expect(onePageLayout.summaryDropped).toBe(true);
        expect(onePageLayout.estimatedPages).toBe(1);
        expect(onePageLayout.html).not.toContain('Variant Label');
        expect(onePageLayout.html).not.toContain('Опытный разработчик распределенных систем');

        const unstructuredCv = [
            'Backend Engineer',
            'Built high-throughput APIs in Java and PostgreSQL.',
            '• Reduced P99 latency by 45% across billing services.',
            '• Operated Docker and Kubernetes clusters.',
        ].join('\n');
        const unstructParsed = parseResumeStructure(unstructuredCv);
        expect(unstructParsed.unstructured).toHaveLength(3);
        expect(unstructParsed.missingSections.map((m) => m.key)).toContain('links');
        const unstructHtml = buildResumeHtml({
            profile: { first_name: 'Test', last_name: 'User', email: 'u@example.com' },
            resume: { title: 'Unstructured', plain_text: unstructuredCv, skills: ['Java'] },
        });
        expect(unstructHtml).toContain('Experience &amp; Details');
        expect(unstructHtml).toContain('Built high-throughput APIs in Java and PostgreSQL.');
        expect(unstructHtml).toContain('exp-bullets');

        // Full Markdown resume structure parsing & rendering
        const mdCv = [
            '# Ada Lovelace',
            '**Backend Software Engineer**',
            'ada@example.com | +370 600 00000',
            '',
            '## Skills',
            '* **Languages:** Java, TypeScript, Python',
            '* **Frameworks:** Spring Boot, Vue, Docker',
            '* **Communication:** English (C1), Lithuanian (Native)',
            '',
            '## Experience',
            '',
            '### Backend Developer, Acme Platform',
            'March 2024 – Present',
            'Designed distributed billing APIs.',
            '',
            '* Built REST microservices with Spring Boot.',
            '* Automated CI/CD with Docker.',
            '',
            '**Stack:** Java, Spring Boot, Docker',
            '',
            '## Education',
            '**State University** - BSc Computer Science, 2024',
        ].join('\n');
        const mdParsed = parseResumeStructure(mdCv);
        expect(mdParsed.jobTitle).toBe('Backend Software Engineer');
        expect(mdParsed.skillGroups).toHaveLength(3);
        expect(mdParsed.experience).toHaveLength(1);
        expect(mdParsed.experience[0].role).toBe('Backend Developer, Acme Platform');
        expect(mdParsed.experience[0].dateRange).toBe('March 2024 – Present');
        expect(mdParsed.experience[0].bullets).toHaveLength(2);
        expect(mdParsed.experience[0].stack).toBe('Java, Spring Boot, Docker');
        expect(mdParsed.education).toEqual(['State University - BSc Computer Science, 2024']);

        const mdExport = buildResumeMarkdown({
            profile: { first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com', phone: '+370 600 00000' },
            resume: { title: 'Variant', plain_text: mdCv },
        });
        expect(mdExport).toContain('### Backend Developer, Acme Platform');
        expect(mdExport).toContain('**Stack:** Java, Spring Boot, Docker');
        expect(mdExport).toContain('* **Languages:** Java, TypeScript, Python');

        // Reactive/Proxy wrappers must not throw DataCloneError in layout or bullet sync
        const proxiedStructured = new Proxy(mdParsed, {});
        const proxyHtml = buildResumeHtml({
            profile: { first_name: 'Ada', last_name: 'Lovelace' },
            resume: { title: 'Variant', plain_text: '' },
            structuredOverride: proxiedStructured,
        });
        expect(proxyHtml).toContain('Backend Developer, Acme Platform');
        const proxyRemoved = removeBulletFromJobAndSyncSkills(proxiedStructured, 0, 1);
        expect(proxyRemoved.structured.experience[0].stack).not.toContain('Docker');

        const pdfArtifact = await buildTailoredResumeFile({
            profile: { first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
            resume: { title: 'Resume 2', plain_text: mdCv },
            structuredOverride: mdParsed,
        });
        expect(pdfArtifact.mime_type).toBe('application/pdf');
        expect(pdfArtifact.file_name).toBe('Resume2.pdf');
        const pdfText = await pdfArtifact.blob.text();
        expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
        expect(pdfText).toContain('Ada Lovelace');
        expect(pdfText).toContain('Backend Developer, Acme Platform');

        const unicodeArtifact = await buildTailoredResumeFile({
            profile: { first_name: 'Иван', last_name: 'Смирнов' },
            resume: { title: 'Resume 3', plain_text: 'Опыт работы с Java и PostgreSQL.' },
            fileBaseName: 'Resume3',
        });
        expect(unicodeArtifact.mime_type).toBe('application/msword');
        expect(unicodeArtifact.file_name).toBe('Resume3.doc');
    });
});
