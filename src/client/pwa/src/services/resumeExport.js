import {
    buildCoverLetterHtml,
    buildCoverLetterMarkdown,
    buildResumeHtml,
    buildResumeMarkdown,
    downloadTextArtifact,
} from './documentTemplates.js';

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
