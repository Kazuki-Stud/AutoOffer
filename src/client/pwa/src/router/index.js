import { createRouter, createWebHashHistory } from 'vue-router';

export const routes = [
    { path: '/', redirect: '/vacancies' },
    {
        path: '/vacancies',
        name: 'vacancies',
        component: () => import('../pages/VacanciesPage.vue'),
        meta: { label: 'Vacancies' },
    },
    {
        path: '/vacancies/:vacancyId',
        name: 'vacancy-detail',
        component: () => import('../pages/VacancyDetailPage.vue'),
        meta: { label: 'Vacancy Details' },
    },
    {
        path: '/apply/:vacancyId?',
        name: 'apply',
        component: () => import('../pages/ReviewApplyPage.vue'),
        meta: { label: 'Review & Apply' },
    },
    {
        path: '/applications',
        name: 'applications',
        component: () => import('../pages/ApplicationsPage.vue'),
        meta: { label: 'Applications' },
    },
    {
        path: '/jobs',
        name: 'jobs',
        component: () => import('../pages/JobsPage.vue'),
        meta: { label: 'Jobs & Automation' },
    },
    {
        path: '/platforms',
        name: 'platforms',
        component: () => import('../pages/PlatformsPage.vue'),
        meta: { label: 'Platforms & Selectors' },
    },
    {
        path: '/ai-history',
        name: 'ai-history',
        component: () => import('../pages/AiHistoryPage.vue'),
        meta: { label: 'AI History' },
    },
    {
        path: '/profile',
        name: 'profile',
        component: () => import('../pages/ProfilePage.vue'),
        meta: { label: 'Profile & Resumes' },
    },
    {
        path: '/settings',
        name: 'settings',
        component: () => import('../pages/SettingsPage.vue'),
        meta: { label: 'Settings' },
    },
    {
        path: '/admin',
        name: 'admin',
        component: () => import('../pages/AdminPage.vue'),
        meta: { label: 'Admin' },
    },
];

export const router = createRouter({
    history: createWebHashHistory(),
    routes,
});
