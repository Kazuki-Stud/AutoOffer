import { db } from '../../../extension/database/database.js';
import { newId, nowIso, setSetting } from '../../../extension/database/repository.js';
import {
    BACKUP_EXCLUDED_TABLES,
    base64ToBlob,
    isSafeHttpUrl,
    optUuid,
} from '../utils/helpers.js';
import { logger } from './logger.js';

export function getExtensionId() {
    return (localStorage.getItem('autooffer_extension_id') || '').trim();
}

export function callExtension(action, payload = {}, timeoutMs = 3500) {
return new Promise((resolve, reject) => {
if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
return reject(
new Error(
'Chrome extension API is unavailable. Open this PWA in Chrome/Chromium on an allowed origin to connect the extension.'
)
);
}
const extId = getExtensionId();
if (!extId) {
return reject(
new Error(
'Chrome Extension ID is missing. Copy it from the extension popup and paste it in Settings.'
)
);
}
let settled = false;
const timer = setTimeout(() => {
if (!settled) {
settled = true;
reject(
new Error(
`Extension timed out after ${timeoutMs}ms during "${action}". Reload the AutoOffer extension at chrome://extensions and retry.`
)
);
}
}, timeoutMs);

        try {
            chrome.runtime.sendMessage(extId, { action, ...payload }, (response) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (chrome.runtime.lastError) {
                    const raw = chrome.runtime.lastError.message || 'Unknown extension runtime error';
                    const msg = raw.includes('Receiving end does not exist')
                        ? `Cannot reach extension "${extId}": it may be disabled, uninstalled, or the Extension ID in Settings is incorrect.`
                        : raw.includes('port closed')
                            ? `Extension did not handle "${action}". Rebuild src/client/extension and click Reload at chrome://extensions, then retry.`
                            : `Extension communication failed (${action}): ${raw}`;
                    return reject(new Error(msg));
                }
                if (!response) {
                    return reject(
                        new Error(
                            `Extension returned no response for "${action}". Reload the extension service worker and try again.`
                        )
                    );
                }
                if (response.status === 'error') {
                    const err = new Error(response.message || `Extension action "${action}" failed.`);
                    if (response.code) err.code = response.code;
                    return reject(err);
                }
                resolve(response.data);
            });
        } catch (err) {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(new Error(`Failed sending "${action}" to extension: ${err.message}`, { cause: err }));
            }
        }
    });
}

export async function detectExtensionStatus() {
const extId = getExtensionId();
const available = typeof chrome !== 'undefined' && Boolean(chrome.runtime?.sendMessage);

    if (!available) {
        return { connected: false, text: 'Standalone Mode · No Extension API', type: 'normal' };
    }
    if (!extId) {
        return { connected: false, text: 'Set Extension ID in Settings', type: 'normal' };
    }

    try {
        await callExtension('get_storage_weight', {}, 2500);
        return { connected: true, text: 'Extension Paired · Ready', type: 'success' };
} catch (err) {
    logger.warn('bridge.detectExtensionStatus', 'Extension unreachable', err);
    return {
        connected: false,
        text: `Extension Unreachable: ${err.message}`,
        type: 'error',
    };
}
}

export function setupExtensionAutoPairing({ onPaired, isConnectedFn } = {}) {
return new Promise((resolve) => {
let resolved = false;
const finish = (id) => {
if (!resolved) {
resolved = true;
resolve(id || null);
}
};

        const handler = async (event) => {
            if (event.source !== window || !event.data) return;
            if (event.data.type === 'AUTOOFFER_EXTENSION_AVAILABLE' && event.data.extensionId) {
                const discoveredId = String(event.data.extensionId).trim();
                if (!discoveredId) return;
                const prevId = getExtensionId();
                localStorage.setItem('autooffer_extension_id', discoveredId);
                finish(discoveredId);
                if (prevId !== discoveredId || !isConnectedFn?.()) {
                    const status = await detectExtensionStatus();
                    if (status.connected && typeof onPaired === 'function') {
                        await onPaired(discoveredId, status);
                    }
                }
            }
        };

        window.addEventListener('message', handler);
        try {
            window.postMessage({ type: 'AUTOOFFER_DISCOVER_EXTENSION' }, window.location.origin);
        } catch (err) {
            logger.warn('bridge.setupExtensionAutoPairing', 'Discovery postMessage failed', err);
        }

        setTimeout(() => finish(getExtensionId()), 400);
    });
}

export async function calculateStorageWeight(isConnected = false) {
if (isConnected) {
try {
return await callExtension('get_storage_weight');
} catch (err) {
logger.warn('bridge.calculateStorageWeight', 'Extension storage check failed; computing locally', err);
}
}
    try {
        const chunks = await Promise.all([
            db.local_vacancies.toArray(),
            db.personal_data.toArray(),
            db.resumes.toArray(),
            db.cover_letters.toArray(),
            db.match_results.toArray(),
            db.applications.toArray(),
            db.platforms_dict.toArray(),
            db.selectors.toArray(),
            db.automation_jobs.toArray(),
            db.autoapply_jobs.toArray(),
            db.vacancy_blacklist.toArray(),
        ]);
        const bytes = new Blob([JSON.stringify(chunks)]).size;
        const formatted = bytes > 1048576
            ? `${(bytes / 1048576).toFixed(2)} MB`
            : `${Math.max(1, Math.round(bytes / 1024))} KB`;
        return { bytes, formatted };
    } catch (err) {
        logger.error('bridge.calculateStorageWeight', err);
        return { bytes: 0, formatted: '0 KB' };
    }
}

export async function syncApplicationsFromBridge(isConnected = false) {
    if (isConnected) {
        try {
            const remoteApps = await callExtension('get_applications');
            if (Array.isArray(remoteApps)) {
                await db.applications.clear();
                if (remoteApps.length) await db.applications.bulkPut(remoteApps);
            }
        } catch (err) {
            logger.warn('bridge.syncApplicationsFromBridge', 'Failed syncing applications from extension', err);
        }
    }
}

export async function mirrorVacanciesToLocalDb(rows, { pruneRemoved = false } = {}) {
    if (!Array.isArray(rows)) return;
    const now = nowIso();

    await db.transaction('rw', [db.local_vacancies, db.applications, db.companies_dict], async () => {
            if (pruneRemoved) {
            const remoteIds = new Set(rows.map((r) => optUuid(r.id)).filter(Boolean));
            const remoteUrls = new Set(rows.map((r) => r.url).filter(Boolean));
            const existing = await db.local_vacancies.toArray();
            for (const loc of existing) {
                if (!remoteIds.has(loc.id) && !remoteUrls.has(loc.url)) {
                    const appCount = await db.applications.where('vacancy_id').equals(loc.id).count();
                    if (appCount === 0) await db.local_vacancies.delete(loc.id);
                }
            }
        }

        for (const v of rows) {
            if (!isSafeHttpUrl(v.url)) continue;
            const platform_id = optUuid(v.platform_id);
            let host = v.source_host ? String(v.source_host).trim() : null;
            if (!platform_id && !host) {
                try {
                    host = new URL(v.url).hostname;
                } catch (err) {
                    logger.warn('bridge.mirrorVacanciesToLocalDb', 'Could not parse vacancy URL host', { url: v.url, error: err?.message });
                }
            }
            if (!platform_id && !host) continue;

            const city_id = optUuid(v.city_id);
            const country_id = city_id ? null : optUuid(v.country_id);
            const region_id = (city_id || country_id) ? null : optUuid(v.region_id);

            const currency_id = optUuid(v.currency_id);
            let salary_from = typeof v.salary_from === 'number' && Number.isFinite(v.salary_from) && v.salary_from >= 0 ? v.salary_from : null;
            let salary_to = typeof v.salary_to === 'number' && Number.isFinite(v.salary_to) && v.salary_to >= 0 ? v.salary_to : null;
            if (!currency_id) {
                salary_from = null;
                salary_to = null;
            } else if (salary_from != null && salary_to != null && salary_from > salary_to) {
                salary_to = salary_from;
            }

            let company_id = optUuid(v.company_id);
            if (v.company_name && String(v.company_name).trim()) {
                const cleanCompany = String(v.company_name).trim().slice(0, 255);
                const existingCompany = await db.companies_dict.where('name').equals(cleanCompany).first();
                if (existingCompany) {
                    company_id = existingCompany.id;
                } else {
                    const targetCompanyId = company_id || newId();
                    await db.companies_dict.put({ id: targetCompanyId, name: cleanCompany, is_verified: 0 });
                    company_id = targetCompanyId;
                }
            }

            const hasDesc = Boolean(v.description && v.description.trim().length > 0);
            const postedAt = v.posted_at && !isNaN(new Date(v.posted_at).getTime()) ? v.posted_at : null;
            const record = {
                id: optUuid(v.id) || newId(),
                platform_id,
                source_host: platform_id ? null : host,
                position_id: optUuid(v.position_id),
                full_position_name: String(v.full_position_name || 'Untitled Position').slice(0, 255),
                company_id,
                address: v.address || null,
                region_id,
                country_id,
                city_id,
                salary_from,
                salary_to,
                currency_id,
                level_id: optUuid(v.level_id),
                work_format_id: optUuid(v.work_format_id),
                employment_type_id: optUuid(v.employment_type_id),
                url: v.url,
                description: hasDesc ? v.description.trim() : null,
                posted_at: postedAt,
                sync_level: ['none', 'url_only', 'full'].includes(v.sync_level) ? v.sync_level : 'none',
                source: v.source === 'manual' ? 'manual' : 'auto',
                status: hasDesc ? (v.status === 'error' ? 'error' : 'complete') : 'new',
                skill_ids: Array.isArray(v.skill_ids) ? [...new Set(v.skill_ids.map(optUuid).filter(Boolean))] : [],
                created_at: v.created_at || now,
                updated_at: v.updated_at || v.created_at || now,
            };

            const byUrl = await db.local_vacancies.where('url').equals(record.url).first();
            if (byUrl && byUrl.id !== record.id) {
                const linkedApps = await db.applications.where('vacancy_id').equals(byUrl.id).count();
                if (linkedApps > 0) {
                    await db.local_vacancies.update(byUrl.id, { ...record, id: byUrl.id });
                    continue;
                }
                await db.local_vacancies.delete(byUrl.id);
            }
            await db.local_vacancies.put(record);
        }
    });
}

export async function saveSingleSetting(key, value, isConnected = false) {
    await setSetting(key, value);
    if (isConnected) {
        await callExtension('save_settings', { settings: { [key]: value } });
    }
}

async function binaryToBase64(data) {
    if (!data) return null;
    const buf = typeof data.arrayBuffer === 'function'
        ? await data.arrayBuffer()
        : (data instanceof ArrayBuffer ? data : (ArrayBuffer.isView(data) ? data.buffer : null));
    if (!buf) return null;
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(bin);
}

export async function buildLocalBackupPayload() {
    const dump = {};
    for (const t of db.tables) {
        if (BACKUP_EXCLUDED_TABLES.has(t.name)) continue;
        const rows = await t.toArray();
        if (t.name === 'resumes' || t.name === 'cover_letters') {
            const encoded = [];
            for (const r of rows) {
                if (r.file_data) {
                    const { file_data, ...rest } = r;
                    const b64 = await binaryToBase64(file_data);
                    encoded.push(b64 ? { ...rest, file_data_b64: b64 } : rest);
                } else {
                    encoded.push(r);
                }
            }
            dump[t.name] = encoded;
        } else {
            dump[t.name] = rows;
        }
    }
    return { exportedAt: nowIso(), schemaVersion: 10, tables: dump };
}

export async function exportLocalBackup() {
    const payload = await buildLocalBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `autooffer-backup-${nowIso().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
}

export async function importLocalBackup(file) {
    let parsed;
    try {
        parsed = JSON.parse(await file.text());
    } catch (err) {
        throw new Error(`Backup file "${file.name}" is not valid JSON: ${err.message}`, { cause: err });
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.tables || typeof parsed.tables !== 'object') {
        throw new Error(
            `Backup file "${file.name}" is missing the "tables" object. Export a new backup from Settings & Sync and retry.`
        );
    }
    await db.transaction('rw', db.tables, async () => {
        for (const [name, rows] of Object.entries(parsed.tables)) {
            if (BACKUP_EXCLUDED_TABLES.has(name) || !Array.isArray(rows)) continue;
            const table = db.tables.find((t) => t.name === name);
            if (!table) continue;
            if (name === 'resumes' || name === 'cover_letters') {
                const restored = rows.map((r) => {
                    if (r && r.file_data_b64) {
                        const { file_data_b64, ...rest } = r;
                        const file_data = base64ToBlob(file_data_b64, rest.mime_type || 'application/octet-stream');
                        return file_data ? { ...rest, file_data } : rest;
                    }
                    return r;
                });
                await table.bulkPut(restored);
            } else {
                await table.bulkPut(rows);
            }
        }
    });
}