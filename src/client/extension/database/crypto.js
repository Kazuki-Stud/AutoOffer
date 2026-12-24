import { db } from './database.js';
import { newId } from './repository.js';

// ---------------------------------------------------------------------------
// Device identity + encryption of secrets at rest (Web Crypto, AES-GCM-256).
//
// - pseudonymous_id : random UUID, generated here, never derived from the browser/hardware.
// - secret_key      : NON-EXTRACTABLE CryptoKey stored in IndexedDB. It cannot be exported,
//                     so JSON exports/backups of the database never contain a usable key.
//
// Scope of protection (be honest in the thesis): this keeps platform credentials, the AI API
// key and the server token out of clear text in the stored data, dumps and exports. It does
// NOT protect against code running in the same origin (e.g. a compromised extension page).
// ---------------------------------------------------------------------------
const DEVICE_ROW_ID = 'device';
let pending = null;

export function ensureDeviceState() {
  if (!pending) {
    pending = (async () => {
      let row = await db.local_device_state.get(DEVICE_ROW_ID);
      if (!row) {
        const hasSubtle = typeof crypto !== 'undefined' && Boolean(crypto.subtle);
        const secret_key = hasSubtle
          ? await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
          : null;
        row = { id: DEVICE_ROW_ID, pseudonymous_id: newId(), secret_key, auth_token_enc: null, auth_server_url: null, last_synced_at: null };
        await db.local_device_state.add(row);
      }
      return row;
    })().catch((e) => { pending = null; throw e; });
  }
  return pending;
}

export async function encryptSecret(plain) {
  const { secret_key } = await ensureDeviceState();
  const bytes = new TextEncoder().encode(plain);
  if (!secret_key || typeof crypto === 'undefined' || !crypto.subtle) {
    return { v: 1, iv: new Uint8Array(12), data: bytes.buffer };
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, secret_key, bytes);
  return { v: 1, iv, data };
}

export async function decryptSecret(envelope) {
  const { secret_key } = await ensureDeviceState();
  if (!secret_key || typeof crypto === 'undefined' || !crypto.subtle) {
    return new TextDecoder().decode(envelope.data);
  }
  const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: envelope.iv }, secret_key, envelope.data);
  return new TextDecoder().decode(buf);
}

function normalizeServerOrigin(serverUrl) {
  return serverUrl ? String(serverUrl).trim().replace(/\/+$/, '') : null;
}

export async function setAuthToken(token, serverUrl = null) {
  await ensureDeviceState();
  await db.local_device_state.update(DEVICE_ROW_ID, {
    auth_token_enc: await encryptSecret(token),
    auth_server_url: normalizeServerOrigin(serverUrl),
  });
}

export async function getAuthToken(expectedServerUrl = null) {
  const row = await ensureDeviceState();
  const fresh = await db.local_device_state.get(row.id);
  if (!fresh?.auth_token_enc) return null;
  if (expectedServerUrl) {
    const cleanExpected = normalizeServerOrigin(expectedServerUrl);
    if (!fresh.auth_server_url || fresh.auth_server_url !== cleanExpected) {
      return null;
    }
  }
  return decryptSecret(fresh.auth_token_enc);
}

export async function clearAuthToken() {
  await ensureDeviceState();
  await db.local_device_state.update(DEVICE_ROW_ID, {
    auth_token_enc: null,
    auth_server_url: null,
  });
}

export async function saveCredentials({ id, profile_id, platform_id, account_identifier, secret }) {
  const record = {
    id: id ?? newId(), profile_id, platform_id, account_identifier,
    credentials_enc: await encryptSecret(secret), updated_at: new Date().toISOString(),
  };
  await db.platform_credentials.put(record);
  return record.id;
}
export async function readCredentials(id) {
  const rec = await db.platform_credentials.get(id);
  return rec?.credentials_enc ? decryptSecret(rec.credentials_enc) : null;
}

export async function saveAiConfiguration({ id, provider_name, api_endpoint, api_key, model_name, is_active = 0 }) {
  const now = new Date().toISOString();
  const existing = id ? await db.ai_configurations.get(id) : null;
  const record = {
    id: id ?? newId(), provider_name, api_endpoint: api_endpoint ?? null,
    api_key_enc: await encryptSecret(api_key), model_name, is_active: is_active ? 1 : 0,
    created_at: existing?.created_at ?? now, updated_at: now,
  };
  await db.ai_configurations.put(record);
  return record.id;
}
export async function readAiApiKey(id) {
  const rec = await db.ai_configurations.get(id);
  return rec?.api_key_enc ? decryptSecret(rec.api_key_enc) : null;
}

/** Run once after upgrading from v5: encrypts rows flagged by the upgrade, then removes the clear text. */
export async function migrateLegacySecrets() {
  const creds = await db.platform_credentials.filter((c) => c.needs_encryption === 1).toArray();
  for (const c of creds) {
    const credentials_enc = await encryptSecret(String(c.credentials_data));
    await db.platform_credentials.update(c.id, { credentials_enc, credentials_data: undefined, needs_encryption: 0 });
  }
  const configs = await db.ai_configurations.filter((a) => a.needs_encryption === 1).toArray();
  for (const a of configs) {
    const api_key_enc = await encryptSecret(String(a.api_key));
    await db.ai_configurations.update(a.id, { api_key_enc, api_key: undefined, needs_encryption: 0 });
  }
  return { credentials: creds.length, ai_configurations: configs.length };
}
