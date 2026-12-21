import 'fake-indexeddb/auto';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { clearAuthToken, getAuthToken, setAuthToken } from '../../extension/database/crypto.js';
import { db } from '../../extension/database/database.js';
import {
    deleteCustomAnswer,
    getVacancyFormMap,
    listCustomAnswers,
    saveVacancyFormMap,
    upsertCustomAnswer,
} from '../../extension/database/repository.js';
import { seedDatabase } from '../../extension/database/seed.js';
import AdminPage from '../src/pages/AdminPage.vue';
import PlatformsPage from '../src/pages/PlatformsPage.vue';
import { buildLocalBackupPayload, importLocalBackup } from '../src/services/bridge.js';
import { useAppStore } from '../src/stores/appStore.js';

describe('Batch A: Schema v10, Token Scoping, Backup Blobs, PlatformsPage & AdminPage', () => {
    const origFetch = globalThis.fetch;

    beforeEach(async () => {
        setActivePinia(createPinia());
        localStorage.clear();
        sessionStorage.clear();
        await db.open();
        for (const table of db.tables) {
            await table.clear();
        }
        await seedDatabase();
    });

    afterEach(() => {
        globalThis.fetch = origFetch;
        vi.restoreAllMocks();
    });

    it('aligns seeded indeed.com permission_status to none and supports Dexie v10 stores', async () => {
        const indeed = await db.platforms_dict.where('code').equals('indeed.com').first();
        expect(indeed.permission_status).toBe('none');

        const vacId = '00000000-0000-4000-8000-000000000a01';
        const profId = '00000000-0000-4000-8000-000000000a02';

        const savedMap = await saveVacancyFormMap({
            vacancy_id: vacId,
            apply_url: 'https://boards.greenhouse.io/acme/jobs/123',
            status: 'complete',
            total_steps: 2,
            steps: [{ stepIndex: 1, fields: [{ selector: '#email', required: true }] }],
            stopped_reason: 'reached_submit',
        });
        expect(savedMap.apply_host).toBe('boards.greenhouse.io');
        expect((await getVacancyFormMap(vacId)).total_steps).toBe(2);

        const ans = await upsertCustomAnswer({
            profile_id: profId,
            question_pattern: 'Years of Java Experience?',
            field_type: 'number',
            answer_value: '5',
        });
        expect(ans.normalized_key).toBe('years of java experience');
        expect(await listCustomAnswers(profId)).toHaveLength(1);

        await deleteCustomAnswer(ans.id);
        expect(await listCustomAnswers(profId)).toHaveLength(0);
    });

    it('scopes auth tokens per server URL and clears them cleanly', async () => {
        await setAuthToken('tok-local', 'http://localhost:8080/');
        expect(await getAuthToken('http://localhost:8080')).toBe('tok-local');
        expect(await getAuthToken('https://prod.example.com')).toBeNull();

        await clearAuthToken();
        expect(await getAuthToken('http://localhost:8080')).toBeNull();
    });

    it('preserves binary resume file Blobs across backup export and import', async () => {
        const profId = '00000000-0000-4000-8000-000000000b01';
        const resId = '00000000-0000-4000-8000-000000000b02';
        const now = new Date().toISOString();
        const bytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]);

        await db.resumes.put({
            id: resId,
            profile_id: profId,
            title: 'PDF Resume',
            plain_text: 'Java Developer',
            file_name: 'cv.pdf',
            mime_type: 'application/pdf',
            file_data: bytes,
            skill_ids: [],
            created_at: now,
            updated_at: now,
        });

        const payload = await buildLocalBackupPayload();
        expect(payload.tables.resumes[0].file_data_b64).toBeTruthy();
        expect(payload.tables.resumes[0].file_data).toBeUndefined();

        await db.resumes.clear();
        const fakeFile = {
            name: 'backup.json',
            text: async () => JSON.stringify(payload),
        };
        await importLocalBackup(fakeFile);

        const restored = await db.resumes.get(resId);
        expect(restored.file_name).toBe('cv.pdf');
        expect(restored.file_data).toBeTruthy();
    });

    it('PlatformsPage filters selectors, edits locally, and rolls back', async () => {
        const store = useAppStore();
        await Promise.all([store.loadPlatforms(), store.loadSelectors()]);

        const wrapper = mount(PlatformsPage);
        await nextTick();

        expect(wrapper.text()).toContain('Indeed');
        expect(wrapper.findAll('.selector-explorer-card').length).toBeGreaterThan(0);

        await wrapper.find('#sel-filter-search').setValue('#text-input-what');
        expect(wrapper.findAll('.selector-explorer-card')).toHaveLength(1);

        const editBtn = wrapper.findAll('.selector-explorer-actions button').find((b) => b.text() === 'Edit Selector');
        await editBtn.trigger('click');

        await wrapper.find('input[aria-label="Edit selector string"]').setValue('input#new-what');
        const saveBtn = wrapper.findAll('.selector-edit-row button').find((b) => b.text() === 'Save');
        await saveBtn.trigger('click');

        await vi.waitFor(() => {
            expect(wrapper.text()).toContain('input#new-what');
        });
        expect(wrapper.text()).toContain('Rollback to Previous');

        await wrapper.find('#sel-filter-search').setValue('input#new-what');
        const rbBtn = wrapper.findAll('.selector-explorer-actions button').find((b) => b.text() === 'Rollback to Previous');
        await rbBtn.trigger('click');

        await vi.waitFor(() => {
            expect(wrapper.text()).toContain('#text-input-what');
        });
    });

    it('AdminPage stores JWT in sessionStorage only and manages platforms & selector queue', async () => {
        globalThis.fetch = vi.fn(async (url, opts = {}) => {
            const u = String(url);
            if (u.endsWith('/api/admin/auth/login')) {
                return new Response(JSON.stringify({ token: 'admin-jwt-123', adminId: 'f0000000-0000-4000-8000-000000000001', username: 'rootadmin' }), { status: 200 });
            }
            if (u.endsWith('/api/admin/platforms') && (!opts.method || opts.method === 'GET')) {
                return new Response(JSON.stringify([{
                    id: '10000000-0000-4000-8000-000000000001',
                    name: 'Indeed',
                    code: 'indeed.com',
                    url: 'https://www.indeed.com',
                    permissionStatus: 'none',
                    permissionReference: null,
                }]), { status: 200 });
            }
            if (u.endsWith('/api/admin/selectors/queue')) {
                return new Response(JSON.stringify([{
                    id: 'c0000000-0000-4000-8000-000000000099',
                    platformCode: 'indeed.com',
                    taskCode: 'parse_vacancy_list',
                    elementTypeCode: 'title',
                    selectorKind: 'css',
                    version: 2,
                    activeSelectorString: '.old-title',
                    proposedSelectorString: '.new-title',
                    createdAt: '2026-11-24T10:00:00Z',
                }]), { status: 200 });
            }
            if (u.includes('/api/admin/removal-requests')) {
                return new Response(JSON.stringify([]), { status: 200 });
            }
            if (u.endsWith('/api/admin/ai/analytics')) {
                return new Response(JSON.stringify({ totalCalls: 0, averageLatencyMs: 0, totalEstimatedCostUsd: 0 }), { status: 200 });
            }
            if (u.includes('/approve')) {
                return new Response(null, { status: 204 });
            }
            return new Response(JSON.stringify({}), { status: 200 });
        });

        const wrapper = mount(AdminPage);
        await wrapper.find('#admin-username').setValue('rootadmin');
        await wrapper.find('#admin-password').setValue('StrongPass123!');
        await wrapper.find('form').trigger('submit.prevent');

        await vi.waitFor(() => {
            expect(sessionStorage.getItem('ao_admin_jwt')).toBe('admin-jwt-123');
        });
        expect(localStorage.getItem('ao_admin_jwt')).toBeNull();
        expect(wrapper.text()).toContain('Signed in: rootadmin');

        const queueTab = wrapper.findAll('button[role="tab"]').find((b) => b.text().includes('Selector Queue'));
        await queueTab.trigger('click');
        await vi.waitFor(() => {
            expect(wrapper.text()).toContain('.new-title');
        });
    });
});
