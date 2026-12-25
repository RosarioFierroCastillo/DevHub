import type { AdPlace, BrandConfig } from '@/config/brandSchema';

/**
 * These tools handle passwords, keys, signatures, invoices or personal data. They never show ads
 * and the ad network's code is never present in their page.
 */
export const AD_FREE_TOOLS: ReadonlySet<string> = new Set([
  'F1-14', 'F2-12', 'F2-22A', 'F2-22B', 'F2-27', 'F2-35', 'F2-37C', 'F2-38', 'F3-05', 'F3-07A', 'F3-08',
]);

export type AdState = 'none' | 'preview' | 'live';

/** What a place shows. A live place without its ad unit number stays out of the page. */
export function adState(ads: BrandConfig['ads'], place: AdPlace, toolId?: string): AdState {
  if (toolId !== undefined && AD_FREE_TOOLS.has(toolId)) return 'none';
  if (ads.mode === 'preview') return 'preview';
  return ads.mode === 'live' && ads.client !== null && ads.slots[place] !== null ? 'live' : 'none';
}

type AdQueue = object[] & { requestNonPersonalizedAds?: 0 | 1 };
declare global {
  interface Window {
    adsbygoogle?: AdQueue;
  }
}

let loading: Promise<void> | null = null;

/** Once loaded, the ad network's code stays until the page is loaded again */
export function adCodeLoaded(): boolean {
  return loading !== null;
}

/** Asks for one ad. Ads are chosen by the topic of the page, not by what the visitor did before. */
export async function requestAd(client: string): Promise<void> {
  loading ??= new Promise((resolve, reject) => {
    const queue: AdQueue = (window.adsbygoogle ??= []);
    queue.requestNonPersonalizedAds = 1;
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Ads are blocked or there is no connection'));
    document.head.append(script);
  });
  await loading;
  window.adsbygoogle?.push({});
}
