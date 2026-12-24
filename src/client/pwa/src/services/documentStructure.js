import { sanitizeTextForAi } from '../../../extension/aiClient.js';

export const DECLARED_RESUME_SECTIONS = [
    { key: 'summary', label: 'About Me / Summary' },
    { key: 'skills', label: 'Skills' },
    { key: 'experience', label: 'Experience' },
    { key: 'education', label: 'Education' },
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

const SECTION_HEADING_RE =
    /^(?:summary|about(?:\s+me)?|profile|objective|skills|technical\s+skills|core\s+competencies|experience(?:\s*&\s*details)?|work\s+experience|employment|projects|education|academic\s+background|certifications|languages|portfolio|обо\s+мне|опыт\s+работы|скиллы|навыки|образование|проекты|языки|портфолио)\s*:?\s*$/i;

const REDACTED_LINE_RE =
    /^(?:\[(?:name|email|phone|profile link|handle|redacted)\s*(?:redacted)?\]\s*)+$/i;

const ROLE_SIGNAL_RE =
    /\b(?:engineer|developer|architect|designer|manager|analyst|specialist|qa|devops|consultant|разработчик|инженер|дизайнер|менеджер|аналитик)\b/i;

function classifyHeading(line) {
    const low = line.replace(/:$/, '').trim().toLowerCase();
    if (/^(?:summary|about(?:\s+me)?|profile|objective|обо\s+мне)$/.test(low)) return 'summary';
    if (/^(?:skills|technical\s+skills|core\s+competencies|languages|скиллы|навыки|языки)$/.test(low)) return 'skills';
    if (/^(?:experience(?:\s*&\s*details)?|work\s+experience|employment|projects|опыт\s+работы|проекты)$/.test(low)) return 'experience';
    if (/^(?:education|academic\s+background|certifications|образование)$/.test(low)) return 'education';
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

        if (SECTION_HEADING_RE.test(line)) {
            flushExp();
            flushOther();
            section = classifyHeading(line);
            if (section === 'other') {
                currentOther = { heading: line.replace(/:$/, ''), lines: [] };
            }
            continue;
        }

        const dateMatch = line.match(DATE_RANGE_RE);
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
            const cleanHeader = stripLeakedRedactions(line);
            if (cleanHeader && !jobTitle && ROLE_SIGNAL_RE.test(cleanHeader) && cleanHeader.length <= 90) {
                jobTitle = cleanHeader;
            }
            continue;
        }

        if (section === 'summary') {
            const cleanSum = stripLeakedRedactions(line);
            if (cleanSum) summaryLines.push(cleanSum);
            continue;
        }

        if (section === 'skills') {
            const cleanSkillLine = stripLeakedRedactions(line);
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
            const cleanLine = stripLeakedRedactions(line);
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

            if (/^(?:stack|стек|технический\s+стек)\s*:/i.test(cleanLine)) {
                currentExp.stack = cleanLine.replace(/^(?:stack|стек|технический\s+стек)\s*:/i, '').trim();
                continue;
            }

            if (/^[•\-*]\s+/.test(line)) {
                currentExp.bullets.push(cleanLine.replace(/^[•\-*]\s+/, '').trim());
            } else if (!currentExp.overview && currentExp.bullets.length === 0) {
                currentExp.overview = cleanLine;
            } else {
                currentExp.bullets.push(cleanLine);
            }
            continue;
        }

        if (section === 'education') {
            const cleanLine = stripLeakedRedactions(line);
            if (cleanLine) education.push(cleanLine);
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

    if (hasSummary) presentSections.push('summary');
    else missingSections.push(DECLARED_RESUME_SECTIONS[0]);

    if (hasSkills) presentSections.push('skills');
    else missingSections.push(DECLARED_RESUME_SECTIONS[1]);

    if (hasExp) presentSections.push('experience');
    else missingSections.push(DECLARED_RESUME_SECTIONS[2]);

    if (hasEdu) presentSections.push('education');
    else missingSections.push(DECLARED_RESUME_SECTIONS[3]);

    return {
        jobTitle,
        summary: finalSummary,
        skillGroups,
        skills: mergedSkills,
        experience,
        education,
        other,
        presentSections,
        missingSections,
    };
}

export function estimateResumePageCount(structured, templateId = 'classic_ats') {
    if (!structured) return 1;
    let lines = 4;
    if (structured.summary) {
        lines += 2 + Math.ceil(structured.summary.length / 92);
    }
    if (structured.skillGroups?.length) {
        lines += 2 + structured.skillGroups.length;
    } else if (structured.skills?.length) {
        lines += 2 + Math.ceil(structured.skills.join(', ').length / 92);
    }
    if (structured.experience?.length) {
        lines += 2;
        for (const exp of structured.experience) {
            lines += 2;
            if (exp.overview) lines += Math.ceil(exp.overview.length / 92);
            for (const b of exp.bullets || []) {
                lines += Math.max(1, Math.ceil(b.length / 86));
            }
            if (exp.stack) lines += 1;
        }
    }
    if (structured.education?.length) {
        lines += 2 + structured.education.length;
    }
    for (const o of structured.other || []) {
        lines += 2 + (o.lines?.length || 0);
    }
    const capacityPerPage = templateId === 'compact_executive' ? 54 : 46;
    return Math.max(1, Math.ceil(lines / capacityPerPage));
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
    if (structured.education?.length) {
        blocks.push(`EDUCATION\n${structured.education.join('\n')}`);
    }
    for (const o of structured.other || []) {
        if (o.lines?.length) blocks.push(`${o.heading}\n${o.lines.join('\n')}`);
    }

    return blocks.join('\n\n').trim();
}

export function mergeTailoredResumeStructure(origStructured, aiOutput = {}, personalData = null) {
    const cloned = structuredClone(origStructured);
    const addedHighlightLines = new Set();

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
                }
            }
        }
        if (aiParsed.experience.length && cloned.experience.length) {
            for (const aiExp of aiParsed.experience) {
                const matchExp = cloned.experience.find((e) =>
                    e.role.toLowerCase().includes(aiExp.role.slice(0, 15).toLowerCase()) ||
                    aiExp.role.toLowerCase().includes(e.role.slice(0, 15).toLowerCase())
                );
                if (matchExp) {
                    const existingLow = new Set(matchExp.bullets.map((b) => b.toLowerCase()));
                    for (const b of aiExp.bullets) {
                        if (!existingLow.has(b.toLowerCase())) {
                            matchExp.bullets.push(b);
                            addedHighlightLines.add(b.trim());
                        }
                    }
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

        let targetExp = cloned.experience[0] || null;
        if (cloned.experience.length > 1) {
            const bulletTokens = new Set(bullet.toLowerCase().split(/\W+/).filter((t) => t.length >= 2));
            let bestScore = -1;
            for (const exp of cloned.experience) {
                const expText = `${exp.role} ${exp.overview} ${exp.stack} ${exp.bullets.join(' ')}`.toLowerCase();
                let score = 0;
                for (const tok of bulletTokens) {
                    if (expText.includes(tok)) score++;
                }
                if (score > bestScore) {
                    bestScore = score;
                    targetExp = exp;
                }
            }
        }

        if (targetExp) {
            targetExp.bullets.push(bullet);
            existingAllBullets.add(bullet.toLowerCase());
            addedHighlightLines.add(bullet.trim());
        } else {
            cloned.experience.push({
                role: cloned.jobTitle || 'Tailored Highlights',
                dateRange: '',
                overview: '',
                bullets: [bullet],
                stack: '',
            });
            addedHighlightLines.add(bullet.trim());
        }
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
