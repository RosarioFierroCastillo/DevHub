import { createRouter, createWebHistory } from 'vue-router';
import HomeView from '@/views/HomeView.vue';
import ToolHostView from '@/views/ToolHostView.vue';
import PageView from '@/views/PageView.vue';
import { AD_FREE_TOOLS, adCodeLoaded } from '@/core/ads/ads';
import { PAGES, type PageId } from '@/content/pages';
import { findToolBySlug } from '@/tools/registry';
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
    ...(Object.keys(PAGES) as PageId[]).map((kind) => ({
      path: PAGES[kind].path,
      name: kind,
      component: PageView,
      props: { kind },
    })),
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: NotFoundView,
    },
  ],
});

// The ad network's code cannot be removed once loaded, so tools without ads start from a clean page
router.beforeEach((to) => {
  if (!adCodeLoaded() || typeof to.params.slug !== 'string') return true;
  if (!AD_FREE_TOOLS.has(findToolBySlug(to.params.slug)?.manifest.id ?? '')) return true;
  window.location.assign(to.fullPath);
  return false;
});
