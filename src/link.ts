/**
 * Header di risposta Link: preload e simili verso i servizi bloccati vanno tolti, perché il browser li contatta prima
 * ancora di leggere la pagina. Gli altri valori restano come sono.
 */
import { trackerTable, type AutoMarkOptions } from './comune/automark.ts';
import { hintBlocker } from './comune/hints.ts';

/** Valori separati da virgole; le virgole dentro <indirizzo> e dentro le virgolette non separano. */
const ENTRY = /(?:<[^>]*>|"(?:\\.|[^"\\])*"|[^,])+/g;
const REL = /;\s*rel\s*=\s*(?:"([^"]*)"|([^;\s]*))/i;

/** Restituisce la funzione che pulisce un valore dell'header; stringa vuota se non resta nulla. */
export function linkCleaner(options: AutoMarkOptions = {}): (value: string) => string {
  const blocked = hintBlocker(trackerTable(options));
  return (value) => {
    const entries = value.match(ENTRY) ?? [];
    const kept = entries.filter((entry) => {
      const m = /^\s*<([^>]*)>([\s\S]*)$/.exec(entry);
      const rel = m && REL.exec(m[2]!);
      return !(rel && blocked(rel[1] ?? rel[2] ?? '', m[1]!));
    });
    return kept.length === entries.length ? value : kept.join(',').trim();
  };
}
