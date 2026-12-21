import { clearAuthToken, ensureDeviceState, getAuthToken, setAuthToken } from '../../../extension/database/crypto.js';
import { requestJson } from './httpClient.js';

export async function ensureBackendDeviceCredentials(baseUrl, { forceRefresh = false } = {}) {
    const cleanBase = String(baseUrl || 'http://localhost:8080').replace(/\/+$/, '');
    const state = await ensureDeviceState();
    let token = forceRefresh ? null : await getAuthToken(cleanBase).catch(() => null);
    if (!token) {
        const res = await requestJson(
            `${cleanBase}/api/devices/register`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pseudonymousId: state.pseudonymous_id }),
            },
            { timeoutMs: 5000, notifyOnError: false }
        );
        token = res.token;
        await setAuthToken(token, cleanBase);
    }
    return { baseUrl: cleanBase, pseudonymousId: state.pseudonymous_id, token };
}

async function withDeviceRetry(baseUrl, fn) {
    const creds = await ensureBackendDeviceCredentials(baseUrl, { forceRefresh: false });
    try {
        return await fn(creds);
    } catch (err) {
        if (err?.status === 401) {
            await clearAuthToken();
            const fresh = await ensureBackendDeviceCredentials(baseUrl, { forceRefresh: true });
            return await fn(fresh);
        }
        throw err;
    }
}

export async function callBackendAiTask(baseUrl, path, payload, { onStage = null, stream = false } = {}) {
    if (!stream || typeof ReadableStream === 'undefined') {
        return withDeviceRetry(baseUrl, (creds) =>
            requestJson(
                `${creds.baseUrl}${path}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Device-Id': creds.pseudonymousId,
                        Authorization: `Bearer ${creds.token}`,
                    },
                    body: JSON.stringify(payload),
                },
                { timeoutMs: 30000, notifyOnError: false }
            )
        );
    }
    let creds = await ensureBackendDeviceCredentials(baseUrl);

    let res = await fetch(`${creds.baseUrl}${path}/stream`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            'X-Device-Id': creds.pseudonymousId,
            Authorization: `Bearer ${creds.token}`,
        },
        body: JSON.stringify(payload),
    });

    if (res.status === 401) {
        await clearAuthToken();
        creds = await ensureBackendDeviceCredentials(baseUrl, { forceRefresh: true });
        res = await fetch(`${creds.baseUrl}${path}/stream`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'text/event-stream',
                'X-Device-Id': creds.pseudonymousId,
                Authorization: `Bearer ${creds.token}`,
            },
            body: JSON.stringify(payload),
        });
    }

    if (!res.ok || !res.body) {
        const bodyText = await res.text().catch(() => '');
        let detail = bodyText;
        try {
            const parsed = JSON.parse(bodyText);
            detail = parsed?.message || detail;
        } catch {
            // plain text fallback
        }
        throw new Error(detail || `Backend AI error (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult = null;

    while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
            let eventName = 'message';
            const dataLines = [];
            for (const line of rawEvent.split('\n')) {
                if (line.startsWith('event:')) eventName = line.slice(6).trim();
                else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
            }
            if (!dataLines.length) continue;
            const parsed = JSON.parse(dataLines.join('\n'));
            if (eventName === 'status' && onStage) {
                onStage(parsed.stage || 'processing');
            } else if (eventName === 'result') {
                finalResult = parsed;
            } else if (eventName === 'error') {
                throw new Error(parsed.message || 'AI streaming failed');
            }
        }
    }

    if (!finalResult) {
        throw new Error('AI stream ended without a result payload.');
    }
    return finalResult;
}

export async function fetchBackendAiHistory(baseUrl, { taskType = null, limit = 50 } = {}) {
    const qs = new URLSearchParams();
    if (taskType) qs.set('taskType', taskType);
    qs.set('limit', String(limit));
    return withDeviceRetry(baseUrl, (creds) =>
        requestJson(
            `${creds.baseUrl}/api/ai/history?${qs.toString()}`,
            {
                headers: {
                    'X-Device-Id': creds.pseudonymousId,
                    Authorization: `Bearer ${creds.token}`,
                },
            },
            { timeoutMs: 5000, notifyOnError: false }
        )
    );
}

export async function sendBackendAiFeedback(baseUrl, callId, rating, note = null) {
    return withDeviceRetry(baseUrl, (creds) =>
        requestJson(
            `${creds.baseUrl}/api/ai/history/${encodeURIComponent(callId)}/feedback`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Device-Id': creds.pseudonymousId,
                    Authorization: `Bearer ${creds.token}`,
                },
                body: JSON.stringify({ rating, note }),
            },
            { timeoutMs: 4000, notifyOnError: false }
        )
    );
}

export async function resetBackendAiSession(baseUrl, sessionId) {
    if (!sessionId) return;
    return withDeviceRetry(baseUrl, (creds) =>
        requestJson(
            `${creds.baseUrl}/api/ai/sessions/reset`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Device-Id': creds.pseudonymousId,
                    Authorization: `Bearer ${creds.token}`,
                },
                body: JSON.stringify({ sessionId }),
            },
            { timeoutMs: 4000, notifyOnError: false }
        )
    );
}
