// Copia di comune/src/embed-html.ts: si modifica là, poi node scripts/sync.mjs.
/** Markup di <sa-embed> (@sitoanorma/embed): video o mappa che si carica solo dopo il consenso o il clic. */
import { escapeHtml } from './company-data.ts';

export interface EmbedOptions {
  provider: 'youtube' | 'vimeo' | 'maps' | 'generic';
  videoId?: string;
  src?: string;
  /** Ricerca per Google Maps. */
  q?: string;
  title: string;
  category?: 'preferences' | 'analytics' | 'marketing';
  /** Id del servizio (data-legal-service) per i contenuti generic, da elencare in config.services. */
  service?: string;
  /** Immagine del proprio sito: quelle remote vengono ignorate. */
  poster?: string;
  /** Proporzioni, es. "16/9". */
  aspect?: string;
  start?: number;
  lang?: string;
}

/** Le mappe stanno in "preferences", come nella tabella dei servizi; per gli altri vale il predefinito di <sa-embed>, "marketing". */
export const defaultCategory = (provider: EmbedOptions['provider']): EmbedOptions['category'] => (provider === 'maps' ? 'preferences' : undefined);

/** Attributi di <sa-embed>, senza quelli vuoti. */
export function embedAttributes(p: EmbedOptions): Record<string, string> {
  const all: Record<string, string | number | undefined> = {
    provider: p.provider,
    'video-id': p.videoId,
    src: p.src,
    q: p.q,
    title: p.title,
    category: p.category ?? defaultCategory(p.provider),
    'data-legal-service': p.service,
    poster: p.poster,
    aspect: p.aspect,
    start: p.start,
    lang: p.lang,
  };
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(all)) if (v !== undefined && v !== '') out[k] = String(v);
  return out;
}

export function embedHtml(p: EmbedOptions, className?: string): string {
  const attrs = { ...embedAttributes(p), ...(className ? { class: className } : {}) };
  return `<sa-embed${Object.entries(attrs)
    .map(([k, v]) => ` ${k}="${escapeHtml(v)}"`)
    .join('')}></sa-embed>`;
}

/** Registra l'elemento nel browser. */
export function loadEmbed(): void {
  if (typeof window !== 'undefined') void import('@sitoanorma/embed');
}
