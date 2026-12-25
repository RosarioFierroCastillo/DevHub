import type { BrandConfig } from '@/config/brandSchema';
import { isToolEnabled, validateBrandConfig } from '@/config/brandSchema';
import { GUIDE_FILES, type GuideSet } from '@/content/guides';
import { PAGES } from '@/content/pages';
import type { ToolCategory } from '@/core/contracts';
import { CATEGORY_ORDER } from '@/i18n/messages';
import { translate } from '@/i18n/useI18n';
import { registerAllTools } from '@/tools/registerAll';
import { getAllRegisteredTools } from '@/tools/registry';

export interface StaticPage {
  path: string;
  title: string;
  description: string;
  /** The same words that the application shows, for whoever reads the page before it starts */
  body: string;
}

const t = (key: string, params?: Record<string, string>) => translate('es-MX', key, params);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const tag = (name: string, text: string) => `<${name}>${esc(text)}</${name}>`;
const list = (name: 'ul' | 'ol', items: readonly string[]) => `<${name}>${items.map((i) => tag('li', i)).join('')}</${name}>`;
const link = (path: string, text: string) => `<a href="${esc(path)}">${esc(text)}</a>`;

/** Public pages in Spanish, the default language, from the same texts as the application */
export async function staticPages(rawBrand: unknown): Promise<{ pages: StaticPage[]; config: BrandConfig }> {
  const { config } = validateBrandConfig(rawBrand);
  const { name } = config.brand;
  registerAllTools();
  const tools = getAllRegisteredTools().map((x) => x.manifest).filter((m) => isToolEnabled(config.features, m.id, m.phase));
  const guides = Object.fromEntries(await Promise.all(CATEGORY_ORDER.map(async (c) => [c, (await GUIDE_FILES[c]()).GUIDES]))) as Record<ToolCategory, GuideSet>;
  const home = link('/', t('tool.backToCatalog'));

  const pages: StaticPage[] = tools.map((m) => {
    const title = t(m.titleKey);
    const description = t(m.descriptionKey);
    const guide = guides[m.category][m.id];
    const how = guide
      ? tag('h2', t('guide.how', { tool: title })) + tag('p', guide[0][0]) + list('ol', guide[1].map((s) => s[0])) +
        tag('h2', t('guide.faq', { tool: title })) + guide[2].map(([q, a]) => tag('h3', q[0]) + tag('p', a[0])).join('')
      : '';
    const same = tools.filter((x) => x.category === m.category && x.id !== m.id);
    const more = same.length > 0 ? tag('h2', t('guide.related')) + `<ul>${same.map((x) => `<li>${link(`/herramientas/${x.slug}`, t(x.titleKey))}</li>`).join('')}</ul>` : '';
    return { path: `/herramientas/${m.slug}`, title: `${title} · ${name}`, description, body: home + tag('h1', title) + tag('p', description) + how + more };
  });

  for (const page of Object.values(PAGES)) {
    const say = (text: readonly [string, string]) => text[0].replaceAll('{name}', name);
    const sections = page.sections.filter((s) => (s.when === 'ads' ? config.ads.mode !== 'off' : s.when === 'network' ? config.features.networkTools : true));
    const body = sections
      .map((s) => tag('h2', say(s.title)) + (s.text ?? []).map((p) => tag('p', say(p))).join('') + (s.items ? list('ul', s.items.map(say)) : '') +
        (s.links ?? []).map(([label, url]) => `<p>${link(url, say(label))}</p>`).join(''))
      .join('');
    pages.push({ path: page.path, title: `${say(page.title)} · ${name}`, description: say(page.lead), body: home + tag('h1', say(page.title)) + tag('p', say(page.lead)) + body });
  }
  return { pages, config };
}

/** Puts the texts of one page in the shell that all of them share */
export function fillShell(shell: string, page: StaticPage, siteUrl: string | null): string {
  const swap = (html: string, from: RegExp, to: string) => {
    if (!from.test(html)) throw new Error(`index.html has no ${from}`);
    return html.replace(from, () => to);
  };
  const head = [
    `<title>${esc(page.title)}</title>`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    ...(siteUrl ? [`<link rel="canonical" href="${esc(siteUrl + page.path)}" />`] : []),
  ].join('\n    ');
  let html = swap(shell, /<title>[^<]*<\/title>/, head);
  html = swap(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${esc(page.description)}" />`);
  return swap(html, /<div id="app"><\/div>/, `<div id="app"><main class="static-page">${page.body}</main></div>`);
}

/** Text files that search engines and the ad network look for at the root of the site */
export function rootFiles(config: BrandConfig, paths: readonly string[]): Record<string, string> {
  const site = config.brand.siteUrl;
  const files: Record<string, string> = { 'robots.txt': `User-agent: *\nAllow: /\nDisallow: /api/\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ''}` };
  if (site) {
    const urls = paths.map((p) => `  <url><loc>${esc(site + p)}</loc></url>`).join('\n');
    files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  }
  if (config.ads.client) files['ads.txt'] = `google.com, ${config.ads.client.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`;
  return files;
}
