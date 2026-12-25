import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import vue from '@vitejs/plugin-vue';
import { createServer, type Plugin } from 'vite';

/**
 * Writes one HTML file per tool and information page, next to index.html. They hold the title, the description and
 * the texts of that page, so that it can be read without running the application, which replaces them when it starts.
 */
export function staticPagesPlugin(): Plugin {
  let root = '';
  let outDir = '';
  let alias: Record<string, string> = {};
  return {
    name: 'static-pages',
    apply: 'build',
    config(config) {
      alias = (config.resolve?.alias ?? {}) as Record<string, string>;
    },
    configResolved(config) {
      root = config.root;
      outDir = join(config.root, config.build.outDir);
    },
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        const server = await createServer({
          configFile: false,
          root,
          appType: 'custom',
          logLevel: 'error',
          cacheDir: join(root, 'node_modules/.vite-static'),
          plugins: [vue()],
          resolve: { alias },
          optimizeDeps: { noDiscovery: true, include: [] },
          server: { middlewareMode: true, hmr: false, ws: false, watch: null },
        });
        try {
          const seo = (await server.ssrLoadModule('/src/seo/pages.ts')) as typeof import('./pages');
          const { pages, config } = await seo.staticPages(JSON.parse(readFileSync(join(root, 'public/config/brand.json'), 'utf8')));
          const shell = readFileSync(join(outDir, 'index.html'), 'utf8');
          const write = (name: string, text: string) => {
            mkdirSync(dirname(join(outDir, name)), { recursive: true });
            writeFileSync(join(outDir, name), text);
          };
          const site = config.brand.siteUrl;
          for (const page of pages) write(`${page.path.slice(1)}.html`, seo.fillShell(shell, page, site));
          for (const [name, text] of Object.entries(seo.rootFiles(config, ['/', ...pages.map((p) => p.path)]))) write(name, text);
        } finally {
          await server.close();
        }
      },
    },
  };
}
