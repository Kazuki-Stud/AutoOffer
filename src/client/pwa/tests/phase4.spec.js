import { describe, expect, it } from 'vitest';
import { extractTextFromFile } from '../src/services/documentExtractor.js';
import {
    buildCoverLetterHtml,
    buildResumeHtml,
    buildResumeMarkdown,
    LETTER_TEMPLATES,
    RESUME_TEMPLATES,
} from '../src/services/documentTemplates.js';
import { supportsClientVisionModel } from '../../extension/aiClient.js';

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
        expect(execHtml).toContain('Georgia');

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
});
