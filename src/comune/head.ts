// Copia di comune/src/head.ts: si modifica là, poi node scripts/sync.mjs.
/** Codice inline dell'<head>: configurazione del banner e default di Consent Mode. Funzioni pure. */
import { consentDefaultSnippet, type Config, type GoogleConsentModeOptions } from '@sitoanorma/cookie-banner';

/** JSON sicuro dentro <script>: niente "</script>", "<!--" né separatori di riga. */
export function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/** Config serializzabile: toglie le opzioni che sono funzioni e restituisce i nomi tolti. */
export function serializableConfig(config: Config): { config: Config; dropped: string[] } {
  const out: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const [k, v] of Object.entries(config)) {
    if (typeof v === 'function') dropped.push(k);
    else out[k] = v;
  }
  return { config: out as Config, dropped };
}

/** Corpo dello script inline: window.legalConsentConfig, poi (se richiesto) il default di Consent Mode v2. */
export function headScript(config: Config, consentMode: boolean | GoogleConsentModeOptions = false): string {
  const c: Config = { ...serializableConfig(config).config };
  if (consentMode) c.googleConsentMode = c.googleConsentMode ?? consentMode;
  let js = `window.legalConsentConfig=${safeJson(c)};`;
  if (consentMode) {
    const o = consentMode === true ? (typeof c.googleConsentMode === 'object' ? c.googleConsentMode : {}) : consentMode;
    js += consentDefaultSnippet(o);
  }
  return js;
}
