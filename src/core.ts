/** Parte comune ai tre middleware. */
import type { Config } from '@sitoanorma/cookie-banner';
import { loadAssets, type Asset, type Assets } from './assets.ts';
import { linkCleaner } from './link.ts';
import { serializableConfig } from './comune/head.ts';
import { transformHtml, type HtmlOptions, type HtmlResult } from './comune/html.ts';

export interface SitoanormaNodeOptions<Req = unknown> extends HtmlOptions {
  /** Nonce CSP della risposta: va sugli script inseriti e sullo <style> del banner. */
  nonce?: (req: Req) => string | undefined;
  /** Percorso dei file del banner sul sito. Predefinito "/_sitoanorma". */
  assetsPath?: string;
  /** Prefisso pubblico, se l'applicazione è montata sotto un percorso (es. "/negozio"). Predefinito "". */
  basePath?: string;
  /** Esclude una richiesta (pannelli di amministrazione, anteprime). true = pagina lasciata com'è. */
  skip?: (req: Req) => boolean;
  /** Dove scrivere gli avvisi. Predefinito console.warn; false li toglie. */
  log?: ((message: string) => void) | false;
}

export const ASSET_HEADERS = {
  'content-type': 'text/javascript; charset=utf-8',
  'cache-control': 'public, max-age=31536000, immutable',
  'x-content-type-options': 'nosniff',
};

/** Header che non valgono più dopo la trasformazione. */
export const STALE_HEADERS = ['content-length', 'etag', 'last-modified', 'content-md5', 'digest', 'content-digest', 'repr-digest', 'accept-ranges'];

export interface Engine<Req> {
  asset(path: string): Asset | undefined;
  skip(req: Req): boolean;
  transform(html: string, req: Req, url: string): string;
  /** Header Link senza i preload verso i servizi bloccati; undefined se non resta nulla. */
  link(value: unknown): string | string[] | undefined;
  warn(message: string): void;
}

export function createEngine<Req>(o: SitoanormaNodeOptions<Req> = {}): Engine<Req> {
  const assets: Assets = loadAssets((o.assetsPath ?? '/_sitoanorma').replace(/\/+$/, ''));
  const base = (o.basePath ?? '').replace(/\/+$/, '');
  const seen = new Set<string>();
  /** Ogni avviso una volta sola: lo stesso tag è di solito su tutte le pagine. */
  const warn = (message: string, key = message): void => {
    if (o.log === false || seen.has(key)) return;
    if (seen.size < 500) seen.add(key);
    (o.log ?? console.warn)(`[sitoanorma] ${message}`);
  };
  const { config, dropped } = serializableConfig(o.config ?? ({} as Config));
  if (dropped.length) warn(`opzioni del banner ignorate perché sono funzioni: ${dropped.join(', ')}. Usa gli eventi legal:consent e legal:ready nella pagina.`);
  const declared = new Set((config.services ?? []).map((s) => s.id));
  const options: HtmlOptions = { config, consentMode: o.consentMode, autoMark: o.autoMark };

  const clean = o.autoMark === false ? (v: string) => v : linkCleaner(typeof o.autoMark === 'object' ? o.autoMark : {});

  return {
    asset: (path) => (path === assets.banner.path ? assets.banner : path === assets.embed.path ? assets.embed : undefined),
    skip: (req) => o.skip?.(req) ?? false,
    transform(html, req, url) {
      let r: HtmlResult;
      try {
        r = transformHtml(html, options, { bannerUrl: base + assets.banner.path, embedUrl: base + assets.embed.path, nonce: o.nonce?.(req) });
      } catch (e) {
        // Mai una pagina in errore per colpa del banner, ma nemmeno in silenzio.
        warn(`pagina non trasformata, ${url}: ${(e as Error).message}`);
        return html;
      }
      for (const w of r.warnings) warn(w);
      // «Accetta» vale per le categorie della pagina in cui si sceglie: i servizi delle altre pagine vanno dichiarati.
      for (const c of r.changes) if (!declared.has(c.service)) warn(`${c.service} (${c.category}) trovato in ${url.split('?', 1)[0]} ma non in config.services: aggiungilo, così il banner lo chiede in tutte le pagine.`, c.service);
      return r.html;
    },
    link(value) {
      if (value === undefined || value === null) return undefined;
      const out = (Array.isArray(value) ? value : [value]).map((v) => clean(String(v))).filter(Boolean);
      return out.length > 1 ? out : out[0];
    },
    warn,
  };
}

/** Solo HTML completo e leggibile: niente risposte parziali, né già compresse. */
export function isHtml(contentType: unknown): boolean {
  return typeof contentType === 'string' && /^\s*text\/html\b/i.test(contentType);
}

/** Un file da scaricare non è una pagina: resta com'è. */
export const isAttachment = (disposition: unknown): boolean => /^\s*attachment/i.test(String(disposition ?? ''));

export function charsetOf(contentType: string): BufferEncoding | null {
  const c = /charset\s*=\s*"?([^\s;"]+)/i.exec(contentType)?.[1]?.toLowerCase() ?? 'utf-8';
  if (c === 'utf-8' || c === 'utf8' || c === 'us-ascii') return 'utf8';
  return c === 'iso-8859-1' || c === 'latin1' || c === 'windows-1252' ? 'latin1' : null;
}
