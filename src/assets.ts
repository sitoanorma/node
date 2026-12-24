/** File del banner e degli embed serviti dal proprio sito, letti dai pacchetti installati. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

export interface Asset {
  /** Percorso sul sito; l'impronta nel nome permette la cache lunga. */
  path: string;
  body: Buffer;
}

export interface Assets {
  banner: Asset;
  embed: Asset;
}

const require = createRequire(import.meta.url);

function asset(base: string, name: string, module: string): Asset {
  const body = readFileSync(require.resolve(module));
  const hash = createHash('sha256').update(body).digest('hex').slice(0, 10);
  return { path: `${base}/${name}.${hash}.js`, body };
}

export function loadAssets(base: string): Assets {
  return {
    banner: asset(base, 'cookie-banner', '@sitoanorma/cookie-banner/min'),
    embed: asset(base, 'embed', '@sitoanorma/embed/min'),
  };
}
