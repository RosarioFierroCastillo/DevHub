import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type Plugin } from 'vite';
import { BRAND_PATH, buildWebManifest, MANIFEST_PATH } from './webManifest';

/** Built apart so it is one self-contained classic script, without chunks shared with the page */
async function buildServiceWorker(): Promise<string> {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    build: {
      write: false,
      target: 'es2022',
      rollupOptions: { input: fileURLToPath(new URL('./sw.ts', import.meta.url)), output: { format: 'iife', entryFileNames: 'sw.js' } },
    },
  });
  const output = Array.isArray(result) ? result[0] : result;
  const chunk = output && 'output' in output ? output.output[0] : undefined;
  if (!chunk || !['__SW_FILES__', '__SW_VERSION__'].every((p) => chunk.code.includes(p))) throw new Error('Service worker placeholders not found');
  return chunk.code;
}

/** Fills the service worker with the exact file list of this build and emits the default web manifest */
export function offlinePlugin(): Plugin {
  let publicDir = '';
  return {
    name: 'offline-app',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        const files = new Map<string, string | Uint8Array>();
        for (const e of readdirSync(publicDir, { recursive: true, withFileTypes: true })) {
          if (!e.isFile()) continue;
          const full = join(e.parentPath ?? e.path, e.name);
          files.set(`/${relative(publicDir, full).split(sep).join('/')}`, readFileSync(full));
        }
        const brand: unknown = JSON.parse(String(readFileSync(join(publicDir, BRAND_PATH))));
        for (const item of Object.values(bundle)) {
          // '/' rather than '/index.html': static servers redirect the latter
          files.set(item.fileName === 'index.html' ? '/' : `/${item.fileName}`, item.type === 'chunk' ? item.code : item.source);
        }
        if (!files.has('/')) this.error('index.html must be generated before the service worker.');
        const code = await buildServiceWorker();
        const hash = createHash('sha256').update(code);
        const names = [...files.keys()].sort();
        for (const n of names) hash.update(n).update(files.get(n)!);
        const version = hash.digest('hex').slice(0, 12);
        const source = code.replace(/__SW_FILES__/g, () => JSON.stringify(names)).replace(/__SW_VERSION__/g, () => JSON.stringify(version));
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
        this.emitFile({ type: 'asset', fileName: MANIFEST_PATH.slice(1), source: JSON.stringify(buildWebManifest(brand)) });
      },
    },
  };
}
