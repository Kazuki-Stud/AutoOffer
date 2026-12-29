import {
    buildCoverLetterHtml,
    buildCoverLetterMarkdown,
    buildResumeHtml,
    buildResumeMarkdown,
    downloadTextArtifact,
    evaluateResumeLayout,
} from './documentTemplates.js';

function normalizeWinAnsi(str) {
    return String(str || '')
        .replace(/[\u2022\u25CF\u25AA]/g, '-')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/\u00A0/g, ' ');
}

function isWinAnsiSafe(str) {
    return /^[\t\n\r\x20-\x7E\xA0-\xFF]*$/.test(normalizeWinAnsi(str));
}

function escapePdfLiteral(str) {
    return normalizeWinAnsi(str)
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)');
}

function wrapPdfLines(text, maxChars) {
    const out = [];
    for (const para of String(text || '').split(/\r?\n/)) {
        const clean = para.trim();
        if (!clean) {
            out.push('');
            continue;
        }
        const words = clean.split(/\s+/);
        let cur = '';
        for (const w of words) {
            const candidate = cur ? `${cur} ${w}` : w;
            if (candidate.length <= maxChars) {
                cur = candidate;
            } else {
                if (cur) out.push(cur);
                cur = w;
            }
        }
        if (cur) out.push(cur);
    }
    return out;
}

export function buildResumePdfBlob({
    profile = {},
    resume = {},
    structuredOverride = null,
    templateId = 'classic_ats',
    targetPages = 0,
} = {}) {
    const layout = evaluateResumeLayout({
        profile,
        resume,
        structuredOverride,
        templateId,
        targetPages,
    });
    const parsed = layout.fittedStructure;
    const fullName =
        `${profile.first_name || ''} ${profile.last_name || ''}`.trim() ||
        profile.profile_name ||
        'Candidate';
    const contact = [profile.email, profile.phone, profile.location, profile.links].filter(Boolean).join(' | ');
    const roleTitle = parsed.jobTitle || '';

    const entries = [];
    const pushWrapped = (text, style, maxChars = 90) => {
        for (const line of wrapPdfLines(text, maxChars)) {
            if (line) entries.push({ text: line, style });
        }
    };

    entries.push({ text: fullName, style: 'h1' });
    if (roleTitle) pushWrapped(roleTitle, 'subtitle', 82);
    if (contact) pushWrapped(contact, 'meta', 92);

    if (parsed.summary) {
        entries.push({ text: 'SUMMARY', style: 'h2' });
        pushWrapped(parsed.summary, 'body', 92);
    }
    if (parsed.skillGroups?.length) {
        entries.push({ text: 'SKILLS', style: 'h2' });
        for (const g of parsed.skillGroups) {
            pushWrapped(`${g.label}: ${g.value}`, 'body', 90);
        }
    } else if (parsed.skills?.length) {
        entries.push({ text: 'SKILLS', style: 'h2' });
        pushWrapped(parsed.skills.join(', '), 'body', 90);
    }
    if (parsed.experience?.length) {
        entries.push({ text: 'EXPERIENCE', style: 'h2' });
        for (const exp of parsed.experience) {
            const head = exp.dateRange ? `${exp.role} (${exp.dateRange})` : exp.role;
            pushWrapped(head, 'h3', 85);
            if (exp.overview) pushWrapped(exp.overview, 'body', 90);
            for (const b of exp.bullets || []) {
                pushWrapped(`- ${b}`, 'bullet', 86);
            }
            if (exp.stack) pushWrapped(`Stack: ${exp.stack}`, 'bold', 90);
        }
    } else if (parsed.unstructured?.length) {
        entries.push({ text: 'EXPERIENCE & DETAILS', style: 'h2' });
        for (const u of parsed.unstructured) {
            pushWrapped(u, 'body', 90);
        }
    }
    if (parsed.education?.length) {
        entries.push({ text: 'EDUCATION', style: 'h2' });
        for (const e of parsed.education) pushWrapped(e, 'body', 90);
    }
    if (parsed.links?.length) {
        entries.push({ text: 'LINKS', style: 'h2' });
        for (const l of parsed.links) pushWrapped(l, 'body', 90);
    }

    const paginateWithScale = (scale) => {
        const marginY = scale < 0.9 ? 34 : 44;
        const marginX = scale < 0.9 ? 38 : 48;
        const topY = 792 - marginY;
        const baseSpec = {
            h1: { font: 'F2', size: 17 * scale, lead: 21 * scale, gapBefore: 0 },
            subtitle: { font: 'F2', size: 11 * scale, lead: 14 * scale, gapBefore: 2 * scale },
            meta: { font: 'F1', size: 9 * scale, lead: 12 * scale, gapBefore: 1 },
            h2: { font: 'F2', size: 10.5 * scale, lead: 14 * scale, gapBefore: 9 * scale },
            h3: { font: 'F2', size: 10 * scale, lead: 13 * scale, gapBefore: 5 * scale },
            bold: { font: 'F2', size: 9.5 * scale, lead: 12.5 * scale, gapBefore: 2 * scale },
            bullet: { font: 'F1', size: 9.5 * scale, lead: 12.5 * scale, gapBefore: 1, x: marginX + 10 },
            body: { font: 'F1', size: 9.5 * scale, lead: 12.5 * scale, gapBefore: 1 },
        };
        const outPages = [[]];
        let y = topY;
        for (const item of entries) {
            const spec = baseSpec[item.style] || baseSpec.body;
            if (y - spec.gapBefore - spec.lead < marginY) {
                outPages.push([]);
                y = topY;
            } else {
                y -= spec.gapBefore;
            }
            outPages[outPages.length - 1].push({
                text: item.text,
                font: spec.font,
                size: Number(spec.size.toFixed(2)),
                x: spec.x || marginX,
                y: Number(y.toFixed(2)),
            });
            y -= spec.lead;
        }
        return outPages;
    };

    const pageLimit = Number(targetPages) || 0;
    const scales = pageLimit > 0 ? [1.0, 0.9, 0.82, 0.74] : [1.0];
    let pages = paginateWithScale(scales[0]);
    for (let i = 1; i < scales.length && pageLimit > 0 && pages.length > pageLimit; i++) {
        pages = paginateWithScale(scales[i]);
    }

    const objects = [];
    const addObj = (body) => {
        objects.push(body);
        return objects.length;
    };

    const catalogId = addObj('');
    const pagesId = addObj('');
    const fontRegId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

    const pageIds = [];
    for (const lines of pages) {
        const ops = ['BT'];
        for (const l of lines) {
            ops.push(`/${l.font} ${l.size} Tf 1 0 0 1 ${l.x} ${l.y} Tm (${escapePdfLiteral(l.text)}) Tj`);
        }
        ops.push('ET');
        const stream = ops.join('\n');
        const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        const pageId = addObj(
            `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
        );
        pageIds.push(pageId);
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

    const bytesOut = [];
    const pushStr = (s) => {
        for (let i = 0; i < s.length; i++) bytesOut.push(s.charCodeAt(i) & 0xff);
    };

    pushStr('%PDF-1.4\n');
    const offsets = [0];
    for (let i = 0; i < objects.length; i++) {
        offsets.push(bytesOut.length);
        pushStr(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
    }
    const xrefOffset = bytesOut.length;
    pushStr(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= objects.length; i++) {
        pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
    return new Blob([new Uint8Array(bytesOut)], { type: 'application/pdf' });
}

export async function buildTailoredResumeFile(payload = {}) {
    const rawBase = (payload?.fileBaseName || '').trim() || 'Resume2';
    const baseWithoutExt = rawBase.replace(/\.[a-z0-9]+$/i, '').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'Resume2';
    const sampleText = [
        payload?.profile?.first_name,
        payload?.profile?.last_name,
        payload?.profile?.location,
        payload?.resume?.summary,
        payload?.resume?.plain_text,
    ].filter(Boolean).join('\n');

    let blob;
    let file_name;
    let mime_type;
    if (isWinAnsiSafe(sampleText)) {
        blob = buildResumePdfBlob(payload);
        file_name = `${baseWithoutExt}.pdf`;
        mime_type = 'application/pdf';
    } else {
        const html = buildResumeHtml(payload);
        blob = new Blob(['\ufeff', html], { type: 'application/msword' });
        file_name = `${baseWithoutExt}.doc`;
        mime_type = 'application/msword';
    }

    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return {
        file_name,
        mime_type,
        blob,
        file_data_b64: btoa(bin),
    };
}

export function buildResumeDocumentHtml(payload) {
    return buildResumeHtml(payload || {});
}

export function exportResumeAsWord(payload) {
    const title = (payload?.resume?.title || '').trim() || 'resume';
    const html = buildResumeHtml(payload || {});
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'resume'}.doc`;
    a.click();
    URL.revokeObjectURL(a.href);
}

export function exportResumeAsMarkdown(payload) {
    const title = (payload?.resume?.title || '').trim() || 'resume';
    const slug = title.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'resume';
    downloadTextArtifact(`${slug}.md`, buildResumeMarkdown(payload || {}));
}

export function exportResumeAsPdf(payload, iframeEl) {
    if (!iframeEl) return;
    const html = buildResumeHtml(payload || {});
    iframeEl.onload = () => {
        iframeEl.contentWindow.focus();
        iframeEl.contentWindow.print();
    };
    iframeEl.srcdoc = html;
}

export function exportCoverLetterAsWord(payload) {
    const html = buildCoverLetterHtml(payload || {});
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cover-letter.doc';
    a.click();
    URL.revokeObjectURL(a.href);
}

export function exportCoverLetterAsMarkdown(payload) {
    downloadTextArtifact('cover-letter.md', buildCoverLetterMarkdown(payload || {}));
}

export function exportCoverLetterAsPdf(payload, iframeEl) {
    if (!iframeEl) return;
    const html = buildCoverLetterHtml(payload || {});
    iframeEl.onload = () => {
        iframeEl.contentWindow.focus();
        iframeEl.contentWindow.print();
    };
    iframeEl.srcdoc = html;
}
