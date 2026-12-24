import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from '@/App.vue';
import { router } from '@/router';
import { useAppStore } from '@/stores/appStore';
import { registerAllTools } from '@/tools/registerAll';
import { initOffline } from '@/pwa/client';
import '@/styles/main.css';

async function bootstrap(): Promise<void> {
  initOffline();
  const app = createApp(App);
  const pinia = createPinia();
  app.use(pinia);

  registerAllTools();

  const store = useAppStore();
  await store.initialize('/config/brand.json');

  app.use(router);
  app.mount('#app');
}

void bootstrap();
