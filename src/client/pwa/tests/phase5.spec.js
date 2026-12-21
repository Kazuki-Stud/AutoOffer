import 'fake-indexeddb/auto';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { db } from '../../extension/database/database.js';
import { seedDatabase } from '../../extension/database/seed.js';
import AiHistoryPage from '../src/pages/AiHistoryPage.vue';
import ReviewApplyPage from '../src/pages/ReviewApplyPage.vue';
import SettingsPage from '../src/pages/SettingsPage.vue';
import { computeSimilarityMetrics } from '../src/services/textDiff.js';
import { useAppStore } from '../src/stores/appStore.js';

describe('Phase 5: CV Diff, AI History Page, Server-Optional Toggle & Client-Only Vision', () => {
    beforeEach(async () => {
        setActivePinia(createPinia());
        localStorage.clear();
        await db.open();
        for (const t of db.tables) {
            await t.clear();
        }
        await seedDatabase();
    });

    it('computeSimilarityMetrics calculates exact diff and drift percentage', () => {
        const orig = 'Backend Developer\nJava 21 and PostgreSQL\nDocker deployment';
        const mod = 'Backend Developer\nJava 21 and PostgreSQL\nKubernetes and Docker deployment';
        const res = computeSimilarityMetrics(orig, mod);

        expect(res.similarityPct).toBeGreaterThan(60);
        expect(res.similarityPct).toBeLessThan(100);
        expect(res.driftPct).toBe(100 - res.similarityPct);
        expect(res.addedLines).toBe(1);
        expect(res.removedLines).toBe(1);
        expect(res.diff.some((d) => d.type === 'added' && d.text.includes('Kubernetes'))).toBe(true);
    });

    it('AiHistoryPage displays logged AI calls, filters by task, and records feedback', async () => {
        const store = useAppStore();
        await store.recordAiCall({
            task_type: 'cv_tailor',
            execution_path: 'backend',
            model_used: 'gpt-4o',
            template_code: 'add_same_skill_bullets',
            user_prompt: 'Add 2 PostgreSQL bullets',
            response_text: '{"tailored_summary":"Enhanced Java dev"}',
            diff_summary: '84% similar / 16% drift',
            latency_ms: 420,
            prompt_tokens: 150,
            completion_tokens: 90,
        });
        await store.recordAiCall({
            task_type: 'match',
            execution_path: 'local_cosine',
            model_used: 'local-cosine',
            template_code: 'match_score',
            user_prompt: '',
            response_text: '{"score":78}',
        });

        const wrapper = mount(AiHistoryPage);
        expect(wrapper.findAll('.ai-history-card')).toHaveLength(2);
        expect(wrapper.text()).toContain('gpt-4o');
        expect(wrapper.text()).toContain('84% similar / 16% drift');

        await wrapper.find('select[aria-label="Filter by AI task"]').setValue('cv_tailor');
        expect(wrapper.findAll('.ai-history-card')).toHaveLength(1);

        await wrapper.find('button[aria-label="Thumbs up"]').trigger('click');
        await vi.waitFor(() => {
            expect(store.aiHistory.find((h) => h.task_type === 'cv_tailor')?.feedback_rating).toBe(1);
        });
    });

    it('SettingsPage toggles use_backend_ai, saves AI personalization, and ReviewApplyPage gates client vision', async () => {
        const store = useAppStore();
        await store.loadSettings();
        const settingsWrap = mount(SettingsPage);
        const toggle = settingsWrap.find('#use-backend-ai-toggle');
        expect(toggle.element.checked).toBe(true);

        await toggle.setValue(false);
        expect(store.settings.use_backend_ai).toBe(false);

        await settingsWrap.find('#ai-pref-formality').setValue('concise');
        await settingsWrap.find('#ai-pref-level').setValue('senior');
        expect(store.aiPreferences.formality).toBe('concise');
        expect(store.aiPreferences.technicalLevel).toBe('senior');

        const vacancy = {
            id: '00000000-0000-4000-8000-000000000799',
            platform_id: '10000000-0000-4000-8000-000000000001',
            full_position_name: 'Java Backend Engineer',
            description: 'Java, Spring Boot, PostgreSQL, Docker.',
            url: 'https://www.indeed.com/viewjob?jk=799',
            sync_level: 'none',
            source: 'manual',
            status: 'complete',
            skill_ids: [],
            created_at: '2026-11-24T10:00:00.000Z',
            updated_at: '2026-11-24T10:00:00.000Z',
        };
        await db.local_vacancies.put(vacancy);
        await store.loadProfiles();
        await store.saveResume({
            profile_id: store.activeProfile.profile_id,
            title: 'Java Resume',
            plain_text: 'Java and PostgreSQL backend experience.',
            skills: ['Java', 'PostgreSQL'],
        });
        await store.saveAiConfig({
            provider_name: 'openai',
            api_endpoint: 'https://api.openai.com/v1/chat/completions',
            api_key: 'sk-client-vision',
            model_name: 'gpt-4o-mini',
            is_active: 1,
        });
        await store.refreshDisplay();

        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/vacancies', component: { template: '<div />' } },
                { path: '/apply/:vacancyId?', component: ReviewApplyPage },
                { path: '/applications', component: { template: '<div />' } },
            ],
        });
        await router.push(`/apply/${vacancy.id}`);
        await router.isReady();

        const applyWrap = mount(ReviewApplyPage, { global: { plugins: [router] } });
        await applyWrap.find('button[data-step="3"]').trigger('click');
        expect(applyWrap.text()).toContain('Client-Side Vision Assistant');

        await store.updateSetting('use_backend_ai', true);
        await vi.waitFor(() => {
            expect(applyWrap.text()).not.toContain('Client-Side Vision Assistant');
        });
    });
});
