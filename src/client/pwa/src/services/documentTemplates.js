import { escapeHtml } from '../utils/helpers.js';
import { cloneResumeStructure, fitResumeToTargetPages, parseResumeStructure } from './documentStructure.js';

export const RESUME_TEMPLATES = [
    { id: 'classic_ats', label: 'Classic ATS (Single-Column)' },
    { id: 'modern_technical', label: 'Modern Technical (Accent & Badges)' },
    { id: 'compact_executive', label: 'Compact Executive (Dense)' },
];

export const LETTER_TEMPLATES = [
    { id: 'formal_corporate', label: 'Formal Corporate Letter' },
    { id: 'concise_startup', label: 'Concise Modern Brief' },
    { id: 'technical_impact', label: 'Technical Impact Highlights' },
];

// Single consistent font and max 2 colors (#111827 primary ink, #1d4ed8 accent) across all generated docs
function templateCss(templateId) {
    const shared = `
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; }
  h1 { color: #111827; margin: 0 0 2px 0; }
  .subtitle { color: #1d4ed8; font-weight: 700; margin-bottom: 3px; }
  .contact { font-size: 9pt; color: #111827; }
  h2 { text-transform: uppercase; letter-spacing: 0.05em; color: #1d4ed8; border-bottom: 1px solid #1d4ed8; padding-bottom: 2px; }
  .exp-block { margin-bottom: 11px; }
  .exp-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 2px; }
  .exp-role { font-weight: 700; font-size: 10.2pt; color: #111827; }
  .exp-date { font-size: 9pt; color: #1d4ed8; white-space: nowrap; font-weight: 600; }
  .exp-overview { margin: 2px 0 4px 0; font-size: 9.5pt; }
  ul.exp-bullets { margin: 3px 0 5px 0; padding-left: 18px; }
  ul.exp-bullets li { margin: 2px 0; font-size: 9.5pt; }
  .exp-stack { font-size: 9.1pt; color: #111827; margin-top: 3px; }
  .exp-stack strong { color: #1d4ed8; }
  ul.skill-groups-list { margin: 3px 0 6px 0; padding-left: 18px; }
  ul.skill-groups-list li { margin: 2px 0; font-size: 9.5pt; }
  .skill-group { margin: 2px 0; font-size: 9.5pt; }
  .edu-item { margin: 2px 0; font-size: 9.5pt; }`;

    if (templateId === 'modern_technical') {
        return `
  @page { margin: 13mm; }${shared}
  body { line-height: 1.42; padding: 18px; }
  .hero { border-left: 4px solid #1d4ed8; padding-left: 12px; margin-bottom: 14px; }
  h1 { font-size: 18pt; }
  .subtitle { font-size: 11pt; }
  h2 { font-size: 10pt; margin: 13px 0 7px 0; border-bottom: 1.5px solid #1d4ed8; }
  p { font-size: 9.6pt; margin: 0 0 4px 0; }
  .exp-block { border-left: 2px solid #1d4ed8; padding-left: 10px; }
  .skill-group strong { color: #1d4ed8; }
  .skill-badge { display: inline-block; border: 1px solid #1d4ed8; color: #1d4ed8; padding: 1px 7px; border-radius: 4px; font-size: 8.6pt; margin: 2px 4px 2px 0; }`;
    }
    if (templateId === 'compact_executive') {
        return `
  @page { margin: 11mm; }${shared}
  body { line-height: 1.34; padding: 15px; }
  .hero { text-align: center; border-bottom: 1.5px solid #111827; padding-bottom: 7px; margin-bottom: 10px; }
  h1 { font-size: 17pt; }
  .subtitle { font-size: 10.5pt; color: #111827; }
  h2 { font-size: 9.6pt; color: #111827; border-bottom: 1px solid #111827; margin: 10px 0 4px 0; }
  p { font-size: 9.2pt; margin: 0 0 3px 0; }
  .exp-date { color: #111827; }
  .exp-stack strong { color: #111827; }
  .skill-badge { font-size: 9.2pt; margin-right: 8px; }`;
    }
    return `
  @page { margin: 14mm; }${shared}
  body { line-height: 1.4; padding: 18px; }
  .hero { border-bottom: 1.5px solid #111827; padding-bottom: 8px; margin-bottom: 12px; }
  h1 { font-size: 18pt; }
  .subtitle { font-size: 11pt; }
  h2 { font-size: 10pt; margin: 12px 0 6px 0; }
  p { font-size: 9.6pt; margin: 0 0 4px 0; }
  .skills { font-size: 9.6pt; }`;
}

function formatEducationHtml(line) {
    const clean = String(line || '').trim();
    const sepMatch = clean.match(/^(.+?)\s+([-\u2013\u2014])\s+(.+)$/);
    if (sepMatch) {
        return `<p class="edu-item"><strong>${escapeHtml(sepMatch[1])}</strong> ${escapeHtml(sepMatch[2])} ${escapeHtml(sepMatch[3])}</p>`;
    }
    return `<p class="edu-item">${escapeHtml(clean)}</p>`;
}

const ADDED_HIGHLIGHT_CSS = `
  .added-line { background: rgba(29, 78, 216, 0.08); border-left: 3px solid #1d4ed8; padding: 2px 6px; border-radius: 2px; }`;

function isLineHighlighted(text, highlightSet) {
    if (!highlightSet.size || !text) return false;
    const clean = text.trim();
    return highlightSet.has(clean) || highlightSet.has(`• ${clean}`) || highlightSet.has(`- ${clean}`);
}

const DOC_HEADINGS = {
    en: { summary: 'Summary', skills: 'Skills', experience: 'Experience', details: 'Experience & Details', education: 'Education', links: 'Links', stack: 'Stack' },
    ru: { summary: 'Обо мне', skills: 'Навыки', experience: 'Опыт работы', details: 'Опыт и детали', education: 'Образование', links: 'Ссылки', stack: 'Стек' },
    lt: { summary: 'Apie mane', skills: 'Įgūdžiai', experience: 'Darbo patirtis', details: 'Patirtis', education: 'Išsilavinimas', links: 'Nuorodos', stack: 'Technologijos' },
};

function renderUnstructuredLines(lines, highlightSet) {
    const chunks = [];
    let openList = [];
    const flushList = () => {
        if (!openList.length) return;
        chunks.push(`<ul class="exp-bullets">${openList.join('')}</ul>`);
        openList = [];
    };
    for (const rawLine of lines || []) {
        const clean = String(rawLine || '').trim();
        if (!clean) continue;
        if (/^[•\-*]\s+/.test(clean)) {
            const text = clean.replace(/^[•\-*]\s+/, '').trim();
            openList.push(`<li${isLineHighlighted(text, highlightSet) ? ' class="added-line"' : ''}>${escapeHtml(text)}</li>`);
        } else {
            flushList();
            chunks.push(`<p${isLineHighlighted(clean, highlightSet) ? ' class="added-line"' : ''}>${escapeHtml(clean)}</p>`);
        }
    }
    flushList();
    return chunks.join('');
}

function detectDocLang(text) {
    const src = String(text || '');
    if (/[\u0400-\u04FF]/.test(src)) return 'ru';
    if (/[ąčęėįšųūžĄČĘĖĮŠŲŪŽ]/.test(src)) return 'lt';
    return 'en';
}

export function evaluateResumeLayout({
    profile = {},
    resume = {},
    templateId = 'classic_ats',
    targetPages = 0,
    highlightAddedLines = null,
    structuredOverride = null,
}) {
    const summary = (resume.summary || '').trim();
    const plainText = (resume.plain_text || '').trim();
    const skills = Array.isArray(resume.skills) ? resume.skills : [];
    const highlightSet = highlightAddedLines instanceof Set
        ? highlightAddedLines
        : new Set(Array.isArray(highlightAddedLines) ? highlightAddedLines : []);

    const rawParsed = structuredOverride
        ? cloneResumeStructure(structuredOverride)
        : parseResumeStructure(plainText, {
            summary,
            skills,
            profile,
        });

    const fitRes = fitResumeToTargetPages(rawParsed, templateId, targetPages);
    Object.assign(rawParsed, fitRes.structured);
    const estimatedPages = fitRes.estimatedPages;
    const summaryDropped = fitRes.summaryDropped;
    const trimmedForPageLimit = fitRes.trimmedForPageLimit;

    const langSample = [
        rawParsed.jobTitle,
        rawParsed.summary,
        ...(rawParsed.experience || []).map((e) => `${e.role} ${e.overview} ${(e.bullets || []).join(' ')}`),
        ...(rawParsed.education || []),
        plainText,
    ].join(' ');
    const labels = DOC_HEADINGS[detectDocLang(langSample)] || DOC_HEADINGS.en;

    const fullName =
        `${profile.first_name || ''} ${profile.last_name || ''}`.trim() ||
        profile.profile_name ||
        'Candidate';
    const contactLine = [profile.email, profile.phone, profile.location, profile.links]
        .filter(Boolean)
        .join('  |  ');

    const subtitle = rawParsed.jobTitle || '';

    let skillsHtml = '';
    if (rawParsed.skillGroups?.length) {
        if (templateId === 'modern_technical') {
            skillsHtml = rawParsed.skillGroups
                .map((g) => {
                    const lineText = `${g.label}: ${g.value}`;
                    const cls = isLineHighlighted(lineText, highlightSet) ? 'skill-group added-line' : 'skill-group';
                    const items = g.value.split(/[,•·]+/).map((s) => s.trim()).filter(Boolean);
                    const badges = items.map((s) => `<span class="skill-badge">${escapeHtml(s)}</span>`).join('');
                    return `<div class="${cls}"><strong>${escapeHtml(g.label)}:</strong> ${badges || escapeHtml(g.value)}</div>`;
                })
                .join('');
        } else {
            const listItems = rawParsed.skillGroups
                .map((g) => {
                    const lineText = `${g.label}: ${g.value}`;
                    const cls = isLineHighlighted(lineText, highlightSet) ? ' class="added-line"' : '';
                    return `<li${cls}><strong>${escapeHtml(g.label)}:</strong> ${escapeHtml(g.value)}</li>`;
                })
                .join('');
            skillsHtml = `<ul class="skill-groups-list">${listItems}</ul>`;
        }
    } else if (rawParsed.skills?.length) {
        skillsHtml = templateId === 'modern_technical'
            ? rawParsed.skills.map((s) => `<span class="skill-badge">${escapeHtml(s)}</span>`).join('')
            : `<p class="skills">${escapeHtml(rawParsed.skills.join(' • '))}</p>`;
    }

    const summaryHtml = rawParsed.summary
        ? `<h2>${escapeHtml(labels.summary)}</h2><p${isLineHighlighted(rawParsed.summary, highlightSet) ? ' class="added-line"' : ''}>${escapeHtml(rawParsed.summary)}</p>`
        : '';

    let experienceHtml = '';
    if (rawParsed.experience?.length) {
        const blocks = rawParsed.experience
            .map((exp) => {
                const bulletsHtml = exp.bullets?.length
                    ? `<ul class="exp-bullets">${exp.bullets
                        .map((b) => `<li${isLineHighlighted(b, highlightSet) ? ' class="added-line"' : ''}>${escapeHtml(b)}</li>`)
                        .join('')}</ul>`
                    : '';
                const overviewHtml = exp.overview
                    ? `<p class="exp-overview${isLineHighlighted(exp.overview, highlightSet) ? ' added-line' : ''}">${escapeHtml(exp.overview)}</p>`
                    : '';
                let stackHtml = '';
                if (exp.stack) {
                    const stackLine = `Stack: ${exp.stack}`;
                    const stackCls = isLineHighlighted(stackLine, highlightSet) ? 'exp-stack added-line' : 'exp-stack';
                    if (templateId === 'modern_technical') {
                        const stackPills = exp.stack
                            .split(/[,•·]+/)
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .map((s) => `<span class="skill-badge">${escapeHtml(s)}</span>`)
                            .join('');
                        stackHtml = `<div class="${stackCls}"><strong>${escapeHtml(labels.stack)}:</strong> ${stackPills || escapeHtml(exp.stack)}</div>`;
                    } else {
                        stackHtml = `<div class="${stackCls}"><strong>${escapeHtml(labels.stack)}:</strong> ${escapeHtml(exp.stack)}</div>`;
                    }
                }
                return `<div class="exp-block">
  <div class="exp-head"><span class="exp-role">${escapeHtml(exp.role)}</span>${exp.dateRange ? `<span class="exp-date">${escapeHtml(exp.dateRange)}</span>` : ''}</div>
  ${overviewHtml}${bulletsHtml}${stackHtml}
</div>`;
            })
            .join('');
        experienceHtml = `<h2>${escapeHtml(labels.experience)}</h2>${blocks}`;
    }

    let unstructuredHtml = '';
    if (rawParsed.unstructured?.length) {
        const body = renderUnstructuredLines(rawParsed.unstructured, highlightSet);
        if (body) {
            unstructuredHtml = `<h2>${escapeHtml(labels.details)}</h2>${body}`;
        }
    } else if (!experienceHtml && plainText && !rawParsed.summary && !rawParsed.skillGroups?.length && !rawParsed.education?.length) {
        const fallbackBody = renderUnstructuredLines(plainText.split(/\r?\n/), highlightSet);
        if (fallbackBody) {
            unstructuredHtml = `<h2>${escapeHtml(labels.details)}</h2>${fallbackBody}`;
        }
    }

    const educationHtml = rawParsed.education?.length
        ? `<h2>${escapeHtml(labels.education)}</h2>${rawParsed.education.map((e) => formatEducationHtml(e)).join('')}`
        : '';

    const linksHtml = rawParsed.links?.length
        ? `<h2>${escapeHtml(labels.links)}</h2>${rawParsed.links.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}`
        : '';

    const otherHtml = (rawParsed.other || [])
        .map((o) => `<h2>${escapeHtml(o.heading)}</h2>${o.lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}`)
        .join('');

    const onePageCss = Number(targetPages) > 0
        ? `\n  @page { margin: ${Number(targetPages) === 1 ? '8mm' : '10mm'}; }\n  body { padding: ${Number(targetPages) === 1 ? '10px 14px' : '12px 16px'}; line-height: 1.24; }\n  .hero { margin-bottom: 7px; padding-bottom: 5px; }\n  h1 { font-size: 14.5pt; }\n  .subtitle { font-size: 9.8pt; margin-bottom: 2px; }\n  .contact { font-size: 8.2pt; }\n  h2 { font-size: 9pt; margin: 7px 0 3px 0; }\n  p, ul.exp-bullets li, ul.skill-groups-list li, .skill-group, .exp-overview, .exp-stack, .edu-item { font-size: 8.4pt; line-height: 1.24; margin: 1px 0; }\n  .exp-role { font-size: 9.2pt; }\n  .exp-date { font-size: 8.2pt; }\n  .exp-block { margin-bottom: 6px; }\n  ul.exp-bullets, ul.skill-groups-list { margin: 2px 0 3px 0; padding-left: 15px; }`
        : '';

    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(fullName)} - ${escapeHtml(subtitle || 'Resume')}</title>
<style>${templateCss(templateId)}${onePageCss}${highlightSet.size ? ADDED_HIGHLIGHT_CSS : ''}</style>
</head>
<body>
  <div class="hero">
    <h1>${escapeHtml(fullName)}</h1>
    ${subtitle ? `<div class="subtitle">${escapeHtml(subtitle)}</div>` : ''}
    ${contactLine ? `<div class="contact">${escapeHtml(contactLine)}</div>` : ''}
  </div>
  ${summaryHtml}
  ${skillsHtml ? `<h2>${escapeHtml(labels.skills)}</h2>${skillsHtml}` : ''}
  ${experienceHtml}
  ${unstructuredHtml}
  ${educationHtml}
  ${linksHtml}
  ${otherHtml}
</body>
</html>`;

    return { html, estimatedPages, summaryDropped, trimmedForPageLimit, fittedStructure: rawParsed };
}

export function buildResumeHtml(options = {}) {
    return evaluateResumeLayout(options).html;
}

export function buildResumeMarkdown({ profile = {}, resume = {}, structuredOverride = null }) {
    const fullName =
        `${profile.first_name || ''} ${profile.last_name || ''}`.trim() ||
        profile.profile_name ||
        'Candidate';
    const contact = [profile.email, profile.phone, profile.location, profile.links].filter(Boolean).join(' | ');
    const parsed = structuredOverride || parseResumeStructure(resume.plain_text || '', {
        summary: resume.summary || '',
        skills: Array.isArray(resume.skills) ? resume.skills : [],
        profile,
    });
    const roleHeading = parsed.jobTitle || resume.title || '';

    const parts = [
        `# ${fullName}`,
        roleHeading ? `**${roleHeading}**` : '',
        contact,
    ].filter(Boolean);

    if (parsed.summary) {
        parts.push('', '## Summary', parsed.summary);
    }

    if (parsed.skillGroups?.length) {
        parts.push('', '## Skills', ...parsed.skillGroups.map((g) => `* **${g.label}:** ${g.value}`));
    } else if (parsed.skills?.length) {
        parts.push('', '## Skills', parsed.skills.join(', '));
    }

    if (parsed.experience?.length) {
        parts.push('', '## Experience');
        for (const exp of parsed.experience) {
            parts.push('', `### ${exp.role}`);
            if (exp.dateRange) parts.push(exp.dateRange);
            if (exp.overview) parts.push(exp.overview);
            if (exp.bullets?.length) {
                parts.push('', ...exp.bullets.map((b) => `* ${b}`));
            }
            if (exp.stack) parts.push('', `**Stack:** ${exp.stack}`);
        }
    } else if (parsed.unstructured?.length) {
        parts.push('', '## Experience & Details', ...parsed.unstructured);
    } else if ((resume.plain_text || '').trim()) {
        parts.push('', '## Experience & Details', (resume.plain_text || '').trim());
    }

    if (parsed.education?.length) {
        parts.push('', '## Education', ...parsed.education.map((e) => {
            const m = e.match(/^(.+?)\s+([-\u2013\u2014])\s+(.+)$/);
            return m ? `**${m[1]}** ${m[2]} ${m[3]}` : e;
        }));
    }

    if (parsed.links?.length) {
        parts.push('', '## Links', ...parsed.links);
    }

    return parts.join('\n').trim();
}

export function buildCoverLetterHtml({ profile = {}, vacancyTitle = '', companyName = '', bodyText = '', templateId = 'formal_corporate' }) {
    const fullName =
        `${profile.first_name || ''} ${profile.last_name || ''}`.trim() ||
        profile.profile_name ||
        'Candidate';
    const contactLine = [profile.email, profile.phone, profile.location, profile.links]
        .filter(Boolean)
        .join('  |  ');
    const resolvedBody = String(bodyText || '').replaceAll('[Your Name]', fullName);
    const paragraphs = resolvedBody
        .split(/\r?\n/)
        .map((line) => `<p>${escapeHtml(line) || '&nbsp;'}</p>`)
        .join('');
    const subtitle = [vacancyTitle, companyName].filter(Boolean).join(' · ');

    return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(fullName)} - Cover Letter</title>
<style>${templateCss(templateId === 'concise_startup' ? 'modern_technical' : 'classic_ats')}</style>
</head>
<body>
  <div class="hero">
    <h1>${escapeHtml(fullName)}</h1>
    ${subtitle ? `<div class="subtitle">Re: ${escapeHtml(subtitle)}</div>` : ''}
    ${contactLine ? `<div class="contact">${escapeHtml(contactLine)}</div>` : ''}
  </div>
  ${paragraphs}
</body>
</html>`;
}

export function buildCoverLetterMarkdown({ profile = {}, vacancyTitle = '', companyName = '', bodyText = '' }) {
    const fullName =
        `${profile.first_name || ''} ${profile.last_name || ''}`.trim() ||
        profile.profile_name ||
        'Candidate';
    const contact = [profile.email, profile.phone, profile.location, profile.links].filter(Boolean).join(' | ');
    const subtitle = [vacancyTitle, companyName].filter(Boolean).join(' · ');
    const resolvedBody = String(bodyText || '').replaceAll('[Your Name]', fullName).trim();

    return [
        `# ${fullName}`,
        subtitle ? `**Re: ${subtitle}**` : '',
        contact,
        '',
        resolvedBody,
    ]
        .filter((s) => s !== '')
        .join('\n');
}

export function downloadTextArtifact(filename, content, mimeType = 'text/markdown;charset=utf-8') {
    const blob = new Blob([content], { type: mimeType });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
}
