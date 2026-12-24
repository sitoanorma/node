// Copia di comune/src/html.ts: si modifica là, poi node scripts/sync.mjs.
/**
 * Trasforma una pagina HTML già pronta: marca script e iframe di tracker noti, scrive configurazione e default di Consent
 * Mode all'inizio dell'<head> e aggiunge lo script del banner. Funzioni pure, senza DOM.
 */
import type { Config, GoogleConsentModeOptions, Service } from '@sitoanorma/cookie-banner';
import { autoMark, buildServices, markedServices, type AutoMarkChange, type AutoMarkOptions } from './automark.ts';
import { escapeHtml } from './company-data.ts';
import { headScript, safeJson } from './head.ts';

export interface HtmlOptions {
  /** Configurazione del banner (la stessa di init()). Le opzioni che sono funzioni non arrivano nella pagina. */
  config?: Config;
  /** Default di Google Consent Mode v2 inline, prima di ogni altro script; attiva anche googleConsentMode nel banner. */
  consentMode?: boolean | GoogleConsentModeOptions;
  /** Blocca script e iframe di tracker noti. Predefinito true; false per marcare tutto a mano. */
  autoMark?: boolean | AutoMarkOptions;
}

export interface HtmlAssets {
  /** Indirizzo di cookie-banner.min.js sul proprio sito. */
  bannerUrl: string;
  /** Indirizzo di embed.min.js, aggiunto solo alle pagine con <sa-embed>. */
  embedUrl?: string;
  nonce?: string;
}

export interface HtmlResult {
  html: string;
  /** Servizi scritti nella dichiarazione della pagina. */
  services: Service[];
  changes: AutoMarkChange[];
  warnings: string[];
}

const CONFIG_ID = 'sitoanorma-consent';

/** Riscrive in una pagina già trasformata la dichiarazione messa da transformHtml, con i servizi di tutto il sito. */
export function replaceDeclaration(html: string, services: Service[], updated?: string): string {
  return html.replace(/(<script id="sitoanorma-consent"[^>]*>[\s\S]*?<\/script>)<script type="application\/json" data-legal="cookie-declaration">[\s\S]*?<\/script>/, (_, config: string) => config + declarationTag(services, updated));
}

/** Elemento JSON della dichiarazione dei servizi (SPEC, "Dichiarazione dei servizi"). */
export function declarationTag(services: Service[], updated?: string): string {
  return `<script type="application/json" data-legal="cookie-declaration">${safeJson({ v: '0.1', ...(updated ? { updated } : {}), services })}</script>`;
}

/** I frammenti (htmx, Turbo, risposte parziali) non hanno <head>: niente banner, ma i tracker vanno marcati lo stesso. */
function headPosition(html: string): number {
  // I commenti diventano spazi della stessa lunghezza: un "<head>" commentato non conta.
  const clean = html.replace(/<!--[\s\S]*?-->/g, (c) => ' '.repeat(c.length));
  const head = /<head(?:\s[^>]*)?>/i.exec(clean);
  if (!head) return -1;
  const at = head.index + head[0].length;
  const charset = /^\s*<meta\s+charset\s*=\s*["']?[^"'>\s]+["']?\s*\/?>/i.exec(clean.slice(at));
  return at + (charset ? charset[0].length : 0);
}

export function transformHtml(html: string, o: HtmlOptions, assets: HtmlAssets): HtmlResult {
  const am = o.autoMark === false ? null : typeof o.autoMark === 'object' ? o.autoMark : {};
  const r = am ? autoMark(html, am) : { html, changes: [], warnings: [] };
  const result = { ...r, services: [] as Service[] };
  const at = headPosition(r.html);
  if (at < 0 || r.html.includes(`id="${CONFIG_ID}"`)) return result;

  const config: Config = { ...o.config };
  const own = /data-legal\s*=\s*["']?cookie-declaration/i.test(r.html);
  const { services, unknown } = buildServices(am ? markedServices(r.html) : [], config.services ?? [], am ?? {});
  for (const id of unknown) result.warnings.push(`${id}: servizio marcato senza descrizione, aggiungilo a config.services.`);
  // I servizi stanno nella dichiarazione, non due volte nella pagina.
  delete config.services;
  const n = assets.nonce ? ` nonce="${escapeHtml(assets.nonce)}"` : '';
  let block = `<script id="${CONFIG_ID}"${n}>${headScript(config, o.consentMode ?? false)}</script>`;
  if (!own) block += declarationTag(services, config.policyVersion);
  block += `<script defer src="${escapeHtml(assets.bannerUrl)}"${n}></script>`;
  if (assets.embedUrl && /<sa-embed\b/i.test(r.html)) block += `<script defer src="${escapeHtml(assets.embedUrl)}"${n}></script>`;
  return { ...result, services, html: r.html.slice(0, at) + block + r.html.slice(at) };
}
