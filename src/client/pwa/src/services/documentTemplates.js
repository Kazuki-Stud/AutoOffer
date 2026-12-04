import { escapeHtml } from '../utils/helpers.js';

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

function templateCss(templateId) {
    if (templateId === 'modern_technical') {
        return `
  @page { margin: 15mm; }
  body { font-family: "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; line-height: 1.5; margin: 0; padding: 24px; }
  .hero { border-left: 5px solid #2563eb; padding-left: 14px; margin-bottom: 16px; }
  h1 { font-size: 22pt; margin: 0 0 2px 0; color: #0f172a; }
  .subtitle { font-size: 12.5pt; font-weight: 700; color: #2563eb; margin-bottom: 4px; }
  .contact { font-size: 9pt; color: #475569; }
  h2 { font-size: 10.5pt; text-transform: uppercase; letter-spacing: 0.08em; color: #1d4ed8; border-bottom: 1.5px solid #bfdbfe; padding-bottom: 3px; margin: 16px 0 8px 0; }
  p { font-size: 10pt; margin: 0 0 6px 0; }
  .skill-badge { display: inline-block; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; padding: 2px 8px; border-radius: 4px; font-size: 9pt; margin: 2px 4px 2px 0; }`;
    }
    if (templateId === 'compact_executive') {
        return `
  @page { margin: 12mm; }
  body { font-family: Georgia, "Times New Roman", serif; color: #111827; line-height: 1.4; margin: 0; padding: 18px; }
  .hero { text-align: center; border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 12px; }
  h1 { font-size: 19pt; margin: 0; letter-spacing: 0.03em; }
  .subtitle { font-size: 11pt; font-style: italic; color: #374151; margin: 2px 0; }
  .contact { font-size: 8.8pt; color: #4b5563; }
  h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: 0.08em; color: #111827; border-bottom: 1px solid #d1d5db; padding-bottom: 2px; margin: 12px 0 6px 0; }
  p { font-size: 9.5pt; margin: 0 0 4px 0; }
  .skill-badge { font-size: 9.5pt; margin-right: 8px; }`;
    }
    return `
  @page { margin: 18mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; line-height: 1.5; margin: 0; padding: 24px; }
  .hero { border-bottom: 1.5px solid #cbd5e1; padding-bottom: 10px; margin-bottom: 16px; }
  h1 { font-size: 22pt; margin: 0 0 4px 0; color: #0f172a; }
  .subtitle { font-size: 13pt; font-weight: 600; color: #1d4ed8; margin-bottom: 6px; }
  .contact { font-size: 9.5pt; color: #475569; }
  h2 { font-size: 11.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin: 16px 0 8px 0; }
  p { font-size: 10.5pt; margin: 0 0 6px 0; }
  .skills { font-size: 10.5pt; }`;
}

export function buildResumeHtml({ profile = {}, resume = {}, templateId = 'classic_ats' }) {
    const title = (resume.title || '').trim();
    const summary = (resume.summary || '').trim();
    const plainText = (resume.plain_text || '').trim();
    const skills = Array.isArray(resume.skills) ? resume.skills : [];

    const fullName =
        `${profile.first_name || ''} ${profile.last_name || ''}`.trim() ||
        profile.profile_name ||
        'Candidate';
    const contactLine = [profile.email, profile.phone, profile.location, profile.links]
        .filter(Boolean)
        .join('  |  ');
    const bodyParagraphs = (plainText || summary || '')
        .split(/\r?\n/)
        .map((line) => `<p>${escapeHtml(line) || '&nbsp;'}</p>`)
        .join('');

    const skillsHtml =
        templateId === 'modern_technical'
            ? skills.map((s) => `<span class="skill-badge">${escapeHtml(s)}</span>`).join('')
            : `<p class="skills">${escapeHtml(skills.join(' • '))}</p>`;

    return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(fullName)} - ${escapeHtml(title || 'Resume')}</title>
<style>${templateCss(templateId)}</style>
</head>
<body>
  <div class="hero">
    <h1>${escapeHtml(fullName)}</h1>
    ${title ? `<div class="subtitle">${escapeHtml(title)}</div>` : ''}
    ${contactLine ? `<div class="contact">${escapeHtml(contactLine)}</div>` : ''}
  </div>
  ${summary ? `<h2>Summary</h2><p>${escapeHtml(summary)}</p>` : ''}
  ${skills.length ? `<h2>Skills</h2>${skillsHtml}` : ''}
  <h2>Experience &amp; Details</h2>
  ${bodyParagraphs}
</body>
</html>`;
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
