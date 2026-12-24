// Copia di comune/src/automark.ts: si modifica là, poi node scripts/sync.mjs.
/**
 * autoMark: trova nell'HTML script, iframe e immagini pixel di tracker noti non ancora marcati e li riscrive con il markup data-legal
 * (type="text/plain", data-legal-src, data-legal-category, data-legal-service). Toglie anche i <link> che aprono in anticipo
 * una connessione con i fornitori bloccati. Funzioni pure, senza DOM.
 */
import type { Service } from '@sitoanorma/cookie-banner';
import { hintBlocker } from './hints.ts';
import { TRACKERS, serviceOf, type Tracker } from './trackers.ts';

export interface AutoMarkOptions {
  /** Tracker in più (o che sostituiscono quelli predefiniti con lo stesso id). */
  trackers?: Tracker[];
  /** Id di tracker predefiniti da ignorare. */
  exclude?: string[];
}

export interface AutoMarkChange {
  service: string;
  category: string;
  element: 'script' | 'iframe' | 'img';
  /** Indirizzo dell'elemento; vuoto per gli script inline. */
  src: string;
}

export interface AutoMarkResult {
  html: string;
  changes: AutoMarkChange[];
  /** Elementi riconosciuti ma lasciati come sono, con il motivo. */
  warnings: string[];
}

interface Attr {
  name: string;
  value: string | null;
  quote: '"' | "'" | '';
}

const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const JS_TYPES = new Set(['', 'text/javascript', 'application/javascript', 'module', 'text/ecmascript', 'application/ecmascript']);
const CONSENT_DEFAULT_RE = /gtag\(\s*['"]consent['"]\s*,\s*['"]default['"]/;
/** Con il default di Consent Mode nello stesso script restano attivi solo questi: tutto il resto si blocca. */
const CONSENT_SAFE = new Set(['google-analytics', 'google-ads']);
/**
 * Uno script bloccato parte a pagina pronta, quando DOMContentLoaded e load sono già passati: chi li aspetta non girerebbe mai.
 * Se l'evento è passato la funzione si chiama subito (stesso testo dei pacchetti backend).
 */
const adaptListeners = (code: string): string =>
  code
    .replace(/(?<![\w$.])(?:document|window)\.addEventListener\(\s*(['"])DOMContentLoaded\1\s*,/g, () => '(function(e,f){"loading"===document.readyState?document.addEventListener(e,f):f.call(document,new Event(e))})("DOMContentLoaded",')
    .replace(/(?<![\w$.])window\.addEventListener\(\s*(['"])load\1\s*,/g, () => '(function(e,f){"complete"===document.readyState?f.call(window,new Event(e)):window.addEventListener(e,f)})("load",');
/**
 * Commenti, <textarea> e <style> restano intatti; poi script completi, tag di apertura di iframe e immagini, <link> e i
 * confini dei <template>, dove i <link> non si toccano perché il browser non li segue. Il contenuto di <noscript> si tratta
 * come il resto: senza JavaScript il visitatore non può scegliere, quindi il fornitore non va contattato.
 * Un ">" tra virgolette non chiude il tag; se le virgolette sono spaiate vale il primo ">".
 */
const ATTRS = `((?:[^>"']|"[^"]*"|'[^']*')*|[^>]*)`;
const TOKEN_RE = new RegExp(
  `<!--[\\s\\S]*?-->|<(textarea|style)(?=[\\s/>])[\\s\\S]*?</\\1\\s*>|<script(?=[\\s/>])${ATTRS}>([\\s\\S]*?)</script\\s*>|<iframe(?=[\\s/>])${ATTRS}>|<link(?=[\\s/>])((?:[^>"']|"[^"]*"|'[^']*')*)>|<img(?=[\\s/>])${ATTRS}>|<(/?)template(?=[\\s/>])[^>]*>`,
  'gi',
);

export function parseAttrs(s: string): Attr[] {
  const out: Attr[] = [];
  for (const m of s.matchAll(ATTR_RE)) {
    const [, name, dq, sq, uq] = m;
    if (!name) continue;
    if (dq !== undefined) out.push({ name, value: dq, quote: '"' });
    else if (sq !== undefined) out.push({ name, value: sq, quote: "'" });
    else if (uq !== undefined) out.push({ name, value: uq, quote: '"' });
    else out.push({ name, value: null, quote: '' });
  }
  return out;
}

function get(attrs: Attr[], name: string): string | null | undefined {
  const a = attrs.find((x) => x.name.toLowerCase() === name);
  return a ? (a.value ?? '') : undefined;
}

function serialize(attrs: Attr[]): string {
  return attrs
    .map((a) => {
      if (a.value === null) return ` ${a.name}`;
      const q = a.quote === "'" ? "'" : '"';
      const v = q === '"' ? a.value.replace(/"/g, '&quot;') : a.value;
      return ` ${a.name}=${q}${v}${q}`;
    })
    .join('');
}

/** Tabella effettiva: predefinita, meno gli esclusi, con quelli dell'utente (che vincono a parità di id). */
export function trackerTable(o: AutoMarkOptions = {}): Tracker[] {
  const extra = o.trackers ?? [];
  const ids = new Set(extra.map((t) => t.id));
  const exclude = new Set(o.exclude ?? []);
  return [...extra, ...TRACKERS.filter((t) => !ids.has(t.id) && !exclude.has(t.id))];
}

function match(list: RegExp[] | undefined, text: string): boolean {
  // Con il flag g o y la ricerca riprenderebbe da dove si era fermata.
  return !!list?.some((re) => ((re.lastIndex = 0), re.test(text)));
}

export function findTracker(table: Tracker[], kind: 'src' | 'inline' | 'iframe' | 'pixel', text: string): Tracker | undefined {
  return table.find((t) => match(t[kind], text));
}

function skipped(attrs: Attr[]): boolean {
  return get(attrs, 'data-legal-category') !== undefined || get(attrs, 'data-automark') === 'off';
}

function mark(attrs: Attr[], t: Tracker, extra: Attr[]): Attr[] {
  const drop = new Set(['type', 'src', 'data-legal-category', 'data-legal-service', 'data-legal-src', 'data-legal-type']);
  return [
    ...extra.filter((a) => a.name === 'type'),
    ...attrs.filter((a) => !drop.has(a.name.toLowerCase())),
    { name: 'data-legal-category', value: t.category, quote: '"' },
    { name: 'data-legal-service', value: t.id, quote: '"' },
    ...extra.filter((a) => a.name !== 'type'),
  ];
}

export function autoMark(html: string, options: AutoMarkOptions = {}): AutoMarkResult {
  const table = trackerTable(options);
  const changes: AutoMarkChange[] = [];
  const warnings: string[] = [];

  const blockedHint = hintBlocker(table);
  let templates = 0;

  // Dopo l'ultimo > non c'è nessun tag chiuso: cercarlo costerebbe tempo quadratico su pagine troncate.
  const end = html.lastIndexOf('>') + 1;
  const out = html.slice(0, end).replace(TOKEN_RE, (whole, _raw: string | undefined, sAttrs: string | undefined, body: string | undefined, fAttrs: string | undefined, lAttrs: string | undefined, iAttrs: string | undefined, closing: string | undefined) => {
    if (closing !== undefined) {
      templates = closing ? Math.max(0, templates - 1) : templates + 1;
      return whole;
    }
    if (lAttrs !== undefined) {
      if (templates) return whole;
      const attrs = parseAttrs(lAttrs);
      return !skipped(attrs) && blockedHint(get(attrs, 'rel') ?? '', get(attrs, 'href') ?? '') ? '' : whole;
    }
    if (iAttrs !== undefined) {
      const attrs = parseAttrs(iAttrs.replace(/\/\s*$/, ''));
      const src = get(attrs, 'src');
      const t = src && !skipped(attrs) ? findTracker(table, 'pixel', src) : undefined;
      if (!t) return whole;
      changes.push({ service: t.id, category: t.category, element: 'img', src: src! });
      const rest = attrs.filter((a) => a.name.toLowerCase() !== 'srcset');
      return `<img${serialize(mark(rest, t, [{ name: 'data-legal-src', value: src!, quote: '"' }]))}>`;
    }
    if (sAttrs !== undefined) {
      const attrs = parseAttrs(sAttrs);
      if (skipped(attrs)) return whole;
      const type = (get(attrs, 'type') ?? '').trim().toLowerCase();
      if (!JS_TYPES.has(type)) return whole;
      const src = get(attrs, 'src');
      const text = body ?? '';
      let t = src ? findTracker(table, 'src', src) : findTracker(table, 'inline', text);
      if (!t) return whole;
      const config = !src && text.includes('legalConsentConfig');
      const other = !src && !config && CONSENT_DEFAULT_RE.test(text) ? findTracker(table.filter((x) => !CONSENT_SAFE.has(x.id)), 'inline', text) : undefined;
      if (other) t = other;
      else if (config || (!src && CONSENT_DEFAULT_RE.test(text))) {
        warnings.push(`${t.id}: script inline con il default di Consent Mode, lasciato attivo; separa il default dal tag.`);
        return whole;
      }
      const extra: Attr[] = [{ name: 'type', value: 'text/plain', quote: '"' }];
      if (type === 'module') extra.push({ name: 'data-legal-type', value: 'module', quote: '"' });
      if (src) extra.push({ name: 'data-legal-src', value: src, quote: '"' });
      changes.push({ service: t.id, category: t.category, element: 'script', src: src ?? '' });
      return `<script${serialize(mark(attrs, t, extra))}>${src ? text : adaptListeners(text)}</script>`;
    }
    if (fAttrs !== undefined) {
      const attrs = parseAttrs(fAttrs.replace(/\/\s*$/, ''));
      if (skipped(attrs)) return whole;
      const src = get(attrs, 'src');
      if (!src) return whole;
      const t = findTracker(table, 'iframe', src);
      if (!t) return whole;
      changes.push({ service: t.id, category: t.category, element: 'iframe', src });
      return `<iframe${serialize(mark(attrs, t, [{ name: 'data-legal-src', value: src, quote: '"' }]))}>`;
    }
    return whole;
  }) + html.slice(end);

  return { html: out, changes, warnings };
}

/** Servizi già marcati a mano nella pagina (data-legal-service), per includerli nella dichiarazione. */
export function markedServices(html: string): string[] {
  const ids = new Set<string>();
  for (const m of html.matchAll(/data-legal-service\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)) {
    const id = m[1] ?? m[2] ?? m[3];
    if (id) ids.add(id);
  }
  // <sa-embed> (@sitoanorma/embed) gestisce da sé il consenso: il servizio va comunque nella dichiarazione.
  const embedService: Record<string, string> = { youtube: 'youtube', vimeo: 'vimeo', maps: 'google-maps' };
  for (const m of html.matchAll(/<sa-embed\b[^>]*?\sprovider\s*=\s*["']?(youtube|vimeo|maps)\b/gi)) {
    const id = embedService[m[1]!.toLowerCase()];
    if (id) ids.add(id);
  }
  return [...ids];
}

/**
 * Elenco dei servizi per il banner: quelli dell'utente restano come sono; per gli id trovati e non dichiarati aggiunge
 * la voce della tabella. Gli id sconosciuti senza voce vengono restituiti in `unknown`.
 */
export function buildServices(found: Iterable<string>, userServices: Service[] = [], options: AutoMarkOptions = {}): { services: Service[]; added: string[]; unknown: string[] } {
  const table = trackerTable(options);
  const services = [...userServices];
  const have = new Set(services.map((s) => s.id));
  const added: string[] = [];
  const unknown: string[] = [];
  for (const id of found) {
    if (have.has(id)) continue;
    const t = table.find((x) => x.id === id);
    if (!t) {
      if (!unknown.includes(id)) unknown.push(id);
      continue;
    }
    services.push(serviceOf(t));
    have.add(id);
    added.push(id);
  }
  return { services, added, unknown };
}

/** Riepilogo leggibile per il log di build. */
export function summary(counts: Map<string, number>, pages: number): string[] {
  if (counts.size === 0) return [`autoMark: nessun tracker da marcare in ${pages} pagine.`];
  const lines = [`autoMark: ${[...counts.values()].reduce((a, b) => a + b, 0)} elementi marcati in ${pages} pagine.`];
  for (const [id, n] of [...counts].sort((a, b) => b[1] - a[1])) lines.push(`  ${id}: ${n}`);
  return lines;
}
