import { db } from './database.js';
import { SETTING_KEYS } from './validation.js';

export function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const nowIso = () => new Date().toISOString();

export const PROD_SERVER_URL = 'https://autooffer.23-95-238-107.sslip.io';
export const LOCAL_SERVER_URL = 'http://localhost:8080';
const DEFAULT_SERVER_URL = (typeof globalThis !== 'undefined' && globalThis.location?.protocol === 'https:')
  ? PROD_SERVER_URL
  : LOCAL_SERVER_URL;

export const SPEED_PRESET_TIMINGS = {
  greedy:   { fieldDelayMs: 0,   preSubmitDelayMs: 0,   nextVacancyDelayMs: 0,    pageTimeoutMs: 10000 },
  balanced: { fieldDelayMs: 40,  preSubmitDelayMs: 150, nextVacancyDelayMs: 400,  pageTimeoutMs: 12000 },
  careful:  { fieldDelayMs: 180, preSubmitDelayMs: 600, nextVacancyDelayMs: 1500, pageTimeoutMs: 18000 },
};

export const DEFAULT_SETTINGS = {
  private_use_only: false,
  use_backend_ai: true,
  auto_sync_pwa_on_grab: true,
  submission_mode: 'semi_automated',
  selector_poll_interval_min: 5,
  ai_consent_given_at: null,
  ai_consent_version: null,
  server_base_url: DEFAULT_SERVER_URL,
  autoapply_speed_preset: 'balanced',
  autoapply_field_delay_ms: 40,
  autoapply_pre_submit_delay_ms: 150,
  autoapply_next_vacancy_delay_ms: 400,
  autoapply_page_timeout_ms: 12000,
  autoapply_require_zero_unknown_fields: true,
};

export async function getSetting(key) {
  const row = await db.app_settings.get(key);
  return row ? row.value : DEFAULT_SETTINGS[key];
}

export async function setSetting(key, value) {
  if (!SETTING_KEYS.includes(key)) throw new Error(`unknown setting ${key}`);
  await db.app_settings.put({ key, value, updated_at: nowIso() });
}

export async function recordAiConsent(version = '1.0') {
  await setSetting('ai_consent_given_at', nowIso());
  await setSetting('ai_consent_version', version);
}

export async function hasAiConsent() {
  return (await getSetting('ai_consent_given_at')) !== null;
}

// ---- profiles ---------------------------------------------------------------
export async function ensureDefaultProfile() {
  return db.transaction('rw', db.user_profiles, async () => {
    const def = await db.user_profiles.where('is_default').equals(1).first();
    if (def) return def;
    const any = await db.user_profiles.toCollection().first();
    if (any) {
      await db.user_profiles.update(any.id, { is_default: 1, updated_at: nowIso() });
      return { ...any, is_default: 1 };
    }
    const ts = nowIso();
    const profile = { id: newId(), name: 'Default', is_default: 1, created_at: ts, updated_at: ts };
    await db.user_profiles.add(profile);
    return profile;
  });
}

export async function setDefaultProfile(profileId) {
  await db.transaction('rw', db.user_profiles, async () => {
    if (!(await db.user_profiles.get(profileId))) throw new Error('profile not found');
    await db.user_profiles.toCollection().modify((p) => { p.is_default = p.id === profileId ? 1 : 0; });
  });
}

export async function deleteProfileCascade(profileId) {
  const t = [
    db.user_profiles, db.personal_data, db.resumes, db.cover_letters,
    db.platform_credentials, db.search_preferences, db.applications, db.match_results,
  ];
  await db.transaction('rw', t, async () => {
    const resumeIds = await db.resumes.where('profile_id').equals(profileId).primaryKeys();
    await db.match_results.where('resume_id').anyOf(resumeIds).delete();
    await db.applications.where('profile_id').equals(profileId).delete();
    await db.cover_letters.where('profile_id').equals(profileId).delete();
    await db.resumes.where('profile_id').equals(profileId).delete();
    await db.personal_data.where('profile_id').equals(profileId).delete();
    await db.platform_credentials.where('profile_id').equals(profileId).delete();
    await db.search_preferences.where('profile_id').equals(profileId).delete();
    await db.user_profiles.delete(profileId);
  });
}

export async function deleteResume(resumeId) {
  await db.transaction('rw', [db.resumes, db.applications, db.cover_letters, db.match_results], async () => {
    await db.applications.where('resume_id').equals(resumeId).modify({ resume_id: null });
    await db.cover_letters.where('resume_id').equals(resumeId).modify({ resume_id: null });
    await db.match_results.where('resume_id').equals(resumeId).delete();
    await db.resumes.delete(resumeId);
  });
}

// ---- vacancies --------------------------------------------------------------
export async function deleteVacancy(vacancyId) {
  await db.transaction('rw', [db.local_vacancies, db.applications, db.match_results, db.cover_letters], async () => {
    if ((await db.applications.where('vacancy_id').equals(vacancyId).count()) > 0) {
      throw new Error('vacancy has an application; delete or keep the application first');
    }
    await db.match_results.where('vacancy_id').equals(vacancyId).delete();
    await db.cover_letters.where('vacancy_id').equals(vacancyId).modify({ vacancy_id: null });
    await db.local_vacancies.delete(vacancyId);
  });
}

export async function getOrCreateByName(table, name, extra = {}) {
  const trimmed = String(name).trim();
  return db.transaction('rw', db[table], async () => {
    const found = await db[table].where('name').equals(trimmed).first();
    if (found) return found.id;
    const id = newId();
    await db[table].add({ id, name: trimmed, is_verified: 0, ...extra });
    return id;
  });
}

export async function isUrlBlacklisted(url) {
  const exact = String(url || '');
  if (!exact) return false;
  return Boolean(await db.vacancy_blacklist.where('url').equals(exact).first());
}

export async function addVacanciesToBlacklist(items = []) {
  const ts = nowIso();
  let added = 0;
  await db.transaction('rw', db.vacancy_blacklist, async () => {
    for (const item of items) {
      const exactUrl = String(item?.url || '');
      if (!exactUrl) continue;
      const existing = await db.vacancy_blacklist.where('url').equals(exactUrl).first();
      if (existing) continue;
      await db.vacancy_blacklist.add({
        id: newId(),
        url: exactUrl,
        title: item.title ? String(item.title).slice(0, 255) : null,
        source_host: item.source_host ? String(item.source_host).slice(0, 255) : null,
        created_at: ts,
      });
      added++;
    }
  });
  return added;
}

export async function removeBlacklistEntry(id) {
  await db.vacancy_blacklist.delete(id);
}

export async function removeBlacklistByUrl(url) {
  const exact = String(url || '');
  if (!exact) return false;
  const existing = await db.vacancy_blacklist.where('url').equals(exact).first();
  if (!existing) return false;
  await db.vacancy_blacklist.delete(existing.id);
  return true;
}

export async function clearVacancyBlacklist() {
  await db.vacancy_blacklist.clear();
}

export async function deleteVacanciesBulk(vacancyIds = [], { blacklist = true, deleteDrafts = true } = {}) {
  const uniqueIds = [...new Set((vacancyIds || []).filter(Boolean))];
  let deleted = 0;
  let blacklisted = 0;
  const skippedApplied = [];

  await db.transaction('rw', [db.local_vacancies, db.applications, db.match_results, db.cover_letters, db.vacancy_blacklist], async () => {
    const ts = nowIso();
    for (const vacancyId of uniqueIds) {
      const vac = await db.local_vacancies.get(vacancyId);
      if (!vac) continue;

      const apps = await db.applications.where('vacancy_id').equals(vacancyId).toArray();
      const nonDrafts = apps.filter((a) => a.status !== 'Draft');
      if (nonDrafts.length > 0) {
        skippedApplied.push(vacancyId);
        continue;
      }

      if (apps.length > 0) {
        if (!deleteDrafts) {
          skippedApplied.push(vacancyId);
          continue;
        }
        for (const draftApp of apps) {
          await db.applications.delete(draftApp.id);
        }
      }

      if (blacklist && vac.url) {
        const already = await db.vacancy_blacklist.where('url').equals(vac.url).first();
        if (!already) {
          let host = vac.source_host || null;
          if (!host) {
            try { host = new URL(vac.url).hostname; } catch {}
          }
          await db.vacancy_blacklist.add({
            id: newId(),
            url: vac.url,
            title: vac.full_position_name ? String(vac.full_position_name).slice(0, 255) : null,
            source_host: host ? String(host).slice(0, 255) : null,
            created_at: ts,
          });
          blacklisted++;
        }
      }

      await db.match_results.where('vacancy_id').equals(vacancyId).delete();
      await db.cover_letters.where('vacancy_id').equals(vacancyId).modify({ vacancy_id: null });
      await db.local_vacancies.delete(vacancyId);
      deleted++;
    }
  });

  return { deleted, blacklisted, skippedApplied };
}

export async function saveVacancy(data, { source = 'manual' } = {}) {
  const now = nowIso();
  return db.transaction('rw', [db.local_vacancies, db.vacancy_blacklist], async () => {
      const effectiveSource = data.source || source;
      const blacklistedRow = data.url ? await db.vacancy_blacklist.where('url').equals(data.url).first() : null;
      if (blacklistedRow) {
        if (effectiveSource === 'auto') {
          return null;
        }
        await db.vacancy_blacklist.delete(blacklistedRow.id);
      }

      if (data.id) {
        const existingById = await db.local_vacancies.get(data.id);
        const existingByUrl = await db.local_vacancies.where('url').equals(data.url).first();
        if (existingById) {
          if (existingByUrl && existingByUrl.id !== existingById.id) {
            throw new Error('Another vacancy with this URL already exists.');
          }
          const updated = {
            ...data,
            sync_level: 'none',
            updated_at: now,
          };
          await db.local_vacancies.update(existingById.id, updated);
          return existingById.id;
        }
        if (existingByUrl) {
          throw new Error('A vacancy with this URL already exists.');
        }
        const record = {
          skill_ids: [], status: 'complete', posted_at: null, ...data,
          id: data.id, source: effectiveSource, sync_level: 'none',
          created_at: data.created_at || now, updated_at: now,
        };
        await db.local_vacancies.add(record);
        return record.id;
      }

      const existing = await db.local_vacancies.where('url').equals(data.url).first();
      if (existing) {
        const merged = {
          ...data,
          company_id: data.company_id ?? existing.company_id ?? null,
          posted_at: data.posted_at ?? existing.posted_at ?? null,
          sync_level: 'none',
          updated_at: now,
        };
        await db.local_vacancies.update(existing.id, merged);
        return existing.id;
      }
      const record = {
        skill_ids: [], status: 'complete', posted_at: null, ...data,
        id: newId(), source: effectiveSource, sync_level: 'none', created_at: now, updated_at: now,
      };
      await db.local_vacancies.add(record);
      return record.id;
  });
}

export async function allowedSyncLevel(vacancy) {
  if (await getSetting('private_use_only')) return 'none';
  const platform = vacancy.platform_id ? await db.platforms_dict.get(vacancy.platform_id) : null;
  return platform?.permission_status === 'granted' ? 'full' : 'url_only';
}

export async function markSynced(vacancyId, level) {
  await db.local_vacancies.update(vacancyId, { sync_level: level, updated_at: nowIso() });
}

// ---- AI configurations, matching, cover letters & applications --------------
export async function getActiveAiConfiguration() {
  const active = await db.ai_configurations.where('is_active').equals(1).first();
  if (active) return active;
  const all = await db.ai_configurations.toArray();
  all.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  return all[0] || null;
}

export async function setActiveAiConfiguration(configId) {
  await db.transaction('rw', db.ai_configurations, async () => {
    if (!(await db.ai_configurations.get(configId))) throw new Error('AI configuration not found');
    const now = nowIso();
    await db.ai_configurations.toCollection().modify((cfg) => {
      cfg.is_active = cfg.id === configId ? 1 : 0;
      cfg.updated_at = now;
    });
  });
}

export async function deleteAiConfiguration(configId) {
  await db.ai_configurations.delete(configId);
}

export async function getMatchResult(vacancyId, resumeId) {
  return db.match_results.where('[vacancy_id+resume_id]').equals([vacancyId, resumeId]).first();
}

export async function saveMatchResult({ vacancy_id, resume_id, score, matched_skills, missing_skills, model = null }) {
  return db.transaction('rw', db.match_results, async () => {
    const existing = await db.match_results.where('[vacancy_id+resume_id]').equals([vacancy_id, resume_id]).first();
    const record = {
      id: existing?.id ?? newId(),
      vacancy_id, resume_id, score, matched_skills, missing_skills, model, created_at: nowIso(),
    };
    await db.match_results.put(record);
    return record.id;
  });
}

export async function getCoverLetterForVacancy(profileId, vacancyId, resumeId = null) {
  const candidates = await db.cover_letters.where('vacancy_id').equals(vacancyId).toArray();
  const byProfile = candidates.filter((c) => c.profile_id === profileId);
  if (!byProfile.length) return null;
  if (resumeId) {
    const exact = byProfile.find((c) => c.resume_id === resumeId);
    if (exact) return exact;
  }
  byProfile.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  return byProfile[0];
}

export async function saveCoverLetter({
                                        id = null,
                                        profile_id,
                                        vacancy_id = null,
                                        resume_id = null,
                                        title,
                                        plain_text,
                                        skill_ids = [],
                                        file_name = undefined,
                                        mime_type = undefined,
                                        file_data = undefined,
                                        clear_file = false,
                                      }) {
  const now = nowIso();
  return db.transaction('rw', db.cover_letters, async () => {
    const existing = id ? await db.cover_letters.get(id) : null;
    let nextFileName = file_name !== undefined ? (file_name || null) : (existing?.file_name ?? null);
    let nextMimeType = mime_type !== undefined ? (mime_type || null) : (existing?.mime_type ?? null);
    let nextFileData = file_data !== undefined ? (file_data || null) : (existing?.file_data ?? null);
    if (clear_file) {
      nextFileName = null;
      nextMimeType = null;
      nextFileData = null;
    }
    const record = {
      id: existing?.id ?? id ?? newId(),
      profile_id,
      vacancy_id: vacancy_id ?? existing?.vacancy_id ?? null,
      resume_id: resume_id ?? existing?.resume_id ?? null,
      title: String(title || existing?.title || 'Tailored Cover Letter').trim().slice(0, 150),
      plain_text: String(plain_text || '').trim(),
      file_name: nextFileName,
      mime_type: nextMimeType,
      ...(nextFileData ? { file_data: nextFileData } : {}),
      skill_ids: Array.isArray(skill_ids) ? [...new Set(skill_ids)] : [],
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    await db.cover_letters.put(record);
    return record;
  });
}

export async function createApplication({ profile_id, vacancy_id, resume_id = null, cover_letter_id = null, match_score = null, status = 'Applied' }) {
  return db.transaction('rw', [db.applications, db.local_vacancies, db.resumes], async () => {
    if (!(await db.local_vacancies.get(vacancy_id))) throw new Error('vacancy not found');
    if (resume_id && !(await db.resumes.get(resume_id))) throw new Error('resume not found');
    const now = nowIso();
    const record = {
      id: newId(), profile_id, vacancy_id, resume_id, cover_letter_id, match_score,
      status: status || 'Applied', applied_at: now, status_changed_at: now,
    };
    try {
      await db.applications.add(record);
    } catch (e) {
      if (e?.name === 'ConstraintError') throw new Error('an application for this vacancy already exists');
      throw e;
    }
    return record.id;
  });
}

export async function setApplicationStatus(id, status) {
  await db.applications.update(id, { status, status_changed_at: nowIso() });
}

export async function deleteApplication(id) {
  await db.applications.delete(id);
}

export async function clearDraftApplications(profileId = null, { deleteDraftCoverLetters = false } = {}) {
  let deletedApplications = 0;
  let deletedCoverLetters = 0;

  await db.transaction('rw', [db.applications, db.cover_letters], async () => {
    const allApps = await db.applications.toArray();
    const drafts = allApps.filter((a) => a.status === 'Draft' && (!profileId || a.profile_id === profileId));
    if (!drafts.length) return;

    const draftIds = new Set(drafts.map((d) => d.id));
    const candidateCoverLetterIds = [...new Set(drafts.map((d) => d.cover_letter_id).filter(Boolean))];

    for (const d of drafts) {
      await db.applications.delete(d.id);
      deletedApplications++;
    }

    if (deleteDraftCoverLetters && candidateCoverLetterIds.length > 0) {
      const remainingApps = allApps.filter((a) => !draftIds.has(a.id));
      const stillUsedCoverIds = new Set(remainingApps.map((a) => a.cover_letter_id).filter(Boolean));
      for (const clId of candidateCoverLetterIds) {
        if (!stillUsedCoverIds.has(clId)) {
          const exists = await db.cover_letters.get(clId);
          if (exists) {
            await db.cover_letters.delete(clId);
            deletedCoverLetters++;
          }
        }
      }
    }
  });

  return { deletedApplications, deletedCoverLetters };
}

// ---- selector cache with rollback (US 2.1, 2.2) -----------------------------
export async function applyRegistrySelectors(rows) {
  const now = nowIso();
  let applied = 0;
  await db.transaction('rw', db.selectors, async () => {
    for (const r of rows) {
      const existing = (await db.selectors.where('[platform_id+task_id+element_type_id]')
          .equals([r.platform_id, r.task_id, r.element_type_id]).toArray())
          .find((s) => (s.url_pattern ?? null) === (r.url_pattern ?? null));
      if (!existing) {
        await db.selectors.add({ id: newId(), source: 'registry', is_active: 1, validation_failures: 0, ...r, updated_at: now });
        applied++;
      } else if (r.version > existing.version) {
        await db.selectors.update(existing.id, {
          selector_kind: r.selector_kind, selector_string: r.selector_string, version: r.version,
          previous_selector_string: existing.selector_string, previous_version: existing.version,
          source: 'registry', is_active: 1, validation_failures: 0, updated_at: now,
        });
        applied++;
      }
    }
  });
  return applied;
}

export async function rollbackSelector(id) {
  const s = await db.selectors.get(id);
  if (!s?.previous_selector_string) return false;
  await db.selectors.update(id, {
    selector_string: s.previous_selector_string, version: s.previous_version,
    previous_selector_string: null, previous_version: null,
    validation_failures: (s.validation_failures ?? 0) + 1, updated_at: nowIso(),
  });
  return true;
}

// ---- AI call history (local audit for all execution paths) -----------------
export async function saveAiCallHistoryEntry(entry) {
  const rec = {
    id: entry.id || newId(),
    task_type: String(entry.task_type || 'unknown').slice(0, 32),
    execution_path: String(entry.execution_path || 'client_direct').slice(0, 32),
    provider_name: entry.provider_name || null,
    model_used: String(entry.model_used || 'local-cosine').slice(0, 120),
    template_code: entry.template_code || null,
    user_prompt: entry.user_prompt || '',
    target_id: entry.target_id ? String(entry.target_id).slice(0, 255) : null,
    response_text: String(entry.response_text || '(empty)').trim() || '(empty)',
    diff_summary: entry.diff_summary || null,
    citations: Array.isArray(entry.citations) ? entry.citations : [],
    tools_used: Array.isArray(entry.tools_used) ? entry.tools_used : [],
    prompt_tokens: Number(entry.prompt_tokens) || 0,
    completion_tokens: Number(entry.completion_tokens) || 0,
    estimated_cost_usd: Number(entry.estimated_cost_usd) || 0,
    latency_ms: Number(entry.latency_ms) || 0,
    fallback_used: Boolean(entry.fallback_used),
    feedback_rating: entry.feedback_rating ?? null,
    created_at: entry.created_at || nowIso(),
  };
  await db.ai_call_history.put(rec);
  return rec;
}

export async function listAiCallHistory({ taskType = null, limit = 100 } = {}) {
  const all = await db.ai_call_history.toArray();
  const filtered = taskType ? all.filter((r) => r.task_type === taskType) : all;
  filtered.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  return filtered.slice(0, Math.max(1, limit));
}

export async function updateAiHistoryFeedback(id, rating) {
  const existing = await db.ai_call_history.get(id);
  if (!existing) return false;
  await db.ai_call_history.update(id, { feedback_rating: rating });
  return true;
}

export async function clearAiCallHistory() {
  await db.ai_call_history.clear();
}

// ---- selectors (manual update) ---------------------------------------------
export async function saveSelectorManual(id, selectorString) {
  const existing = await db.selectors.get(id);
  if (!existing) throw new Error('Selector not found');
  const trimmed = String(selectorString || '').trim();
  if (!trimmed) throw new Error('Selector string must not be empty');
  const kind = /^\s*(\/|\(|\.\/)/.test(trimmed) ? 'xpath' : 'css';
  await db.selectors.update(id, {
    previous_selector_string: existing.selector_string,
    previous_version: existing.version,
    selector_string: trimmed,
    selector_kind: kind,
    version: (existing.version ?? 1) + 1,
    source: 'manual',
    is_active: 1,
    updated_at: nowIso(),
  });
  return db.selectors.get(id);
}

// ---- vacancy form maps & custom answers (Phase 1 foundation) ---------------
export async function saveVacancyFormMap({
  vacancy_id,
  apply_url,
  apply_host = null,
  status = 'complete',
  total_steps = 0,
  steps = [],
  stopped_reason = null,
}) {
  const ts = nowIso();
  let host = apply_host;
  if (!host && apply_url) {
    try { host = new URL(apply_url).hostname.replace(/^www\./, '').toLowerCase(); } catch {}
  }
  const existing = await db.vacancy_form_maps.where('vacancy_id').equals(vacancy_id).first();
  const record = {
    id: existing?.id || newId(),
    vacancy_id,
    apply_url,
    apply_host: host || 'unknown',
    status,
    total_steps: Number.isInteger(total_steps) ? total_steps : (Array.isArray(steps) ? steps.length : 0),
    steps_json: typeof steps === 'string' ? steps : JSON.stringify(steps || []),
    stopped_reason: stopped_reason || null,
    probed_at: ts,
    updated_at: ts,
  };
  await db.vacancy_form_maps.put(record);
  return record;
}

export async function getVacancyFormMap(vacancyId) {
  return db.vacancy_form_maps.where('vacancy_id').equals(vacancyId).first();
}

export function normalizeQuestionKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0400-\u04FF]+/g, ' ')
    .trim()
    .slice(0, 255);
}

export async function upsertCustomAnswer({
  id = null,
  profile_id,
  question_pattern,
  field_type = 'text',
  answer_value,
}) {
  const ts = nowIso();
  const pattern = String(question_pattern || '').trim().slice(0, 500);
  const normalized_key = normalizeQuestionKey(pattern);
  if (!normalized_key) throw new Error('Question pattern is required');

  const existing = id
    ? await db.custom_answers.get(id)
    : await db.custom_answers.where('[profile_id+normalized_key]').equals([profile_id, normalized_key]).first();

  const record = {
    id: existing?.id || newId(),
    profile_id,
    question_pattern: pattern,
    normalized_key,
    field_type,
    answer_value: String(answer_value ?? '').trim(),
    updated_at: ts,
  };
  await db.custom_answers.put(record);
  return record;
}

export async function listCustomAnswers(profileId = null) {
  const rows = profileId
    ? await db.custom_answers.where('profile_id').equals(profileId).toArray()
    : await db.custom_answers.toArray();
  rows.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  return rows;
}

export async function deleteCustomAnswer(id) {
  await db.custom_answers.delete(id);
}