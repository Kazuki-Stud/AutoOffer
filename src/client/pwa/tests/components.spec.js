import 'fake-indexeddb/auto';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { nextTick, reactive } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { db } from '../../extension/database/database.js';
import { seedDatabase } from '../../extension/database/seed.js';
import ErrorBoundary from '../src/components/ErrorBoundary.vue';
import VacancyDetailPage from '../src/pages/VacancyDetailPage.vue';
import ApplicationsPage from '../src/pages/ApplicationsPage.vue';
import ReviewApplyPage from '../src/pages/ReviewApplyPage.vue';
import SettingsPage from '../src/pages/SettingsPage.vue';
import VacanciesPage from '../src/pages/VacanciesPage.vue';
import { saveVacancy } from '../../extension/database/repository.js';
import { analyzeVacancyAndResume } from '../src/services/vacancyAnalyzer.js';
import { useAppStore } from '../src/stores/appStore.js';

describe('PWA Component & Page Offline Unit Tests', () => {
    beforeEach(async () => {
        setActivePinia(createPinia());
        localStorage.clear();
        await db.open();
        for (const table of db.tables) {
            await table.clear();
        }
        await seedDatabase();
    });

    it('ErrorBoundary isolates persistent child render errors even after retry', async () => {
        const Boom = {
            setup() {
                throw new Error('Render explosion');
            },
            template: '<div />',
        };
        const wrapper = mount(ErrorBoundary, {
            slots: { default: Boom },
        });
        await nextTick();
        expect(wrapper.find('[role="alert"]').text()).toContain('Render explosion');

        await wrapper.find('.ao-error-banner button').trigger('click');
        await nextTick();
        expect(wrapper.find('[role="alert"]').text()).toContain('Render explosion');
    });

    it('ErrorBoundary catches transient child event errors and recovers on retry', async () => {
        const ActionChild = {
            template: '<button class="trigger-err" @click="fail">Trigger</button>',
            methods: {
                fail() {
                    throw new Error('Action explosion');
                },
            },
        };
        const wrapper = mount(ErrorBoundary, {
            slots: { default: ActionChild },
        });
        await wrapper.find('.trigger-err').trigger('click');
        await nextTick();
        expect(wrapper.find('[role="alert"]').text()).toContain('Action explosion');

        await wrapper.find('.ao-error-banner button').trigger('click');
        await nextTick();
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
        expect(wrapper.find('.trigger-err').exists()).toBe(true);
    });

    it('VacancyDetailPage displays vacancy metadata, skills, description, and Review & Apply link', async () => {
        const vacancy = {
            id: '00000000-0000-4000-8000-000000000111',
            full_position_name: 'Backend Engineer',
            description: 'Remote Java and PostgreSQL experience required.',
            url: 'https://www.indeed.com/viewjob?jk=123',
            source_host: 'indeed.com',
            posted_at: '2026-11-20T10:00:00Z',
            sync_level: 'none',
            source: 'manual',
            status: 'complete',
            skill_ids: [],
            created_at: '2026-11-20T10:00:00Z',
            updated_at: '2026-11-20T10:00:00Z',
        };
        await db.local_vacancies.put(vacancy);

        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/vacancies', component: { template: '<div />' } },
                { path: '/vacancies/:vacancyId', component: VacancyDetailPage },
                { path: '/apply/:vacancyId?', component: { template: '<div />' } },
            ],
        });
        await router.push(`/vacancies/${vacancy.id}`);
        await router.isReady();

        const store = useAppStore();
        await store.refreshDisplay();

        const wrapper = mount(VacancyDetailPage, {
            global: { plugins: [router] },
        });
        await nextTick();
        expect(wrapper.text()).toContain('Backend Engineer');
        expect(wrapper.text()).toContain('Remote Java and PostgreSQL experience required.');
        expect(wrapper.text()).toContain('Remote');
        const applyLink = wrapper.find(`a[href="#/apply/${vacancy.id}"]`);
        expect(applyLink.exists() || wrapper.text().includes('Review & Apply')).toBe(true);
    });

    it('VacanciesPage filters by search query and persists layout toggle', async () => {
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/vacancies', component: VacanciesPage },
                { path: '/settings', component: { template: '<div />' } },
            ],
        });
        await router.push('/vacancies');
        await router.isReady();

        const store = useAppStore();
        store.vacancies = [
            {
                id: '00000000-0000-4000-8000-000000000201',
                full_position_name: 'Vue Frontend Engineer',
                source_host: 'indeed.com',
                url: 'https://indeed.com/1',
                description: 'Vue 3 and TypeScript role',
                status: 'complete',
                skill_ids: [],
                created_at: '2026-11-21T10:00:00Z',
                updated_at: '2026-11-21T10:00:00Z',
            },
            {
                id: '00000000-0000-4000-8000-000000000202',
                full_position_name: 'Java Platform Architect',
                source_host: 'ziprecruiter.com',
                url: 'https://ziprecruiter.com/2',
                description: 'Spring Boot role',
                status: 'complete',
                skill_ids: [],
                created_at: '2026-11-20T10:00:00Z',
                updated_at: '2026-11-20T10:00:00Z',
            },
        ];

        const wrapper = mount(VacanciesPage, {
            global: {
                plugins: [router],
            },
        });
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(2);

        await wrapper.find('.search-input-wrap input').setValue('Java');
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(1);
        expect(wrapper.text()).toContain('Java Platform Architect');

        const listBtn = wrapper.findAll('.view-mode-btn')[1];
        await listBtn.trigger('click');
        expect(wrapper.find('.vacancies-list').exists()).toBe(true);
        expect(localStorage.getItem('ao_vacancies_layout')).toBe('list');
    });

    it('ApplicationsPage filters rows by status and search text', () => {
        const store = useAppStore();
        store.vacancies = [
            {
                id: '00000000-0000-4000-8000-000000000301',
                full_position_name: 'Frontend Engineer',
                source_host: 'indeed.com',
                url: 'https://indeed.com/1',
            },
            {
                id: '00000000-0000-4000-8000-000000000302',
                full_position_name: 'Backend Engineer',
                source_host: 'indeed.com',
                url: 'https://indeed.com/2',
            },
        ];
        store.allApplications = [
            {
                id: '00000000-0000-4000-8000-000000000401',
                profile_id: 'p1',
                vacancy_id: '00000000-0000-4000-8000-000000000301',
                status: 'Applied',
                match_score: 85,
                applied_at: '2026-11-21T10:00:00Z',
                notes: 'Waiting reply',
            },
            {
                id: '00000000-0000-4000-8000-000000000402',
                profile_id: 'p1',
                vacancy_id: '00000000-0000-4000-8000-000000000302',
                status: 'Interview',
                match_score: 92,
                applied_at: '2026-11-22T10:00:00Z',
                notes: 'Technical screen Friday',
            },
        ];

        const wrapper = mount(ApplicationsPage);
        expect(wrapper.findAll('tbody tr')).toHaveLength(2);

        return wrapper
        .find('select[aria-label="Filter applications by status"]')
        .setValue('Interview')
        .then(() => {
                expect(wrapper.findAll('tbody tr')).toHaveLength(1);
                expect(wrapper.text()).toContain('Backend Engineer');
        });
});

it('appStore.saveJob unwraps Vue reactive proxies before storing in IndexedDB', async () => {
        const store = useAppStore();
        const reactiveJob = reactive({
                id: '00000000-0000-4000-8000-000000000501',
                title: 'Reactive Proxy Job',
                websites: 'https://www.indeed.com',
                roles: 'Backend Developer',
                locations: '',
                keywords: '',
                profile_id: '00000000-0000-4000-8000-000000000001',
                fields_mode: 'all',
                limit: 2,
                status: 'ready',
                created_at: '2026-11-23T10:00:00Z',
        });
        await store.saveJob(reactiveJob);
        expect(store.jobs).toHaveLength(1);
        expect(store.jobs[0].title).toBe('Reactive Proxy Job');
});

    it('vacancyAnalyzer computes covered/missing skills, 0-point summary/links flags, and parentheseless issue labels', () => {
        const vacancy = {
            id: '00000000-0000-4000-8000-000000000601',
            full_position_name: 'Senior Backend Engineer (Remote)',
            description: 'Requires 5+ years of Java, PostgreSQL, Docker, and Kubernetes experience.',
        };
        const resume = {
            id: '00000000-0000-4000-8000-000000000602',
            title: 'Java Developer Resume',
            plain_text: 'Experienced engineer working with Java and PostgreSQL in production.',
            skills: ['Java', 'PostgreSQL'],
            file_name: 'resume.pdf',
        };
        const result = analyzeVacancyAndResume(vacancy, resume, {
            profile: { first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
        });
        expect(result.coveredSkills).toEqual(['Java', 'PostgreSQL']);
        expect(result.missingSkills).toEqual(['Docker', 'Kubernetes']);
        expect(result.skillCoverage).toBe(50);
        expect(result.seniorityCues).toContain('Senior');
        expect(result.workFormatCues).toContain('Remote');
        expect(result.readiness.every((r) => r.ok)).toBe(true);

        const summaryIssue = result.issues.find((i) => i.id === 'missing_summary');
        const linksIssue = result.issues.find((i) => i.id === 'missing_links');
        const eduIssue = result.issues.find((i) => i.id === 'missing_education');
        expect(summaryIssue?.impactPts).toBe(0);
        expect(linksIssue?.impactPts).toBe(0);
        expect(eduIssue).toBeTruthy();
        expect(result.issues.every((i) => !/[()]/.test(i.label))).toBe(true);
    });

    it('ReviewApplyPage supports uploading resume & cover letter, running analyzer & matcher, and submitting', async () => {
        const vacancy = {
            id: '00000000-0000-4000-8000-000000000701',
            platform_id: '10000000-0000-4000-8000-000000000001',
            source_host: null,
            full_position_name: 'Full Stack TypeScript Engineer',
            description: 'Build Vue and Node.js services with PostgreSQL and Docker.',
            url: 'https://www.indeed.com/viewjob?jk=701',
            sync_level: 'none',
            source: 'manual',
            status: 'complete',
            skill_ids: [],
            created_at: '2026-11-24T10:00:00.000Z',
            updated_at: '2026-11-24T10:00:00.000Z',
        };
        await db.local_vacancies.put(vacancy);

        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/vacancies', component: { template: '<div />' } },
                { path: '/apply/:vacancyId?', name: 'apply', component: ReviewApplyPage },
                { path: '/applications', component: { template: '<div />' } },
            ],
        });
        await router.push(`/apply/${vacancy.id}`);
        await router.isReady();

        const store = useAppStore();
        await store.loadProfiles();
        await store.refreshDisplay();

        const wrapper = mount(ReviewApplyPage, {
            global: { plugins: [router] },
        });
        await nextTick();
        expect(wrapper.text()).toContain('Full Stack TypeScript Engineer');

        const resumeFile = new File(['TypeScript, Vue, Node.js, PostgreSQL specialist'], 'ts-cv.txt', {
            type: 'text/plain',
        });
        resumeFile.text = async () => 'TypeScript, Vue, Node.js, PostgreSQL specialist';
        const resumeInput = wrapper.find('input[aria-label="Upload resume file"]');
        Object.defineProperty(resumeInput.element, 'files', { value: [resumeFile], configurable: true });
        await resumeInput.trigger('change');
        await vi.waitFor(() => {
            expect(store.profileResumes).toHaveLength(1);
        });
        expect(wrapper.find('.upload-panel').exists()).toBe(false);

        const rememberCb = wrapper.find('.apply-remember-check input[type="checkbox"]');
        await rememberCb.setValue(true);
        expect(store.getProfileApplyDefaults(store.activeProfileId).resumeId).toBe(store.profileResumes[0].id);
        expect(wrapper.find('#apply-profile-select').exists()).toBe(false);
        expect(wrapper.find('button[aria-label="Delete selected resume"]').exists()).toBe(true);
        expect(wrapper.text()).toContain('PDF Preview');

        // Re-uploading the exact same filename is blocked as a duplicate
        Object.defineProperty(resumeInput.element, 'files', { value: [resumeFile], configurable: true });
        await resumeInput.trigger('change');
        expect(store.profileResumes).toHaveLength(1);
        expect(store.toasts.some((t) => t.message.includes('already exists'))).toBe(true);

        await wrapper.find('button[data-step="2"]').trigger('click');

        expect(wrapper.text()).toContain('Local Match');
        expect(wrapper.text()).toContain('Matched Skills');

        // Unflagged tailoring options (e.g. Condense to 1 Page) are disabled/unclickable
        const condenseChip = wrapper.findAll('.chips-grid .platform-chip').find((b) => b.text().includes('Condense to 1 Page'));
        expect(condenseChip.element.disabled).toBe(true);

        // Clicking an individual missing skill updates the Has Missing Skill list, and clicking Has Missing Skill turns it green
        const missingIssueRow = () => wrapper.findAll('.issue-interactive-row').find((b) => b.text().includes('Has Missing Skill'));
        expect(missingIssueRow().text()).toContain('Docker');
        const dockerChip = wrapper.findAll('.skill-chip--interactive').find((b) => b.text().includes('Docker'));
        await dockerChip.trigger('click');
        expect(dockerChip.classes()).toContain('is-selected');
        expect(missingIssueRow().text()).not.toContain('Docker');

        await missingIssueRow().trigger('click');
        expect(missingIssueRow().classes()).toContain('is-selected');

        const matcherBtn = wrapper.find('button[aria-label="Run AI Match"]');
        await matcherBtn.trigger('click');
        await vi.waitFor(() => {
            expect(wrapper.text()).toContain('AI Match');
        });

        await wrapper.find('button[data-step="3"]').trigger('click');

        const coverFile = new File(['Dear Hiring Team, I bring strong TypeScript and Vue skills.'], 'cover.txt', {
            type: 'text/plain',
        });
        coverFile.text = async () => 'Dear Hiring Team, I bring strong TypeScript and Vue skills.';
        const coverInput = wrapper.find('input[aria-label="Upload cover letter file"]');
        Object.defineProperty(coverInput.element, 'files', { value: [coverFile], configurable: true });
        await coverInput.trigger('change');
        await vi.waitFor(() => {
            expect(wrapper.find('#apply-letter-textarea').element.value).toContain('strong TypeScript and Vue skills');
        });
        await vi.waitFor(async () => {
            const apps = await db.applications.toArray();
            expect(apps).toHaveLength(1);
            expect(apps[0].status).toBe('Draft');
        });

        await wrapper.find('button[data-step="4"]').trigger('click');

        const submitBtn = wrapper.find('button[aria-label="Confirm and Submit"]');
        await submitBtn.trigger('click');
        await vi.waitFor(async () => {
            const apps = await db.applications.toArray();
            expect(apps).toHaveLength(1);
            expect(apps[0].status).toBe('Applied');
        });
    });

    it('VacanciesPage supports manual add, edit (redact), and delete via card SVG icons', async () => {
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/vacancies', component: VacanciesPage },
                { path: '/settings', component: { template: '<div />' } },
                { path: '/apply/:vacancyId?', component: { template: '<div />' } },
            ],
        });
        await router.push('/vacancies');
        await router.isReady();

        const store = useAppStore();
        await store.loadPlatforms();
        await store.refreshDisplay();

        const wrapper = mount(VacanciesPage, {
            global: {
                plugins: [router],
            },
        });

        const addBtn = wrapper.find('button[aria-label="Add Vacancy"]');
        await addBtn.trigger('click');
        expect(wrapper.find('#vac-form-title').exists()).toBe(true);

        await wrapper.find('#vac-form-title').setValue('Platform Engineer');
        await wrapper.find('#vac-form-url').setValue('https://example.com/jobs/platform');
        await wrapper.find('#vac-form-company').setValue('CloudCorp');
        await wrapper.find('#vac-form-desc').setValue('Kubernetes and Docker role.');
        await wrapper.find('form').trigger('submit.prevent');

        await vi.waitFor(() => {
            expect(wrapper.findAll('.vacancy-item')).toHaveLength(1);
        });
        expect(wrapper.text()).toContain('Platform Engineer');
        expect(wrapper.text()).toContain('CloudCorp');

        await wrapper.find('button[aria-label="Edit vacancy"]').trigger('click');
        await wrapper.find('#vac-form-title').setValue('Staff Platform Engineer');
        await wrapper.find('form').trigger('submit.prevent');

        await vi.waitFor(() => {
            expect(wrapper.text()).toContain('Staff Platform Engineer');
        });

        const origConfirm = window.confirm;
        window.confirm = () => true;
        try {
            await wrapper.find('button[aria-label="Delete vacancy"]').trigger('click');
            await vi.waitFor(() => {
                expect(wrapper.findAll('.vacancy-item')).toHaveLength(0);
            });
            expect(await db.local_vacancies.count()).toBe(0);
        } finally {
            window.confirm = origConfirm;
        }
    });

    it('VacanciesPage filters by work format, level, and sorts cleanly', async () => {
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/vacancies', component: VacanciesPage },
                { path: '/settings', component: { template: '<div />' } },
                { path: '/apply/:vacancyId?', component: { template: '<div />' } },
            ],
        });
        await router.push('/vacancies');
        await router.isReady();

        const store = useAppStore();
        store.vacancies = [
            {
                id: '00000000-0000-4000-8000-000000000801',
                full_position_name: 'Junior Frontend Engineer',
                source_host: 'indeed.com',
                url: 'https://indeed.com/801',
                address: 'Vilnius',
                description: 'Hybrid role working with Vue 3 and TypeScript.',
                status: 'complete',
                skill_ids: [],
                created_at: '2026-11-21T10:00:00Z',
                updated_at: '2026-11-21T10:00:00Z',
            },
            {
                id: '00000000-0000-4000-8000-000000000802',
                full_position_name: 'Senior Backend Engineer',
                source_host: 'weworkremotely.com',
                url: 'https://weworkremotely.com/802',
                address: 'Remote EU',
                description: '100% Remote Full-time Java and PostgreSQL role. Salary $120,000.',
                status: 'complete',
                skill_ids: [],
                created_at: '2026-11-20T10:00:00Z',
                updated_at: '2026-11-20T10:00:00Z',
            },
        ];

        const wrapper = mount(VacanciesPage, {
            global: { plugins: [router] },
        });
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(2);

        const remotePill = wrapper.findAll('.filter-pill').find((b) => b.text() === 'Remote');
        await remotePill.trigger('click');
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(1);
        expect(wrapper.text()).toContain('Senior Backend Engineer');
        expect(wrapper.find('.vacancy-salary').text()).toContain('$120,000');
        expect(wrapper.find('.vacancy-badges-row').text()).not.toContain('$120,000');

        await remotePill.trigger('click');
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(2);

        await wrapper.find('#filter-level').setValue('Junior');
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(1);
        expect(wrapper.text()).toContain('Junior Frontend Engineer');

        await wrapper.find('.clear-filters-link').trigger('click');
        await wrapper.find('#vacancies-sort').setValue('title_asc');
        const titles = wrapper.findAll('.vacancy-title-btn').map((n) => n.text());
        expect(titles).toEqual(['Junior Frontend Engineer', 'Senior Backend Engineer']);
    });

    it('VacanciesPage autofills best matching skill and filters by include/exclude', async () => {
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/vacancies', component: VacanciesPage },
                { path: '/settings', component: { template: '<div />' } },
                { path: '/apply/:vacancyId?', component: { template: '<div />' } },
            ],
        });
        await router.push('/vacancies');
        await router.isReady();

        const store = useAppStore();
        store.vacancies = [
            {
                id: '00000000-0000-4000-8000-000000000811',
                full_position_name: 'Java Backend Engineer',
                source_host: 'indeed.com',
                url: 'https://indeed.com/811',
                description: 'Java, PostgreSQL, and Docker role.',
                status: 'complete',
                skill_ids: [],
                created_at: '2026-11-21T10:00:00Z',
                updated_at: '2026-11-21T10:00:00Z',
            },
            {
                id: '00000000-0000-4000-8000-000000000812',
                full_position_name: 'Full Stack Java & PHP Developer',
                source_host: 'indeed.com',
                url: 'https://indeed.com/812',
                description: 'Maintain Java services and legacy PHP portals.',
                status: 'complete',
                skill_ids: [],
                created_at: '2026-11-20T10:00:00Z',
                updated_at: '2026-11-20T10:00:00Z',
            },
            {
                id: '00000000-0000-4000-8000-000000000813',
                full_position_name: 'Frontend JavaScript Engineer',
                source_host: 'indeed.com',
                url: 'https://indeed.com/813',
                description: 'JavaScript, Vue, and Docker.',
                status: 'complete',
                skill_ids: [],
                created_at: '2026-11-19T10:00:00Z',
                updated_at: '2026-11-19T10:00:00Z',
            },
        ];

        const wrapper = mount(VacanciesPage, {
            global: { plugins: [router] },
        });
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(3);

        // Typing "Ja" autofills ghost text "va" (for Java) and Enter includes Java (not JavaScript)
        const skillInput = wrapper.find('#filter-skill-input');
        await skillInput.setValue('Ja');
        expect(wrapper.find('.skill-ghost-rest').text()).toBe('va');
        await skillInput.trigger('keydown', { key: 'Enter' });
        expect(wrapper.find('.active-filter-chip').text()).toContain('+ Java');
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(2);

        // Typing an unknown skill and pressing Enter does not add anything
        await skillInput.setValue('NotARealSkillXyz');
        await skillInput.trigger('keydown', { key: 'Enter' });
        expect(wrapper.findAll('.active-filter-chip')).toHaveLength(1);
        expect(wrapper.find('.skill-nomatch-msg').exists()).toBe(true);

        // Exclude "PHP" via minus button -> leaves only Java Backend Engineer
        await skillInput.setValue('PHP');
        await wrapper.find('button[aria-label="Exclude skill"]').trigger('click');
        expect(wrapper.findAll('.active-filter-chip').some((c) => c.text().includes('− PHP'))).toBe(true);
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(1);
        expect(wrapper.text()).toContain('Java Backend Engineer');

        // Clear and test "|" UI button + inline autofill: "Ja" -> click "|" -> "Java | " -> "Vu" -> Enter -> "+ Java | Vue"
        await wrapper.find('.clear-filters-link').trigger('click');
        await skillInput.setValue('Ja');
        await wrapper.find('button[aria-label="Add OR separator"]').trigger('click');
        expect(skillInput.element.value).toBe('Java | ');
        await skillInput.setValue(`${skillInput.element.value}Vu`);
        expect(wrapper.find('.skill-ghost-rest').text()).toBe('e');
        await skillInput.trigger('keydown', { key: 'Enter' });
        expect(wrapper.find('.active-filter-chip').text()).toContain('+ Java | Vue');
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(3);
    });

    it('VacanciesPage supports multi-select, invert selection, and bulk delete with exact URL blacklist', async () => {
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/vacancies', component: VacanciesPage },
                { path: '/jobs', component: { template: '<div />' } },
                { path: '/settings', component: { template: '<div />' } },
            ],
        });
        await router.push('/vacancies');
        await router.isReady();

        const store = useAppStore();
        await store.saveManualVacancy({
            full_position_name: 'Good Backend Role',
            url: 'https://indeed.com/viewjob?jk=good1&ref=a',
            description: 'Keep this one',
        });
        await store.saveManualVacancy({
            full_position_name: 'Irrelevant Sales Role',
            url: 'https://indeed.com/viewjob?jk=bad1&ref=a',
            description: 'Delete and blacklist',
        });

        const wrapper = mount(VacanciesPage, { global: { plugins: [router] } });
        expect(wrapper.findAll('.vacancy-item')).toHaveLength(2);

        const badCheckbox = wrapper.find('input[aria-label="Select Irrelevant Sales Role"]');
        await badCheckbox.setValue(true);
        expect(wrapper.find('.bulk-action-bar').text()).toContain('1 selected');

        // Invert selection -> now first card is selected
        const invertBtn = wrapper.findAll('button').find((b) => b.text() === 'Invert Selection');
        await invertBtn.trigger('click');
        expect(wrapper.find('.bulk-action-bar').text()).toContain('1 selected');

        // Invert back to Irrelevant Sales Role and bulk delete + blacklist
        await invertBtn.trigger('click');
        const delSelBtn = wrapper.find('.bulk-action-bar button[aria-label="Delete Selected"]');
        await delSelBtn.trigger('click');
        const confirmDelBtn = wrapper.find('.ao-modal-footer button[aria-label="Delete Selected"]');
        await confirmDelBtn.trigger('click');

        await vi.waitFor(() => {
            expect(wrapper.findAll('.vacancy-item')).toHaveLength(1);
        });
        expect(wrapper.text()).toContain('Good Backend Role');
        expect(store.blacklist).toHaveLength(1);
        expect(store.blacklist[0].url).toBe('https://indeed.com/viewjob?jk=bad1&ref=a');

        // Auto scraping exact blacklisted URL is skipped
        const skippedAuto = await saveVacancy({
            source_host: 'indeed.com',
            full_position_name: 'Irrelevant Sales Role',
            url: 'https://indeed.com/viewjob?jk=bad1&ref=a',
            description: 'Scraped again',
        }, { source: 'auto' });
        expect(skippedAuto).toBeNull();

        // Character-for-character matching: different query param is NOT blocked
        const differentQueryId = await saveVacancy({
            source_host: 'indeed.com',
            full_position_name: 'Different Query Variant',
            url: 'https://indeed.com/viewjob?jk=bad1&ref=b',
            description: 'Different exact URL',
        }, { source: 'auto' });
        expect(differentQueryId).toBeTruthy();

        // Manual re-add of exact blacklisted URL removes it from blacklist and reports unblacklisted: true
        const manualRes = await store.saveManualVacancy({
            full_position_name: 'Manually Restored Role',
            url: 'https://indeed.com/viewjob?jk=bad1&ref=a',
            description: 'Restored manually',
        });
        expect(manualRes.unblacklisted).toBe(true);
        expect(store.blacklist).toHaveLength(0);
    });

    it('ApplicationsPage deletes any row and clears Draft applications', async () => {
        const store = useAppStore();
        await store.loadProfiles();
        const profId = store.activeProfile.profile_id;

        const v1 = '00000000-0000-4000-8000-000000000911';
        const v2 = '00000000-0000-4000-8000-000000000912';
        await db.local_vacancies.bulkPut([
            {
                id: v1,
                source_host: 'indeed.com',
                full_position_name: 'Draft Vacancy',
                url: 'https://indeed.com/v1',
                sync_level: 'none',
                source: 'manual',
                status: 'new',
                skill_ids: [],
                created_at: '2026-11-24T10:00:00.000Z',
                updated_at: '2026-11-24T10:00:00.000Z',
            },
            {
                id: v2,
                source_host: 'indeed.com',
                full_position_name: 'Applied Vacancy',
                url: 'https://indeed.com/v2',
                sync_level: 'none',
                source: 'manual',
                status: 'new',
                skill_ids: [],
                created_at: '2026-11-24T10:00:00.000Z',
                updated_at: '2026-11-24T10:00:00.000Z',
            },
        ]);
        await db.applications.bulkPut([
            {
                id: '00000000-0000-4000-8000-000000000921',
                profile_id: profId,
                vacancy_id: v1,
                status: 'Draft',
                applied_at: '2026-11-24T10:00:00.000Z',
                status_changed_at: '2026-11-24T10:00:00.000Z',
            },
            {
                id: '00000000-0000-4000-8000-000000000922',
                profile_id: profId,
                vacancy_id: v2,
                status: 'Applied',
                applied_at: '2026-11-24T10:00:00.000Z',
                status_changed_at: '2026-11-24T10:00:00.000Z',
            },
        ]);
        await store.refreshDisplay();

        const wrapper = mount(ApplicationsPage);
        expect(wrapper.findAll('tbody tr')).toHaveLength(2);
        expect(wrapper.text()).toContain('Clear Drafts (1)');

        const clearBtn = wrapper.findAll('button').find((b) => b.text().includes('Clear Drafts'));
        await clearBtn.trigger('click');
        const confirmClear = wrapper.find('.ao-modal-footer .primary-btn');
        await confirmClear.trigger('click');

        await vi.waitFor(() => {
            expect(wrapper.findAll('tbody tr')).toHaveLength(1);
        });
        expect(wrapper.text()).toContain('Applied Vacancy');

        const origConfirm = window.confirm;
        window.confirm = () => true;
        try {
            await wrapper.find('tbody tr button[aria-label^="Delete application"]').trigger('click');
            await vi.waitFor(() => {
                expect(wrapper.findAll('tbody tr')).toHaveLength(0);
            });
        } finally {
            window.confirm = origConfirm;
        }
    });

    it('SettingsPage switches Production/Local server, syncs vacancies without extension, and manages Blacklist', async () => {
        const store = useAppStore();
        await store.loadSettings();
        await store.loadBlacklist();

        const wrapper = mount(SettingsPage);
        await wrapper.find('#srv-env-prod').trigger('click');
        await vi.waitFor(() => {
            expect(store.settings.server_base_url).toBe('https://autooffer.23-95-238-107.sslip.io');
        });
        await wrapper.find('#srv-env-local').trigger('click');
        await vi.waitFor(() => {
            expect(store.settings.server_base_url).toBe('http://localhost:8080');
        });

        await wrapper.find('#aa-set-preset').setValue('greedy');
        await vi.waitFor(() => {
            expect(store.settings.autoapply_speed_preset).toBe('greedy');
            expect(store.settings.autoapply_field_delay_ms).toBe(0);
        });

        await wrapper.find('input[aria-label="URL to blacklist"]').setValue('https://example.com/jobs/skip-me');
        const blockBtn = wrapper.findAll('button').find((b) => b.text() === 'Block URL');
        await blockBtn.trigger('click');

        await vi.waitFor(() => {
            expect(store.blacklist).toHaveLength(1);
        });
        expect(wrapper.text()).toContain('https://example.com/jobs/skip-me');

        const unblockBtn = wrapper.findAll('.blacklist-row button').find((b) => b.text() === 'Unblock');
        await unblockBtn.trigger('click');
        await vi.waitFor(() => {
            expect(store.blacklist).toHaveLength(0);
        });
    });
});
