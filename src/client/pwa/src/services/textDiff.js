/**
 * Computes line-level diff and similarity/drift metrics against an original resume.
 */
export function computeLineDiff(originalText, modifiedText) {
    const a = String(originalText || '').replace(/\r\n/g, '\n').split('\n');
    const b = String(modifiedText || '').replace(/\r\n/g, '\n').split('\n');

    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

    for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
            dp[i][j] = a[i] === b[j]
                ? 1 + dp[i + 1][j + 1]
                : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
    }

    const diff = [];
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
        if (a[i] === b[j]) {
            diff.push({ type: 'unchanged', text: a[i] });
            i++;
            j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
            diff.push({ type: 'removed', text: a[i] });
            i++;
        } else {
            diff.push({ type: 'added', text: b[j] });
            j++;
        }
    }
    while (i < m) {
        diff.push({ type: 'removed', text: a[i++] });
    }
    while (j < n) {
        diff.push({ type: 'added', text: b[j++] });
    }
    return diff;
}

function wordTokens(text) {
    return String(text || '')
        .toLowerCase()
        .replace(/[^a-z0-9\u0400-\u04FF+#.\s-]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);
}

export function computeSimilarityMetrics(originalText, modifiedText) {
    const diff = computeLineDiff(originalText, modifiedText);
    const addedLines = diff.filter((d) => d.type === 'added' && d.text.trim()).length;
    const removedLines = diff.filter((d) => d.type === 'removed' && d.text.trim()).length;

    const origWords = wordTokens(originalText);
    const modWords = wordTokens(modifiedText);

    const origFreq = new Map();
    const modFreq = new Map();
    for (const w of origWords) origFreq.set(w, (origFreq.get(w) || 0) + 1);
    for (const w of modWords) modFreq.set(w, (modFreq.get(w) || 0) + 1);

    let overlap = 0;
    for (const [k, cnt] of origFreq.entries()) {
        overlap += Math.min(cnt, modFreq.get(k) || 0);
    }
    const unionCount = origWords.length + modWords.length - overlap;
    const similarityPct = unionCount > 0 ? Math.round((overlap / unionCount) * 100) : 100;
    const driftPct = Math.max(0, 100 - similarityPct);

    return {
        diff,
        similarityPct,
        driftPct,
        addedLines,
        removedLines,
        wordDelta: modWords.length - origWords.length,
    };
}
