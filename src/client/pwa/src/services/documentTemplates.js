import { escapeHtml } from '../utils/helpers.js';
import { estimateResumePageCount, parseResumeStructure } from './documentStructure.js';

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
  .exp-block { margin-bottom: 10px; }
  .exp-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 2px; }
  .exp-role { font-weight: 700; font-size: 10pt; color: #111827; }
  .exp-date { font-size: 9pt; color: #1d4ed8; white-space: nowrap; }
  .exp-overview { margin: 2px 0 3px 0; }
  ul.exp-bullets { margin: 3px 0 4px 0; padding-left: 18px; }
  ul.exp-bullets li { margin: 2px 0; font-size: 9.6pt; }
  .exp-stack { font-size: 9.2pt; color: #111827; margin-top: 2px; }
  .skill-group { margin: 2px 0; font-size: 9.6pt; }`;

    if (templateId === 'modern_technical') {
        return `
  @page { margin: 13mm; }${shared}
  body { line-height: 1.4; padding: 18px; }
  .hero { border-left: 4px solid #1d4ed8; padding-left: 12px; margin-bottom: 12px; }
  h1 { font-size: 18pt; }
  .subtitle { font-size: 11pt; }
  h2 { font-size: 10pt; margin: 12px 0 6px 0; }
  p { font-size: 9.6pt; margin: 0 0 4px 0; }
  .skill-badge { display: inline-block; border: 1px solid #1d4ed8; color: #1d4ed8; padding: 1px 7px; border-radius: 4px; font-size: 8.8pt; margin: 2px 4px 2px 0; }`;
    }
    if (templateId === 'compact_executive') {
        return `
  @page { margin: 11mm; }${shared}
  body { line-height: 1.34; padding: 15px; }
  .hero { text-align: center; border-bottom: 1.5px solid #111827; padding-bottom: 7px; margin-bottom: 10px; }
  h1 { font-size: 17pt; }
  .subtitle { font-size: 10.5pt; }
  h2 { font-size: 9.6pt; color: #111827; border-bottom: 1px solid #111827; margin: 10px 0 4px 0; }
  p { font-size: 9.3pt; margin: 0 0 3px 0; }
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

const ADDED_HIGHLIGHT_CSS = `
  .added-line { background: rgba(29, 78, 216, 0.08); border-left: 3px solid #1d4ed8; padding: 2px 6px; border-radius: 2px; }`;

function isLineHighlighted(text, highlightSet) {
    if (!highlightSet.size || !text) return false;
    const clean = text.trim();
    return highlightSet.has(clean) || highlightSet.has(`• ${clean}`) || highlightSet.has(`- ${clean}`);
}

const DOC_HEADINGS = {
    en: { summary: 'Summary', skills: 'Skills', experience: 'Experience', details: 'Experience & Details', education: 'Education', stack: 'Stack' },
    ru: { summary: 'Обо мне', skills: 'Навыки', experience: 'Опыт работы', details: 'Опыт и детали', education: 'Образование', stack: 'Стек' },
    lt: { summary: 'Apie mane', skills: 'Įgūdžiai', experience: 'Darbo patirtis', details: 'Patirtis', education: 'Išsilavinimas', stack: 'Technologijos' },
};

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
        ? structuredClone(structuredOverride)
        : parseResumeStructure(plainText, {
            summary,
            skills,
            profile,
        });

    let estimatedPages = estimateResumePageCount(rawParsed, templateId);
    let summaryDropped = false;
    if (Number(targetPages) === 1 && estimatedPages > 1 && rawParsed.summary) {
        rawParsed.summary = '';
        summaryDropped = true;
        estimatedPages = estimateResumePageCount(rawParsed, templateId);
    }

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
        skillsHtml = rawParsed.skillGroups
            .map((g) => {
                const lineText = `${g.label}: ${g.value}`;
                const cls = isLineHighlighted(lineText, highlightSet) ? 'skill-group added-line' : 'skill-group';
                return `<p class="${cls}"><strong>${escapeHtml(g.label)}:</strong> ${escapeHtml(g.value)}</p>`;
            })
            .join('');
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
                const stackHtml = exp.stack
                    ? `<div class="exp-stack"><strong>${escapeHtml(labels.stack)}:</strong> ${escapeHtml(exp.stack)}</div>`
                    : '';
                return `<div class="exp-block">
  <div class="exp-head"><span class="exp-role">${escapeHtml(exp.role)}</span>${exp.dateRange ? `<span class="exp-date">${escapeHtml(exp.dateRange)}</span>` : ''}</div>
  ${overviewHtml}${bulletsHtml}${stackHtml}
</div>`;
            })
            .join('');
        experienceHtml = `<h2>${escapeHtml(labels.experience)}</h2>${blocks}`;
    } else if (plainText && !rawParsed.summary && !rawParsed.skillGroups?.length && !rawParsed.education?.length) {
        const fallbackBody = plainText
            .split(/\r?\n/)
            .map((line) => `<p${isLineHighlighted(line, highlightSet) ? ' class="added-line"' : ''}>${escapeHtml(line) || '&nbsp;'}</p>`)
            .join('');
        experienceHtml = `<h2>${escapeHtml(labels.details)}</h2>${fallbackBody}`;
    }

    const educationHtml = rawParsed.education?.length
        ? `<h2>${escapeHtml(labels.education)}</h2>${rawParsed.education.map((e) => `<p>${escapeHtml(e)}</p>`).join('')}`
        : '';

    const otherHtml = (rawParsed.other || [])
        .map((o) => `<h2>${escapeHtml(o.heading)}</h2>${o.lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}`)
        .join('');

    const onePageCss = Number(targetPages) === 1
        ? `\n  @page { margin: 10mm; }\n  body { padding: 14px; line-height: 1.32; }\n  h2 { margin: 9px 0 4px 0; }\n  .exp-block { margin-bottom: 7px; }`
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
  ${educationHtml}
  ${otherHtml}
</body>
</html>`;

    return { html, estimatedPages, summaryDropped };
}

export function buildResumeHtml(options = {}) {
    return evaluateResumeLayout(options).html;
}

export function buildResumeMarkdown({ profile = {}, resume = {} }) {
    const fullName =
        `${profile.first_name || ''} ${profile.last_name || ''}`.trim() ||
        profile.profile_name ||
        'Candidate';
    const contact = [profile.email, profile.phone, profile.location, profile.links].filter(Boolean).join(' | ');
    const skills = Array.isArray(resume.skills) ? resume.skills : [];

    return [
        `# ${fullName}`,
        resume.title ? `**${resume.title}**` : '',
        contact,
        '',
        resume.summary ? `## Summary\n${resume.summary}\n` : '',
        skills.length ? `## Skills\n${skills.join(' · ')}\n` : '',
        '## Experience & Details',
        (resume.plain_text || '').trim(),
    ]
        .filter((s) => s !== '')
        .join('\n');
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

export function downloadTextArtifact(filename, content, mimeType = 'text/markdown;charset=utf-8') {
    const blob = new Blob([content], { type: mimeType });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
}
