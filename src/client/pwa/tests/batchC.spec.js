import 'fake-indexeddb/auto';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { db } from '../../extension/database/database.js';
import { saveVacancyFormMap } from '../../extension/database/repository.js';
import { seedDatabase } from '../../extension/database/seed.js';
import AppHeader from '../src/components/AppHeader.vue';
import FormMapPanel from '../src/components/FormMapPanel.vue';
import VacanciesPage from '../src/pages/VacanciesPage.vue';
import { useAppStore } from '../src/stores/appStore.js';

describe('Batch C: 1-Word Header Nav, FormMapPanel & Custom Answers Integration', () => {
    beforeEach(async () => {
        setActivePinia(createPinia());
        localStorage.clear();
        await db.open();
        for (const t of db.tables) {
            await t.clear();
        }
        await seedDatabase();
    });

    it('renders single-word labels for all 8 header navigation items', async () => {
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/vacancies', component: { template: '<div />' } },
                { path: '/applications', component: { template: '<div />' } },
                { path: '/jobs', component: { template: '<div />' } },
                { path: '/platforms', component: { template: '<div />' } },
                { path: '/profile', component: { template: '<div />' } },
                { path: '/ai-history', component: { template: '<div />' } },
                { path: '/settings', component: { template: '<div />' } },
                { path: '/admin', component: { template: '<div />' } },
            ],
        });
        await router.push('/vacancies');
        await router.isReady();

        const wrapper = mount(AppHeader, {
            props: { theme: 'dark', connected: false },
            global: { plugins: [router] },
        });
        const labels = wrapper.findAll('.nav-label-full').map((n) => n.text().trim());
        expect(labels).toEqual(['Vacancies', 'Applications', 'Jobs', 'Platforms', 'Profile', 'History', 'Settings', 'Admin']);
        expect(labels.every((l) => !l.includes(' '))).toBe(true);
    });

    it('FormMapPanel displays multi-step discovered fields and saves custom answers', async () => {
        const store = useAppStore();
        await store.loadProfiles();
        const profId = store.activeProfile.profile_id;
        const vacId = '00000000-0000-4000-8000-000000000c01';

        await saveVacancyFormMap({
            vacancy_id: vacId,
            apply_url: 'https://boards.greenhouse.io/acme/jobs/777',
            status: 'complete',
            total_steps: 2,
            stopped_reason: 'reached_submit',
            steps: [
                {
                    stepIndex: 1,
                    hasNextButton: true,
                    hasTerminalSubmit: false,
                    fields: [
                        { selector: '#email', tag: 'input', type: 'email', label: 'Email', required: true, mappedTo: 'email' },
                    ],
                },
                {
                    stepIndex: 2,
                    hasNextButton: false,
                    hasTerminalSubmit: true,
                    fields: [
                        {
                            selector: '#work_auth',
                            tag: 'select',
                            type: 'select',
                            label: 'EU Work Authorization',
                            required: true,
                            options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }],
                        },
                    ],
                },
            ],
        });
        await store.refreshDisplay();

        const wrapper = mount(FormMapPanel, {
            props: {
                vacancy: { id: vacId, url: 'https://indeed.com/viewjob?jk=777' },
                profileId: profId,
            },
        });

        expect(wrapper.text()).toContain('https://boards.greenhouse.io/acme/jobs/777');
        expect(wrapper.text()).toContain('Step 1');
        expect(wrapper.text()).toContain('Step 2');
        expect(wrapper.text()).toContain('EU Work Authorization');

        const input = wrapper.find('input[aria-label="Custom answer for EU Work Authorization"]');
        await input.setValue('Yes');
        const saveBtns = wrapper.findAll('.aa-unknown-map-actions button').filter((b) => b.text() === 'Save Answer');
        await saveBtns[1].trigger('click');

        await vi.waitFor(() => {
            expect(store.customAnswers).toHaveLength(1);
        });
        expect(wrapper.text()).toContain('Yes (custom rule)');
    });

    it('VacanciesPage shows Form Mapped badge and Probe Forms bulk action', async () => {
        const store = useAppStore();
        const vacId = '00000000-0000-4000-8000-000000000c02';
        await db.local_vacancies.put({
            id: vacId,
            source_host: 'indeed.com',
            full_position_name: 'Mapped Engineer',
            url: 'https://indeed.com/viewjob?jk=c02',
            sync_level: 'none',
            source: 'manual',
            status: 'new',
            skill_ids: [],
            created_at: '2026-11-24T10:00:00.000Z',
            updated_at: '2026-11-24T10:00:00.000Z',
        });
        await saveVacancyFormMap({
            vacancy_id: vacId,
            apply_url: 'https://lever.co/acme/c02',
            status: 'complete',
            total_steps: 1,
            steps: [],
            stopped_reason: 'reached_submit',
        });
        await store.refreshDisplay();

        const router = createRouter({
            history: createMemoryHistory(),
            routes: [{ path: '/vacancies', component: VacanciesPage }],
        });
        await router.push('/vacancies');
        await router.isReady();

        const wrapper = mount(VacanciesPage, { global: { plugins: [router] } });
        expect(wrapper.text()).toContain('Form Mapped');

        await wrapper.find('input[aria-label="Select Mapped Engineer"]').setValue(true);
        expect(wrapper.find('.bulk-action-bar').text()).toContain('Probe Forms (1)');
    });
});
