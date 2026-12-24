import { computeLocalCosineMatch, detectTextLanguage } from '../../../extension/aiClient.js';
import { KNOWN_SKILLS } from '../models/constants.js';
import { estimateResumePageCount, parseResumeStructure } from './documentStructure.js';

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

const MONTH_MAP = {
    jan: 0, january: 0, янв: 0, января: 0,
    feb: 1, february: 1, фев: 1, февраля: 1,
    mar: 2, march: 2, мар: 2, марта: 2,
    apr: 3, april: 3, апр: 3, апреля: 3,
    may: 4, май: 4, мая: 4,
    jun: 5, june: 5, июн: 5, июня: 5,
    jul: 6, july: 6, июл: 6, июля: 6,
    aug: 7, august: 7, авг: 7, августа: 7,
    sep: 8, sept: 8, september: 8, сен: 8, сент: 8, сентября: 8,
    oct: 9, october: 9, окт: 9, октября: 9,
    nov: 10, november: 10, ноя: 10, ноября: 10,
    dec: 11, december: 11, дек: 11, декабря: 11,
};

function parseSingleDateToken(raw, isEnd = false) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return null;
    if (/^(?:present|current|now|по\s+настоящее\s+время|настоящее\s+время)$/.test(s)) {
        const d = new Date();
        return { index: d.getUTCFullYear() * 12 + d.getUTCMonth(), isCurrent: true };
    }
    const yearMatch = s.match(/(19|20)\d{2}/);
    if (!yearMatch) return null;
    const year = Number(yearMatch[0]);
    let month = isEnd ? 11 : 0;
    for (const [token, mIdx] of Object.entries(MONTH_MAP)) {
        if (s.includes(token)) {
            month = mIdx;
            break;
        }
    }
    return { index: year * 12 + month, isCurrent: false };
}

function parseExperienceInterval(dateRange) {
    const parts = String(dateRange || '').split(/[\u2013\u2014-]/);
    if (parts.length < 2) return null;
    const start = parseSingleDateToken(parts[0], false);
    const end = parseSingleDateToken(parts.slice(1).join('-'), true);
    if (!start || !end || end.index < start.index) return null;
    return {
        start: start.index,
        end: end.index,
        months: Math.max(1, end.index - start.index + 1),
        isCurrent: end.isCurrent,
    };
}

function normalizeLocationTokens(raw) {
    return String(raw || '')
        .toLowerCase()
        .replace(/[^a-z0-9\u0400-\u04FF\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 3 && !['remote', 'hybrid', 'onsite', 'city', 'region'].includes(t));
}

function langDisplayName(code) {
    if (code === 'ru') return 'Russian';
    if (code === 'lt') return 'Lithuanian';
    return 'English';
}

export function analyzeVacancyAndResume(vacancy, resume, { profile = null, templateId = 'classic_ats' } = {}) {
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

    const workFormatCues = detectWorkFormatCues(vacText);
    const experienceHints = detectExperienceHints(vacText);
    const estimatedPages = estimateResumePageCount(structure, templateId);
    const vacancyLanguage = detectTextLanguage(vacText);
    const resumeLanguage = detectTextLanguage(resumeText);

    const issues = [];

    if (missingSkills.length > 0) {
        const impactPts = -Math.max(4, Math.min(30, Math.round((missingSkills.length / Math.max(vacSkills.length, 1)) * 30)));
        issues.push({
            id: 'missing_skills',
            skills: missingSkills,
            label: `Has Missing Skill: ${missingSkills.join(', ')}`,
            impactPts,
            actionType: 'add_same_skill_bullets',
            actionPrompt: `Incorporate authentic bullet points demonstrating experience with: ${missingSkills.join(', ')}`,
        });
    }

    if (!structure.summary) {
        issues.push({
            id: 'missing_summary',
            label: 'Missing About Me / Summary section',
            impactPts: 0,
            actionType: 'add_summary',
            actionPrompt: 'Add a concise tailored About Me / Summary section aligned with the role.',
        });
    }

    if (!structure.skillGroups?.length && !resumeSkills.length && !structure.skills?.length) {
        issues.push({
            id: 'missing_skills_section',
            label: 'Missing Skills section',
            impactPts: -8,
            actionType: 'add_skills_section',
            actionPrompt: 'Add a clearly structured Skills section listing relevant technologies.',
        });
    }

    if (!structure.experience?.length) {
        issues.push({
            id: 'missing_experience',
            label: 'Missing Experience section',
            impactPts: -20,
            actionType: 'add_experience',
            actionPrompt: 'Add an Experience section highlighting relevant roles, projects, and measurable outcomes.',
        });
    } else {
        const parsedIntervals = [];
        let missingDatesCount = 0;
        let shortRolesCount = 0;

        for (const exp of structure.experience) {
            const parsed = parseExperienceInterval(exp.dateRange);
            if (!parsed) {
                missingDatesCount++;
            } else {
                parsedIntervals.push(parsed);
                if (!parsed.isCurrent && parsed.months < 12 && !/\b(?:intern|trainee|стажер)\b/i.test(exp.role || '')) {
                    shortRolesCount++;
                }
            }
        }

        const totalMonths = parsedIntervals.reduce((acc, it) => acc + it.months, 0);
        const reqYearsMatch = experienceHints.join(' ').match(/\d+/);
        const requiredMonths = reqYearsMatch ? Number(reqYearsMatch[0]) * 12 : 0;

        if (missingDatesCount > 0 || (requiredMonths > 0 && totalMonths < requiredMonths)) {
            const detail = missingDatesCount > 0
                ? 'Missing Length of Experience — dates missing on roles'
                : `Experience length is ${(totalMonths / 12).toFixed(1)} yrs, below ${Math.round(requiredMonths / 12)}+ yrs target`;
            issues.push({
                id: 'missing_experience_length',
                label: detail,
                impactPts: -8,
                actionType: 'add_experience',
                actionPrompt: 'Clarify exact role date ranges, total experience length, and relevant project depth.',
            });
        }

        if (parsedIntervals.length >= 2) {
            const sorted = [...parsedIntervals].sort((a, b) => a.start - b.start);
            let maxGap = 0;
            for (let i = 1; i < sorted.length; i++) {
                const gap = sorted[i].start - sorted[i - 1].end;
                if (gap > maxGap) maxGap = gap;
            }
            if (maxGap >= 4) {
                issues.push({
                    id: 'job_gap',
                    label: `Gap Between Jobs of ~${maxGap} months`,
                    impactPts: -6,
                    actionType: 'add_experience',
                    actionPrompt: 'Address the career gap smoothly via freelance, continuous learning, or project milestones.',
                });
            }
        }

        if (shortRolesCount >= 2) {
            issues.push({
                id: 'job_hopping',
                label: `Frequent job changes: ${shortRolesCount} short tenures under 12 months`,
                impactPts: -6,
                actionType: 'add_experience',
                actionPrompt: 'Frame shorter roles clearly around fixed-term contracts, deliverables, and impact.',
            });
        }
    }

    if (!structure.education?.length) {
        issues.push({
            id: 'missing_education',
            label: 'Missing Education section',
            impactPts: -5,
            actionType: 'add_education',
            actionPrompt: 'Add an Education section with degree, institution, or relevant coursework.',
        });
    }

    if (!structure.hasLinks && !structure.links?.length) {
        issues.push({
            id: 'missing_links',
            label: 'Missing Links section',
            impactPts: 0,
            actionType: 'add_links',
            actionPrompt: 'Add a Links or Portfolio section referencing relevant technical profiles or projects.',
        });
    }

    if (!workFormatCues.includes('Remote') && vacancy.address) {
        const vacLocTokens = normalizeLocationTokens(vacancy.address);
        const profLocTokens = normalizeLocationTokens(profile?.location);
        if (!profLocTokens.length || (vacLocTokens.length && !vacLocTokens.some((t) => profLocTokens.includes(t)))) {
            issues.push({
                id: 'location_mismatch',
                label: profile?.location
                    ? `Location mismatch: ${profile.location} to ${vacancy.address}`
                    : `Location mismatch: role is based in ${vacancy.address}`,
                impactPts: -5,
                actionType: 'add_summary',
                actionPrompt: `Explicitly note readiness to relocate or work on-site in ${vacancy.address}.`,
            });
        }
    }

    if (resumeText.trim().length > 20 && vacText.trim().length > 20 && vacancyLanguage !== resumeLanguage) {
        issues.push({
            id: 'language_mismatch',
            label: `Language mismatch: resume is in ${langDisplayName(resumeLanguage)}, vacancy is in ${langDisplayName(vacancyLanguage)}`,
            impactPts: -12,
            actionType: 'translate_language',
            actionPrompt: `Write and adapt the tailored resume strictly in ${langDisplayName(vacancyLanguage)} to match the vacancy.`,
        });
    }

    if (estimatedPages > 1) {
        issues.push({
            id: 'exceeds_one_page',
            label: `Resume exceeds 1 page at ~${estimatedPages} pages`,
            impactPts: -5,
            actionType: 'condense_one_page',
            actionPrompt: 'Condense verbose phrasing and prioritize the highest-impact bullets so the resume fits on 1 page.',
        });
    }

    const totalPenalty = issues.reduce((acc, it) => acc + Math.abs(it.impactPts), 0);
    const potentialScore = Math.min(100, cosine.score + Math.min(100 - cosine.score, Math.round(totalPenalty * 0.75)));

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
        potentialScore,
        totalPenalty,
        skillCoverage,
        vacancySkills: vacSkills,
        coveredSkills,
        missingSkills,
        extraResumeSkills: extraResumeSkills.slice(0, 12),
        seniorityCues: detectSeniorityCues(vacText),
        workFormatCues,
        experienceHints,
        vacancyWordCount: vacWordCount,
        resumeWordCount,
        vacancyLanguage,
        resumeLanguage,
        estimatedPages,
        issues,
        readiness,
        structure,
    };
}
