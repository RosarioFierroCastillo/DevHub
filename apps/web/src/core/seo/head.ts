export interface PageHead {
  title: string;
  description: string;
  path: string;
  /** Pages without content of their own stay out of search engines */
  index?: boolean;
}

function meta(attribute: 'name' | 'property', key: string, value: string | null): void {
  let el = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (value === null) return el?.remove();
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attribute, key);
    document.head.append(el);
  }
  el.setAttribute('content', value);
}

export function setHead(head: PageHead, siteUrl: string | null): void {
  if (typeof document === 'undefined') return;
  document.title = head.title;
  meta('name', 'description', head.description);
  meta('name', 'robots', head.index === false ? 'noindex' : null);
  meta('property', 'og:title', head.title);
  meta('property', 'og:description', head.description);
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!siteUrl || head.index === false) return link?.remove();
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.append(link);
  }
  link.href = siteUrl + head.path;
}
