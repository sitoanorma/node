// Copia di comune/src/hints.ts: si modifica là, poi node scripts/sync.mjs.
/**
 * Connessioni anticipate (preconnect, dns-prefetch, preload, prefetch, modulepreload) verso i fornitori bloccati: il browser
 * le apre prima della scelta, quindi vanno tolte dai tag <link> e dall'header di risposta Link.
 */
import type { Tracker } from './trackers.ts';

const HINT = /(?:^|\s)(?:preconnect|dns-prefetch|preload|prefetch|modulepreload)(?:\s|$)/i;

/** Host dei fornitori noti: preconnect e dns-prefetch non hanno un percorso da confrontare con la tabella. */
const HOSTS: Record<string, string[]> = {
  'google-tag-manager': ['googletagmanager.com'],
  'google-analytics': ['googletagmanager.com', 'google-analytics.com', 'analytics.google.com'],
  'google-ads': ['googleadservices.com', 'googlesyndication.com', 'doubleclick.net'],
  'meta-pixel': ['connect.facebook.net', 'facebook.com'],
  hotjar: ['hotjar.com', 'hotjar.io'],
  'microsoft-clarity': ['clarity.ms'],
  'linkedin-insight': ['snap.licdn.com', 'px.ads.linkedin.com'],
  'tiktok-pixel': ['analytics.tiktok.com'],
  plausible: ['plausible.io'],
  youtube: ['youtube.com', 'youtube-nocookie.com', 'ytimg.com'],
  vimeo: ['player.vimeo.com', 'vimeocdn.com'],
  'google-maps': ['maps.googleapis.com', 'maps.google.com', 'maps.gstatic.com'],
};

function hostOf(url: string): string {
  const host = /^(?:https?:)?\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(url.trim())?.[1];
  return host ? host.toLowerCase() : '';
}

/** Funzione che riconosce gli indizi da togliere. Gli indirizzi senza host sono del sito e restano. */
export function hintBlocker(table: Tracker[]): (rel: string, url: string) => boolean {
  const hosts = table.flatMap((t) => HOSTS[t.id] ?? []);
  return (rel, url) => {
    if (!HINT.test(rel)) return false;
    const host = hostOf(url);
    if (!host) return false;
    return hosts.some((h) => host === h || host.endsWith(`.${h}`)) || table.some((t) => [...(t.src ?? []), ...(t.iframe ?? [])].some((re) => ((re.lastIndex = 0), re.test(url))));
  };
}
