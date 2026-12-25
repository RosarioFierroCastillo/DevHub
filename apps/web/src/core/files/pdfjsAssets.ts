import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

const TYPES: Record<string, string> = { js: 'text/javascript', ttf: 'font/ttf', pfb: 'application/octet-stream' };

/**
 * Serves the fonts and image decoders that pdf.js asks for by name. The version is part of the path
 * because /assets/ is cached forever. The JavaScript decoders replace WebAssembly, which the site's
 * security policy does not allow. CJK character maps are left out: they only matter for old PDFs
 * that do not embed their fonts.
 */
export function pdfjsAssetsPlugin(): Plugin {
  const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
  const files = new Map<string, string>();
  for (const name of readdirSync(join(root, 'standard_fonts'))) files.set(name, join(root, 'standard_fonts', name));
  for (const name of readdirSync(join(root, 'wasm'))) {
    if (/_nowasm_fallback\.js$|^LICENSE_.*(JBIG2|OPENJPEG)$/.test(name)) files.set(name, join(root, 'wasm', name));
  }
  const base = `assets/pdfjs-${version}/`;
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      server.middlewares.use(`/${base}`, (req, res, next) => {
        const name = (req.url ?? '').replace(/^\/|\?.*$/g, '');
        const path = files.get(name);
        if (!path) return next();
        res.setHeader('Content-Type', TYPES[name.split('.').pop()!] ?? 'text/plain');
        res.end(readFileSync(path));
      });
    },
    generateBundle() {
      for (const [name, path] of files) this.emitFile({ type: 'asset', fileName: base + name, source: readFileSync(path) });
    },
  };
}
