import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '@/views/HomeView.vue';
import ToolHostView from '@/views/ToolHostView.vue';
import LegalView from '@/views/LegalView.vue';
import NotFoundView from '@/views/NotFoundView.vue';

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior() {
    return { top: 0 };
  },
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/herramientas/:slug',
      name: 'tool',
      component: ToolHostView,
    },
    {
      path: '/privacidad',
      name: 'privacy',
      component: LegalView,
      props: { kind: 'privacy' },
    },
    {
      path: '/terminos',
      name: 'terms',
      component: LegalView,
      props: { kind: 'terms' },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: NotFoundView,
    },
  ],
});
