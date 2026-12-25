import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { offlinePlugin } from './src/pwa/offlinePlugin';
import { staticPagesPlugin } from './src/seo/staticPagesPlugin';
import { pdfjsAssetsPlugin } from './src/core/files/pdfjsAssets';

export default defineConfig({
  plugins: [vue(), pdfjsAssetsPlugin(), offlinePlugin(), staticPagesPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Only what every page needs. Other libraries stay with the tool that loads them.
          if (/node_modules\/(vue|@vue|vue-router|pinia|@lucide)\/|vite\/preload-helper/.test(id)) {
            return 'vendor';
          }
          if (id.includes('monaco-editor')) {
            return 'monaco-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
