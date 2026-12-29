import { sanitizeTextForAi } from '../../../extension/aiClient.js';
import { KNOWN_SKILLS } from '../models/constants.js';

export const DECLARED_RESUME_SECTIONS = [
    { key: 'summary', label: 'About Me / Summary' },
    { key: 'skills', label: 'Skills' },
    { key: 'experience', label: 'Experience' },
    { key: 'education', label: 'Education' },
    { key: 'links', label: 'Links' },
];

export const DECLARED_COVER_LETTER_SECTIONS = [
    { key: 'salutation', label: 'Salutation' },
    { key: 'body', label: 'Body Paragraphs' },
    { key: 'closing', label: 'Closing / Sign-off' },
];

const MONTHS_RE =
    '(?:Jan|Feb|Mar|March|Apr|April|May|Jun|June|Jul|July|Aug|Sep|Sept|Oct|Nov|Dec|Янв|Января|Фев|Февраля|Мар|Марта|Апр|Апреля|Май|Мая|Июн|Июня|Июл|Июля|Авг|Августа|Сен|Сент|Сентября|Окт|Октября|Ноя|Ноября|Дек|Декабря)[a-zа-яё]*';

const DATE_RANGE_RE = new RegExp(
    `^(.*?)(?:\\s*[•·|—-]+\\s*|\\s+)((?:${MONTHS_RE}\\s+)?\\d{4}\\s*[\\u2013\\u2014-]\\s*(?:Present|Current|По\\s+настоящее\\s+время|Настоящее\\s+время|(?:${MONTHS_RE}\\s+)?\\d{4}))(?:\\s*\\([^)]+\\))?\\s*$`,
    'i'
);

const STANDALONE_DATE_RANGE_RE = new RegExp(
    `^(?:(?:${MONTHS_RE}\\s+)?\\d{4}|\\[Start\\s+Date\\])\\s*[\\u2013\\u2014-]\\s*(?:Present|Current|Now|По\\s+настоящее\\s+время|Настоящее\\s+время|(?:${MONTHS_RE}\\s+)?\\d{4}|\\[End\\s+Date\\])(?:\\s*\\([^)]+\\))?\\s*$`,
    'i'
);

const SECTION_HEADING_RE =
    /^(?:summary|about(?:\s+me)?|profile|objective|skills|technical\s+skills|core\s+competencies|experience(?:\s*&\s*details)?|work\s+experience|employment|projects|education|academic\s+background|certifications|languages|links|portfolio|social|profiles|websites|обо\s+мне|опыт\s+работы|скиллы|навыки|образование|проекты|языки|ссылки|портфолио|профили)\s*:?\s*$/i;

function stripMarkdownBold(text) {
    return String(text || '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .trim();
}

const REDACTED_LINE_RE =
    /^(?:\[(?:name|email|phone|profile link|handle|redacted)\s*(?:redacted)?\]\s*)+$/i;

const ROLE_SIGNAL_RE =
    /\b(?:engineer|developer|architect|designer|manager|analyst|specialist|qa|devops|consultant|разработчик|инженер|дизайнер|менеджер|аналитик)\b/i;

const INLINE_LINK_SIGNAL_RE =
    /https?:\/\/[^\s,)]+|(?:github\.com|linkedin\.com|behance\.net|dribbble\.com|gitlab\.com)\/[^\s,)]+|\[profile link redacted\]/i;

function classifyHeading(line) {
    const low = line.replace(/:$/, '').trim().toLowerCase();
    if (/^(?:summary|about(?:\s+me)?|profile|objective|обо\s+мне)$/.test(low)) return 'summary';
    if (/^(?:skills|technical\s+skills|core\s+competencies|languages|скиллы|навыки|языки)$/.test(low)) return 'skills';
    if (/^(?:experience(?:\s*&\s*details)?|work\s+experience|employment|projects|опыт\s+работы|проекты)$/.test(low)) return 'experience';
    if (/^(?:education|academic\s+background|certifications|образование)$/.test(low)) return 'education';
    if (/^(?:links|portfolio|social|profiles|websites|ссылки|портфолио|профили)$/.test(low)) return 'links';
    return 'other';
}

function stripLeakedRedactions(line) {
    return line
        .replace(/\[(?:name|email|phone|profile link|handle)\s+redacted\]/gi, '')
        .replace(/\[redacted\]/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function isContactOrBoilerplateLine(line, idx) {
    const low = line.trim().toLowerCase();
    if (!low) return true;
    if (REDACTED_LINE_RE.test(low)) return true;
    if (idx <= 2 && /^#\s+/.test(line) && !/^##/.test(line)) return true;
    if (idx <= 5 && (low === 'resume' || low === 'кандидат' || low.startsWith('skills:'))) return true;
    if (
        idx <= 7 &&
        (/@/.test(line) ||
            /\+\d[\d\s().-]{4,}/.test(line) ||
            /(?:\d[\s().-]*){9,14}\d/.test(line) ||
            /\[(?:email|phone|profile link|handle) redacted\]/i.test(line))
    ) {
        return true;
    }
    return false;
}

export function parseResumeStructure(rawText, { summary = '', skills = [], profile = null } = {}) {
    const hasInlineLinks = INLINE_LINK_SIGNAL_RE.test(String(rawText || ''));
    const sanitizedInput = sanitizeTextForAi(rawText, profile);
    const rawLines = sanitizedInput
        .replace(/\r\n/g, '\n')
        .replace(/\t+/g, ' ')
        .split('\n');

    let jobTitle = '';
    const summaryLines = [];
    const skillGroups = [];
    const parsedSkills = [];
    const experience = [];
    const education = [];
    const links = [];
    const unstructured = [];
    const other = [];

    let section = 'header';
    let currentExp = null;
    let currentOther = null;

    const flushExp = () => {
        if (currentExp) {
            experience.push(currentExp);
            currentExp = null;
        }
    };

    const flushOther = () => {
        if (currentOther && currentOther.lines.length) {
            other.push(currentOther);
        }
        currentOther = null;
    };

    for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i].replace(/\s+/g, ' ').trim();
        if (!line) continue;

        if (REDACTED_LINE_RE.test(line)) continue;
        if (isContactOrBoilerplateLine(line, i)) continue;

        const mdHeadingMatch = line.match(/^(#{1,6})\s+(.+)$/);
        const headingLevel = mdHeadingMatch ? mdHeadingMatch[1].length : 0;
        const headingText = stripMarkdownBold(mdHeadingMatch ? mdHeadingMatch[2] : line);

        if ((headingLevel === 0 || headingLevel <= 2) && SECTION_HEADING_RE.test(headingText)) {
            flushExp();
            flushOther();
            section = classifyHeading(headingText);
            if (section === 'other') {
                currentOther = { heading: headingText.replace(/:$/, ''), lines: [] };
            }
            continue;
        }

        if (headingLevel === 3 && (section === 'experience' || section === 'header' || section === 'summary')) {
            flushExp();
            flushOther();
            section = 'experience';
            currentExp = {
                role: stripLeakedRedactions(headingText),
                dateRange: '',
                overview: '',
                bullets: [],
                stack: '',
            };
            continue;
        }

        const plainForDates = stripMarkdownBold(line);
        const dateMatch = plainForDates.match(DATE_RANGE_RE);
        if (dateMatch && (section === 'experience' || section === 'summary' || section === 'header')) {
            flushExp();
            flushOther();
            section = 'experience';
            currentExp = {
                role: stripLeakedRedactions(dateMatch[1]),
                dateRange: dateMatch[2].trim(),
                overview: '',
                bullets: [],
                stack: '',
            };
            continue;
        }

        if (section === 'header') {
            const cleanHeader = stripMarkdownBold(stripLeakedRedactions(line));
            if (!cleanHeader) continue;
            if (!jobTitle && ROLE_SIGNAL_RE.test(cleanHeader) && cleanHeader.length <= 70 && !/[.!?]$/.test(cleanHeader)) {
                jobTitle = cleanHeader;
            } else {
                const bulletPrefix = /^[•\-*]\s+/.test(line) ? '• ' : '';
                const bodyText = stripMarkdownBold(cleanHeader.replace(/^[•\-*]\s+/, '').trim());
                if (bodyText) unstructured.push(`${bulletPrefix}${bodyText}`);
            }
            continue;
        }

        if (section === 'summary') {
            const cleanSum = stripMarkdownBold(stripLeakedRedactions(line));
            if (cleanSum) summaryLines.push(cleanSum);
            continue;
        }

        if (section === 'skills') {
            const cleanSkillLine = stripMarkdownBold(stripLeakedRedactions(line).replace(/^[•\-*]\s+/, '')).trim();
            if (!cleanSkillLine) continue;
            const groupMatch = cleanSkillLine.match(/^([A-Za-z\u0400-\u04FF][A-Za-z0-9\u0400-\u04FF &/+-]{1,30}):\s*(.+)$/);
            if (groupMatch) {
                skillGroups.push({ label: groupMatch[1].trim(), value: groupMatch[2].trim() });
                for (const tok of groupMatch[2].split(/[,•·]+/)) {
                    const cleanTok = tok.replace(/\.$/, '').trim();
                    if (cleanTok) parsedSkills.push(cleanTok);
                }
            } else {
                for (const tok of cleanSkillLine.split(/[,•·]+/)) {
                    const cleanTok = tok.replace(/\.$/, '').trim();
                    if (cleanTok) parsedSkills.push(cleanTok);
                }
            }
            continue;
        }

        if (section === 'experience') {
            const rawNoBullet = line.replace(/^[•\-*]\s+/, '').trim();
            const isBullet = /^[•\-*]\s+/.test(line);
            const cleanLine = stripMarkdownBold(stripLeakedRedactions(rawNoBullet));
            if (!cleanLine) continue;

            if (!currentExp) {
                currentExp = {
                    role: cleanLine,
                    dateRange: '',
                    overview: '',
                    bullets: [],
                    stack: '',
                };
                continue;
            }

            if (
                !isBullet &&
                !currentExp.dateRange &&
                !currentExp.overview &&
                currentExp.bullets.length === 0 &&
                STANDALONE_DATE_RANGE_RE.test(cleanLine)
            ) {
                currentExp.dateRange = cleanLine;
                continue;
            }

            if (/^(?:stack|стек|технический\s+стек)\s*:/i.test(cleanLine)) {
                currentExp.stack = cleanLine.replace(/^(?:stack|стек|технический\s+стек)\s*:/i, '').trim();
                continue;
            }

            if (isBullet) {
                currentExp.bullets.push(cleanLine);
            } else if (!currentExp.overview && currentExp.bullets.length === 0) {
                currentExp.overview = cleanLine;
            } else {
                currentExp.bullets.push(cleanLine);
            }
            continue;
        }

        if (section === 'education') {
            const cleanLine = stripMarkdownBold(stripLeakedRedactions(line.replace(/^[•\-*]\s+/, '').trim()));
            if (cleanLine) education.push(cleanLine);
            continue;
        }

        if (section === 'links') {
            const cleanLine = stripMarkdownBold(stripLeakedRedactions(line.replace(/^[•\-*]\s+/, '').trim()));
            if (cleanLine) links.push(cleanLine);
            continue;
        }

        if (currentOther) {
            const cleanOther = stripLeakedRedactions(line);
            if (cleanOther) currentOther.lines.push(cleanOther);
        }
    }

    flushExp();
    flushOther();

    const finalSummary = sanitizeTextForAi(String(summary || '').trim(), profile)
        .replace(/\[(?:name|email|phone|profile link|handle) redacted\]/gi, '')
        .trim() || summaryLines.join(' ').trim();

    const mergedSkills = [];
    const seenSkills = new Set();
    for (const sk of [...parsedSkills, ...(Array.isArray(skills) ? skills : [])]) {
        const clean = String(sk || '').trim();
        if (clean && !seenSkills.has(clean.toLowerCase())) {
            seenSkills.add(clean.toLowerCase());
            mergedSkills.push(clean);
        }
    }

    const presentSections = [];
    const missingSections = [];
    const hasSummary = Boolean(finalSummary);
    const hasSkills = skillGroups.length > 0 || mergedSkills.length > 0;
    const hasExp = experience.length > 0;
    const hasEdu = education.length > 0;
    const hasLinks = links.length > 0 || hasInlineLinks;

    if (hasSummary) presentSections.push('summary');
    else missingSections.push(DECLARED_RESUME_SECTIONS[0]);

    if (hasSkills) presentSections.push('skills');
    else missingSections.push(DECLARED_RESUME_SECTIONS[1]);

    if (hasExp) presentSections.push('experience');
    else missingSections.push(DECLARED_RESUME_SECTIONS[2]);

    if (hasEdu) presentSections.push('education');
    else missingSections.push(DECLARED_RESUME_SECTIONS[3]);

    if (hasLinks) presentSections.push('links');
    else missingSections.push(DECLARED_RESUME_SECTIONS[4]);

    return {
        jobTitle,
        summary: finalSummary,
        skillGroups,
        skills: mergedSkills,
        experience,
        education,
        links,
        hasLinks,
        unstructured,
        other,
        presentSections,
        missingSections,
    };
}

export function estimateResumePageCount(structured, templateId = 'classic_ats', targetPages = 0) {
    if (!structured) return 1;
    const isDenseTarget = Number(targetPages) > 0;
    const charsPerLine = isDenseTarget ? 104 : 92;
    let lines = 4;
    if (structured.summary) {
        lines += 2 + Math.ceil(structured.summary.length / charsPerLine);
    }
    if (structured.skillGroups?.length) {
        lines += 2 + structured.skillGroups.length;
    } else if (structured.skills?.length) {
        lines += 2 + Math.ceil(structured.skills.join(', ').length / charsPerLine);
    }
    if (structured.experience?.length) {
        lines += 2;
        for (const exp of structured.experience) {
            lines += 2;
            if (exp.overview) lines += Math.ceil(exp.overview.length / charsPerLine);
            for (const b of exp.bullets || []) {
                lines += Math.max(1, Math.ceil(b.length / (charsPerLine - 6)));
            }
            if (exp.stack) lines += 1;
        }
    }
    if (structured.unstructured?.length) {
        lines += 2;
        for (const u of structured.unstructured) {
            lines += Math.max(1, Math.ceil(u.length / charsPerLine));
        }
    }
    if (structured.education?.length) {
        lines += 2 + structured.education.length;
    }
    if (structured.links?.length) {
        lines += 2 + structured.links.length;
    }
    for (const o of structured.other || []) {
        lines += 2 + (o.lines?.length || 0);
    }
    let capacityPerPage = templateId === 'compact_executive' ? 54 : 46;
    if (isDenseTarget) capacityPerPage += 14;
    return Math.max(1, Math.ceil(lines / capacityPerPage));
}

export function fitResumeToTargetPages(structured, templateId = 'classic_ats', targetPages = 0) {
    const limit = Number(targetPages) || 0;
    const fitted = cloneResumeStructure(structured);
    let summaryDropped = false;
    let trimmedForPageLimit = false;
    if (limit <= 0) {
        return { structured: fitted, estimatedPages: estimateResumePageCount(fitted, templateId, 0), summaryDropped, trimmedForPageLimit };
    }

    let pages = estimateResumePageCount(fitted, templateId, limit);
    if (pages > limit && limit === 1 && fitted.summary) {
        fitted.summary = '';
        summaryDropped = true;
        pages = estimateResumePageCount(fitted, templateId, limit);
    }

    let guard = 0;
    while (pages > limit && guard < 200) {
        guard++;
        if (fitted.other?.length) {
            fitted.other.pop();
            trimmedForPageLimit = true;
        } else if (fitted.unstructured?.length > 3) {
            fitted.unstructured.pop();
            trimmedForPageLimit = true;
        } else {
            const candidateJob = [...(fitted.experience || [])]
                .reverse()
                .find((exp) => (exp.bullets || []).length > 2)
                || [...(fitted.experience || [])].reverse().find((exp) => (exp.bullets || []).length > 1);
            if (candidateJob) {
                candidateJob.bullets.pop();
                trimmedForPageLimit = true;
            } else if (fitted.summary) {
                fitted.summary = '';
                summaryDropped = true;
            } else {
                break;
            }
        }
        pages = estimateResumePageCount(fitted, templateId, limit);
    }

    return {
        structured: fitted,
        estimatedPages: pages,
        summaryDropped,
        trimmedForPageLimit,
    };
}

export function serializeResumeStructure(structured) {
    if (!structured) return '';
    const blocks = [];

    if (structured.jobTitle) {
        blocks.push(structured.jobTitle);
    }
    if (structured.summary) {
        blocks.push(`SUMMARY\n${structured.summary}`);
    }
    if (structured.skillGroups?.length) {
        const lines = structured.skillGroups.map((g) => `${g.label}: ${g.value}`);
        blocks.push(`SKILLS\n${lines.join('\n')}`);
    } else if (structured.skills?.length) {
        blocks.push(`SKILLS\n${structured.skills.join(', ')}`);
    }
    if (structured.experience?.length) {
        const expLines = ['EXPERIENCE'];
        for (const exp of structured.experience) {
            expLines.push(exp.dateRange ? `${exp.role} — ${exp.dateRange}` : exp.role);
            if (exp.overview) expLines.push(exp.overview);
            for (const b of exp.bullets || []) {
                expLines.push(`• ${b}`);
            }
            if (exp.stack) expLines.push(`Stack: ${exp.stack}`);
        }
        blocks.push(expLines.join('\n'));
    }
    if (structured.unstructured?.length) {
        blocks.push(`DETAILS\n${structured.unstructured.join('\n')}`);
    }
    if (structured.education?.length) {
        blocks.push(`EDUCATION\n${structured.education.join('\n')}`);
    }
    if (structured.links?.length) {
        blocks.push(`LINKS\n${structured.links.join('\n')}`);
    }
    for (const o of structured.other || []) {
        if (o.lines?.length) blocks.push(`${o.heading}\n${o.lines.join('\n')}`);
    }

    return blocks.join('\n\n').trim();
}

const LANGUAGE_SKILLS_SET = new Set([
    'javascript', 'typescript', 'java', 'python', 'c#', 'c++', 'golang', 'go',
    'rust', 'php', 'ruby', 'swift', 'kotlin', 'sql', 'html', 'css',
]);

function buildSkillBoundaryRegex(skill) {
    const esc = String(skill || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![a-z0-9+#.])${esc}(?![a-z0-9+#.])`, 'i');
}

export function extractKnownSkillsInText(text, extraSkills = []) {
    const src = String(text || '');
    if (!src.trim()) return [];
    const pool = [];
    const seenPool = new Set();
    for (const sk of [...extraSkills, ...KNOWN_SKILLS]) {
        const clean = String(sk || '').trim();
        if (clean && !seenPool.has(clean.toLowerCase())) {
            seenPool.add(clean.toLowerCase());
            pool.push(clean);
        }
    }
    const found = [];
    const seenFound = new Set();
    for (const sk of pool) {
        if (buildSkillBoundaryRegex(sk).test(src)) {
            const low = sk.toLowerCase();
            if (!seenFound.has(low)) {
                seenFound.add(low);
                found.push(sk);
            }
        }
    }
    return found;
}

function splitSkillList(raw) {
    return String(raw || '')
        .split(/[,•·]+/)
        .map((s) => s.replace(/\.$/, '').trim())
        .filter(Boolean);
}

function addSkillToResumeGroups(cloned, skillName, addedHighlightLines = null) {
    const clean = String(skillName || '').trim();
    if (!clean) return;
    const low = clean.toLowerCase();

    if (!Array.isArray(cloned.skills)) cloned.skills = [];
    if (!cloned.skills.some((s) => s.toLowerCase() === low)) {
        cloned.skills.push(clean);
    }

    if (Array.isArray(cloned.skillGroups) && cloned.skillGroups.length > 0) {
        const alreadyInGroup = cloned.skillGroups.some((g) =>
            splitSkillList(g.value).some((t) => t.toLowerCase() === low)
        );
        if (!alreadyInGroup) {
            const isLang = LANGUAGE_SKILLS_SET.has(low);
            let targetGrp = isLang
                ? cloned.skillGroups.find((g) => /lang|язык/i.test(g.label))
                : cloned.skillGroups.find((g) => /framework|tech|tool|stack|стек|фрейм/i.test(g.label));
            if (!targetGrp) {
                targetGrp = cloned.skillGroups.find((g) => !/comm|коммуник/i.test(g.label)) || cloned.skillGroups[0];
            }
            if (targetGrp) {
                const items = splitSkillList(targetGrp.value);
                items.push(clean);
                targetGrp.value = items.join(', ');
                if (addedHighlightLines) addedHighlightLines.add(`${targetGrp.label}: ${targetGrp.value}`);
            }
        }
    }
}

function addSkillToJobStack(exp, skillName, addedHighlightLines = null) {
    if (!exp) return;
    const clean = String(skillName || '').trim();
    if (!clean) return;
    const stackItems = splitSkillList(exp.stack);
    if (!stackItems.some((s) => s.toLowerCase() === clean.toLowerCase())) {
        stackItems.push(clean);
        exp.stack = stackItems.join(', ');
        if (addedHighlightLines) addedHighlightLines.add(`Stack: ${exp.stack}`);
    }
}

function removeSkillFromJobStack(exp, skillName) {
    if (!exp || !exp.stack) return;
    const low = String(skillName || '').trim().toLowerCase();
    const next = splitSkillList(exp.stack).filter((s) => s.toLowerCase() !== low);
    exp.stack = next.join(', ');
}

function removeSkillFromResumeLists(cloned, skillName) {
    const low = String(skillName || '').trim().toLowerCase();
    if (!low) return;
    cloned.skills = (cloned.skills || []).filter((s) => s.toLowerCase() !== low);
    for (const grp of cloned.skillGroups || []) {
        const nextItems = splitSkillList(grp.value).filter((s) => s.toLowerCase() !== low);
        grp.value = nextItems.join(', ');
    }
    cloned.skillGroups = (cloned.skillGroups || []).filter((g) => g.value.trim().length > 0);
}

function pickBestTargetJob(experienceList, hintText) {
    if (!experienceList.length) return null;
    if (experienceList.length === 1) return experienceList[0];
    const tokens = new Set(String(hintText || '').toLowerCase().split(/\W+/).filter((t) => t.length >= 2));
    let targetExp = experienceList[0];
    let bestScore = -1;
    for (const exp of experienceList) {
        const expText = `${exp.role} ${exp.overview} ${exp.stack} ${exp.bullets.join(' ')}`.toLowerCase();
        let score = 0;
        for (const tok of tokens) {
            if (expText.includes(tok)) score++;
        }
        if (score > bestScore) {
            bestScore = score;
            targetExp = exp;
        }
    }
    return targetExp;
}

function pruneOrphanedSkillsAfterBulletRemoval(cloned, affectedExp, removedBulletText, extraPool = []) {
    const candidatePool = [
        ...(cloned.skills || []),
        ...splitSkillList(affectedExp?.stack),
        ...extraPool,
    ];
    const skillsInRemoved = extractKnownSkillsInText(removedBulletText, candidatePool);
    for (const sk of skillsInRemoved) {
        const re = buildSkillBoundaryRegex(sk);
        if (affectedExp) {
            const jobRemainingText = [affectedExp.overview, ...(affectedExp.bullets || [])].filter(Boolean).join('\n');
            if (!re.test(jobRemainingText)) {
                removeSkillFromJobStack(affectedExp, sk);
            }
        }
        const stillUsedAnywhere = (cloned.experience || []).some((exp) => {
            const text = [exp.overview, ...(exp.bullets || []), exp.stack].filter(Boolean).join('\n');
            return re.test(text);
        });
        if (!stillUsedAnywhere) {
            removeSkillFromResumeLists(cloned, sk);
        }
    }
}

export function cloneResumeStructure(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(cloneResumeStructure);
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
        out[k] = cloneResumeStructure(v);
    }
    return out;
}

export function removeBulletFromJobAndSyncSkills(origStructured, jobIndex, bulletIndex) {
    const cloned = cloneResumeStructure(origStructured);
    const exp = cloned.experience?.[jobIndex];
    if (!exp || !Array.isArray(exp.bullets) || bulletIndex < 0 || bulletIndex >= exp.bullets.length) {
        return { structured: cloned, removedSkills: [], serializedText: serializeResumeStructure(cloned) };
    }
    const beforeSkills = new Set((cloned.skills || []).map((s) => s.toLowerCase()));
    const [removedBullet] = exp.bullets.splice(bulletIndex, 1);
    pruneOrphanedSkillsAfterBulletRemoval(cloned, exp, removedBullet);
    const afterSkills = new Set((cloned.skills || []).map((s) => s.toLowerCase()));
    const removedSkills = Array.from(beforeSkills).filter((s) => !afterSkills.has(s));
    return {
        structured: cloned,
        removedSkills,
        serializedText: serializeResumeStructure(cloned),
    };
}

export function mergeTailoredResumeStructure(origStructured, aiOutput = {}, personalData = null, options = {}) {
    const cloned = cloneResumeStructure(origStructured);
    const addedHighlightLines = new Set();
    const requestedAddedSkills = Array.isArray(options?.requestedAddedSkills)
        ? options.requestedAddedSkills.map((s) => String(s).trim()).filter(Boolean)
        : [];
    const skillPool = [...(cloned.skills || []), ...requestedAddedSkills];

    const cleanSummary = sanitizeTextForAi(aiOutput.tailored_summary || '', personalData);
    if (cleanSummary && cleanSummary !== cloned.summary) {
        cloned.summary = cleanSummary;
        addedHighlightLines.add(cleanSummary.trim());
    }

    for (const mod of aiOutput.modified_sections || []) {
        const secName = String(mod?.section_name || mod?.section || '').toLowerCase();
        const updatedContent = sanitizeTextForAi(mod?.updated_content || '', personalData);
        if (!updatedContent) continue;

        if (secName.includes('skill')) {
            const grpMatch = updatedContent.match(/^([A-Za-z][A-Za-z0-9 &/+-]{1,30}):\s*(.+)$/);
            if (grpMatch) {
                const existingGrp = cloned.skillGroups.find(
                    (g) => g.label.toLowerCase() === grpMatch[1].trim().toLowerCase()
                );
                if (existingGrp) {
                    existingGrp.value = grpMatch[2].trim();
                } else {
                    cloned.skillGroups.push({ label: grpMatch[1].trim(), value: grpMatch[2].trim() });
                }
                addedHighlightLines.add(`${grpMatch[1].trim()}: ${grpMatch[2].trim()}`);
            }
        }
    }

    for (const rawRem of aiOutput.removed_bullets || []) {
        const cleanRem = sanitizeTextForAi(String(rawRem || '').replace(/^[•\-*]\s+/, '').trim(), personalData);
        if (!cleanRem) continue;
        for (const exp of cloned.experience || []) {
            const idx = exp.bullets.findIndex((b) => b.toLowerCase() === cleanRem.toLowerCase());
            if (idx !== -1) {
                const [removed] = exp.bullets.splice(idx, 1);
                pruneOrphanedSkillsAfterBulletRemoval(cloned, exp, removed, skillPool);
            }
        }
    }

    for (const upd of aiOutput.experience_updates || []) {
        const idx = Number.isInteger(upd?.job_index) ? upd.job_index : 0;
        const targetExp = cloned.experience?.[idx] || cloned.experience?.[0] || null;
        if (!targetExp) continue;

        const nextDate = sanitizeTextForAi(upd.date_range || upd.dateRange || '', personalData).trim();
        if (nextDate && nextDate !== targetExp.dateRange) {
            targetExp.dateRange = nextDate;
            addedHighlightLines.add(nextDate);
        }
        const nextRole = sanitizeTextForAi(upd.role || '', personalData).trim();
        if (nextRole && nextRole !== targetExp.role) {
            targetExp.role = nextRole;
        }
        const nextOverview = sanitizeTextForAi(upd.overview || '', personalData).trim();
        if (nextOverview && nextOverview !== targetExp.overview) {
            targetExp.overview = nextOverview;
            addedHighlightLines.add(nextOverview);
        }

        for (const rem of upd.removed_bullets || []) {
            const cleanRem = sanitizeTextForAi(String(rem || '').replace(/^[•\-*]\s+/, '').trim(), personalData);
            const bIdx = targetExp.bullets.findIndex((b) => b.toLowerCase() === cleanRem.toLowerCase());
            if (bIdx !== -1) {
                const [removed] = targetExp.bullets.splice(bIdx, 1);
                pruneOrphanedSkillsAfterBulletRemoval(cloned, targetExp, removed, skillPool);
            }
        }
        if (upd.stack) {
            for (const sk of splitSkillList(sanitizeTextForAi(upd.stack, personalData))) {
                addSkillToJobStack(targetExp, sk, addedHighlightLines);
                addSkillToResumeGroups(cloned, sk, addedHighlightLines);
            }
        }
        for (const addB of upd.added_bullets || []) {
            const cleanAdd = sanitizeTextForAi(String(addB || '').replace(/^[•\-*]\s+/, '').trim(), personalData);
            if (!cleanAdd) continue;
            if (!targetExp.bullets.some((b) => b.toLowerCase() === cleanAdd.toLowerCase())) {
                targetExp.bullets.push(cleanAdd);
                addedHighlightLines.add(cleanAdd);
                for (const sk of extractKnownSkillsInText(cleanAdd, skillPool)) {
                    addSkillToJobStack(targetExp, sk, addedHighlightLines);
                    addSkillToResumeGroups(cloned, sk, addedHighlightLines);
                }
            }
        }
    }

    if (aiOutput.tailored_plain_text) {
        const aiParsed = parseResumeStructure(
            sanitizeTextForAi(aiOutput.tailored_plain_text, personalData)
        );
        if (aiParsed.skillGroups.length) {
            for (const aiGrp of aiParsed.skillGroups) {
                const target = cloned.skillGroups.find((g) => g.label.toLowerCase() === aiGrp.label.toLowerCase());
                if (target && target.value !== aiGrp.value) {
                    target.value = aiGrp.value;
                    addedHighlightLines.add(`${aiGrp.label}: ${aiGrp.value}`);
                } else if (!target) {
                    cloned.skillGroups.push({ label: aiGrp.label, value: aiGrp.value });
                    addedHighlightLines.add(`${aiGrp.label}: ${aiGrp.value}`);
                }
            }
        }
        if (aiParsed.experience.length && cloned.experience.length) {
            for (let aiIdx = 0; aiIdx < aiParsed.experience.length; aiIdx++) {
                const aiExp = aiParsed.experience[aiIdx];
                let matchExp = cloned.experience.find((e) =>
                    e.role.toLowerCase().includes(aiExp.role.slice(0, 15).toLowerCase()) ||
                    aiExp.role.toLowerCase().includes(e.role.slice(0, 15).toLowerCase())
                );
                if (!matchExp && aiParsed.experience.length === cloned.experience.length) {
                    matchExp = cloned.experience[aiIdx];
                }
                if (matchExp) {
                    if (aiExp.dateRange && aiExp.dateRange !== matchExp.dateRange) {
                        matchExp.dateRange = aiExp.dateRange;
                        addedHighlightLines.add(aiExp.dateRange);
                    }
                    if (aiExp.overview && aiExp.overview !== matchExp.overview) {
                        matchExp.overview = aiExp.overview;
                        addedHighlightLines.add(aiExp.overview);
                    }
                    const existingLow = new Set(matchExp.bullets.map((b) => b.toLowerCase()));
                    for (const b of aiExp.bullets) {
                        if (!existingLow.has(b.toLowerCase())) {
                            matchExp.bullets.push(b);
                            addedHighlightLines.add(b.trim());
                            for (const sk of extractKnownSkillsInText(b, skillPool)) {
                                addSkillToJobStack(matchExp, sk, addedHighlightLines);
                                addSkillToResumeGroups(cloned, sk, addedHighlightLines);
                            }
                        }
                    }
                    if (aiExp.stack) {
                        for (const sk of splitSkillList(aiExp.stack)) {
                            addSkillToJobStack(matchExp, sk, addedHighlightLines);
                        }
                    }
                } else if (aiExp.role && (aiExp.bullets?.length || aiExp.dateRange || aiExp.overview)) {
                    cloned.experience.push(aiExp);
                    if (aiExp.dateRange) addedHighlightLines.add(aiExp.dateRange);
                    for (const b of aiExp.bullets || []) addedHighlightLines.add(b);
                }
            }
        }
    }

    const existingAllBullets = new Set(
        cloned.experience.flatMap((e) => e.bullets.map((b) => b.toLowerCase()))
    );

    for (const rawBullet of aiOutput.added_bullets || []) {
        const bullet = sanitizeTextForAi(String(rawBullet || '').replace(/^[•\-*]\s+/, '').trim(), personalData);
        if (!bullet || existingAllBullets.has(bullet.toLowerCase())) continue;

        let targetExp = pickBestTargetJob(cloned.experience, bullet);
        if (!targetExp) {
            targetExp = {
                role: cloned.jobTitle || 'Tailored Highlights',
                dateRange: '',
                overview: '',
                bullets: [],
                stack: '',
            };
            cloned.experience.push(targetExp);
        }

        targetExp.bullets.push(bullet);
        existingAllBullets.add(bullet.toLowerCase());
        addedHighlightLines.add(bullet.trim());

        for (const sk of extractKnownSkillsInText(bullet, skillPool)) {
            addSkillToJobStack(targetExp, sk, addedHighlightLines);
            addSkillToResumeGroups(cloned, sk, addedHighlightLines);
        }
    }

    // Ensure every requested missing skill is synchronized across Skills, matching job Stack, and a job bullet
    for (const reqSkill of requestedAddedSkills) {
        const re = buildSkillBoundaryRegex(reqSkill);
        let holderExp = (cloned.experience || []).find((e) =>
            (e.bullets || []).some((b) => re.test(b))
        );
        if (!holderExp) {
            holderExp = pickBestTargetJob(cloned.experience, reqSkill);
            if (!holderExp) {
                holderExp = {
                    role: cloned.jobTitle || 'Tailored Highlights',
                    dateRange: '',
                    overview: '',
                    bullets: [],
                    stack: '',
                };
                cloned.experience.push(holderExp);
            }
            const synBullet = `Applied ${reqSkill} across core deliverables in ${holderExp.role || 'production services'}.`;
            if (!holderExp.bullets.some((b) => re.test(b))) {
                holderExp.bullets.push(synBullet);
                addedHighlightLines.add(synBullet);
            }
        }
        addSkillToJobStack(holderExp, reqSkill, addedHighlightLines);
        addSkillToResumeGroups(cloned, reqSkill, addedHighlightLines);
    }

    return {
        structured: cloned,
        addedHighlightLines,
        serializedText: serializeResumeStructure(cloned),
    };
}

export function parseCoverLetterStructure(rawText) {
    const text = String(rawText || '').trim();
    if (!text) {
        return {
            hasSalutation: false,
            hasBody: false,
            hasClosing: false,
            missingSections: [...DECLARED_COVER_LETTER_SECTIONS],
        };
    }

    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const hasSalutation = lines.length > 0 && /^(?:dear|hello|hi|to\s+whom)\b/i.test(lines[0]);
    const hasClosing = lines.some((l) => /^(?:sincerely|regards|best\s+regards|kind\s+regards|respectfully|thank\s+you)/i.test(l));
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const hasBody = wordCount >= 25;

    const missingSections = [];
    if (!hasSalutation) missingSections.push(DECLARED_COVER_LETTER_SECTIONS[0]);
    if (!hasBody) missingSections.push(DECLARED_COVER_LETTER_SECTIONS[1]);
    if (!hasClosing) missingSections.push(DECLARED_COVER_LETTER_SECTIONS[2]);

    return { hasSalutation, hasBody, hasClosing, missingSections };
}
