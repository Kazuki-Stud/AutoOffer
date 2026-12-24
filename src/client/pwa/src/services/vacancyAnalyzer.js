import { computeLocalCosineMatch } from '../../../extension/aiClient.js';
import { KNOWN_SKILLS } from '../models/constants.js';
import { parseResumeStructure } from './documentStructure.js';

const SKILL_REGEXES = KNOWN_SKILLS.map((name) => {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return [name, new RegExp(`(?<![a-z0-9+#.])${esc}(?![a-z0-9+#.])`, 'i')];
});

export function detectSkillsFromText(text) {
    const src = String(text || '');
    if (!src.trim()) return [];
    const found = [];
    const seen = new Set();
    for (const [name, re] of SKILL_REGEXES) {
        if (re.test(src)) {
            const low = name.toLowerCase();
            if (!seen.has(low)) {
                seen.add(low);
                found.push(name);
            }
        }
    }
    return found;
}

function detectSeniorityCues(text) {
    const levels = [];
    if (/\b(?:intern|internship)\b/i.test(text)) levels.push('Intern');
    if (/\b(?:junior|entry[- ]level|jr\.?)\b/i.test(text)) levels.push('Junior');
    if (/\b(?:middle|mid[- ]level)\b/i.test(text)) levels.push('Middle');
    if (/\b(?:senior|sr\.?|staff|principal)\b/i.test(text)) levels.push('Senior');
    if (/\b(?:lead|architect)\b/i.test(text)) levels.push('Lead');
    return levels;
}

function detectWorkFormatCues(text) {
    const formats = [];
    if (/\b(?:remote|work from home|wfh|distributed)\b/i.test(text)) formats.push('Remote');
    if (/\bhybrid\b/i.test(text)) formats.push('Hybrid');
    if (/\b(?:on[- ]site|onsite|in[- ]office)\b/i.test(text)) formats.push('On-site');
    return formats;
}

function detectExperienceHints(text) {
    const matches = String(text || '').match(/\b\d+\s*\+?\s*(?:years?|yrs?)(?:\s+of\s+experience)?\b/gi);
    if (!matches) return [];
    return [...new Set(matches.map((m) => m.replace(/\s+/g, ' ').trim()))].slice(0, 4);
}

export function analyzeVacancyAndResume(vacancy, resume, { profile = null } = {}) {
    if (!vacancy) return null;

    const vacText = `${vacancy.full_position_name || ''}\n${vacancy.description || ''}`;
    const vacSkills = detectSkillsFromText(vacText);

    const resumeSkills = Array.isArray(resume?.skills) ? resume.skills.filter(Boolean) : [];
    const resumeText = [resume?.title, resume?.summary, resume?.plain_text].filter(Boolean).join('\n');
    const resumeDetected = detectSkillsFromText(resumeText);

    const allResumeSkills = [];
    const resumeLowSet = new Set();
    for (const s of [...resumeSkills, ...resumeDetected]) {
        const low = s.toLowerCase();
        if (!resumeLowSet.has(low)) {
            resumeLowSet.add(low);
            allResumeSkills.push(s);
        }
    }

    const coveredSkills = [];
    const missingSkills = [];
    for (const vs of vacSkills) {
        if (resumeLowSet.has(vs.toLowerCase())) coveredSkills.push(vs);
        else missingSkills.push(vs);
    }

    const vacLowSet = new Set(vacSkills.map((s) => s.toLowerCase()));
    const extraResumeSkills = allResumeSkills.filter((s) => !vacLowSet.has(s.toLowerCase()));

    const cosine = computeLocalCosineMatch(vacancy, allResumeSkills, resumeText);
    const skillCoverage = vacSkills.length
        ? Math.round((coveredSkills.length / vacSkills.length) * 100)
        : cosine.score;

    const vacWordCount = vacText.trim() ? vacText.trim().split(/\s+/).length : 0;
    const resumeWordCount = resumeText.trim() ? resumeText.trim().split(/\s+/).length : 0;
    const structure = parseResumeStructure(resume?.plain_text || '', {
        title: resume?.title || '',
        summary: resume?.summary || '',
        skills: resumeSkills,
        profile,
    });

    const readiness = [
        {
            label: 'Profile contact details complete',
            ok: Boolean(profile?.first_name && profile?.last_name && profile?.email),
        },
        {
            label: 'Resume text available for matching',
            ok: Boolean(resume && (resumeText.trim().length > 20 || resumeSkills.length > 0)),
        },
        {
            label: 'Resume file attached for form upload',
            ok: Boolean(resume?.file_name),
        },
    ];

    return {
        analyzedAt: new Date().toISOString(),
        cosineScore: cosine.score,
        skillCoverage,
        vacancySkills: vacSkills,
        coveredSkills,
        missingSkills,
        extraResumeSkills: extraResumeSkills.slice(0, 12),
        seniorityCues: detectSeniorityCues(vacText),
        workFormatCues: detectWorkFormatCues(vacText),
        experienceHints: detectExperienceHints(vacText),
        vacancyWordCount: vacWordCount,
        resumeWordCount,
        readiness,
        structure,
    };
}
