export const SUPPORTED_TEXT_DOC_RE = /\.(txt|md|markdown)$/i;
export const SUPPORTED_PDF_RE = /\.pdf$/i;
export const SUPPORTED_DOCX_RE = /\.docx$/i;

export async function extractTextFromFile(file) {
    if (!file) return { text: '', method: 'none' };
    const name = file.name || '';
    const mime = (file.type || '').toLowerCase();

    if (mime.startsWith('text/') || SUPPORTED_TEXT_DOC_RE.test(name)) {
        const text = typeof file.text === 'function' ? await file.text() : '';
        return { text: String(text || '').trim(), method: 'plain' };
    }

    if (mime === 'application/pdf' || SUPPORTED_PDF_RE.test(name)) {
        const pdfjs = await import('pdfjs-dist');
        if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
            try {
                const workerUrl = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
                pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.default;
            } catch {
                // Worker optional when running in bundled/test fallback
            }
        }
        const buf = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
        const pages = [];
        for (let i = 1; i <= doc.numPages; i++) {
            const page = await doc.getPage(i);
            const content = await page.getTextContent();
            const rawItems = (content.items || []).filter((item) => item && typeof item.str === 'string' && item.str.trim());
            const lineBuckets = [];
            for (const item of rawItems) {
                const y = Array.isArray(item.transform) ? item.transform[5] : 0;
                const x = Array.isArray(item.transform) ? item.transform[4] : 0;
                let bucket = lineBuckets.find((b) => Math.abs(b.y - y) <= 3);
                if (!bucket) {
                    bucket = { y, items: [] };
                    lineBuckets.push(bucket);
                }
                bucket.items.push({ x, str: item.str });
            }
            lineBuckets.sort((a, b) => b.y - a.y);
            const lines = lineBuckets
                .map((b) => {
                    b.items.sort((a, c) => a.x - c.x);
                    return b.items.map((it) => it.str.trim()).join(' ').replace(/\s+/g, ' ').trim();
                })
                .filter(Boolean);
            if (lines.length) pages.push(lines.join('\n'));
        }
        return { text: pages.join('\n\n').trim(), method: 'pdfjs' };
    }

    if (
        mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        SUPPORTED_DOCX_RE.test(name)
    ) {
        const mammothModule = await import('mammoth');
        const mammoth = mammothModule.default || mammothModule;
        const buf = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer: buf });
        return { text: String(result?.value || '').trim(), method: 'mammoth' };
    }

    return { text: '', method: 'unsupported' };
}
