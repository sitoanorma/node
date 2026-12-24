<p align="center">
  <a href="https://sitoanorma.it/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=node">
    <img src="https://raw.githubusercontent.com/sitoanorma/cookie-banner/main/.github/logo.svg" alt="SitoANorma" width="72" height="72">
  </a>
</p>

<h1 align="center">@sitoanorma/node</h1>

<p align="center">
  Il banner dei cookie gratuito di <a href="https://sitoanorma.it/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=node"><strong>SitoANorma</strong></a> per Express, Fastify e Hono.<br>
  Un middleware che inserisce il banner nelle pagine HTML e blocca script ed embed di terze parti fino al consenso.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@sitoanorma/node"><img src="https://img.shields.io/npm/v/@sitoanorma/node?color=1a56db" alt="npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licenza-PolyForm_Shield-1a56db" alt="Licenza PolyForm Shield 1.0.0"></a>
</p>

English: [README.en.md](README.en.md)

Serve a chi genera l'HTML sul server, con qualsiasi motore di template. Le pagine non vanno modificate.

## Installazione

```sh
npm i @sitoanorma/node @sitoanorma/cookie-banner
```

### Express

```js
import express from 'express';
import { sitoanorma } from '@sitoanorma/node/express';

const app = express();

app.use(sitoanorma({
  consentMode: true,
  config: {
    policyVersion: '2026-12-01',
    cookiePolicyUrl: '/cookie-policy',
    services: [
      {
        id: 'google-analytics', name: 'Google Analytics 4', category: 'analytics', provider: 'Google Ireland Ltd',
        cookies: [{ name: '_ga', duration: '2 anni' }, { name: '_ga_*', duration: '2 anni' }],
      },
      { id: 'youtube', name: 'YouTube', category: 'marketing', provider: 'Google Ireland Ltd' },
    ],
  },
}));

app.get('/', (req, res) => {
  res.send('<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Home</title></head><body><h1>Home</h1></body></html>');
});

app.listen(3000);
```

Va prima delle rotte e di `express.static`. Se usi `compression()`, registra prima `compression()` e poi `sitoanorma()`. Il middleware funziona anche con `node:http`.

### Fastify

```js
import Fastify from 'fastify';
import { sitoanorma } from '@sitoanorma/node/fastify';

const app = Fastify();
await app.register(sitoanorma, {
  consentMode: true,
  config: { policyVersion: '2026-12-01', cookiePolicyUrl: '/cookie-policy' },
});
await app.listen({ port: 3000 });
```

Se comprimi le risposte con un plugin, registra prima `sitoanorma`.

### Hono

```js
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { sitoanorma } from '@sitoanorma/node/hono';

const app = new Hono();
app.use(sitoanorma({
  consentMode: true,
  config: { policyVersion: '2026-12-01', cookiePolicyUrl: '/cookie-policy' },
}));
serve({ fetch: app.fetch, port: 3000 });
```

Serve un ambiente con i file di `node_modules`, come Node.

## Che cosa fa

1. Scrive all'inizio dell'`<head>` la configurazione, il default di Consent Mode (se richiesto) e la dichiarazione dei servizi.
2. Serve il banner dal tuo sito, in `/_sitoanorma/`, e aggiunge `embed.js` alle pagine che contengono `<sa-embed>`.
3. Riscrive script e iframe dei fornitori noti in modo che partano solo dopo il consenso.

Tocca solo le risposte `text/html`. Legge la pagina intera prima di inviarla, quindi lo streaming dell'HTML diventa una risposta
unica; le altre risposte passano senza modifiche. Le pagine trasformate non hanno `ETag` né `Last-Modified`.

**Elenca in `config.services` anche i servizi presenti in una sola pagina.** Il banner chiede le categorie dei servizi
dichiarati e di quelli trovati nella pagina che il visitatore sta guardando. Se un fornitore riconosciuto manca dall'elenco, il
middleware lo segnala nel log.

## Opzioni

| Opzione | Predefinito | Effetto |
| --- | --- | --- |
| `config` | `{}` | Configurazione del [banner](https://github.com/sitoanorma/cookie-banner#opzioni), senza funzioni. |
| `consentMode` | `false` | Default di Google Consent Mode v2 nell'HTML. |
| `autoMark` | `true` | Blocca i fornitori noti; `false` oppure `{ trackers, exclude }`. |
| `nonce` | | `(req) => string`: nonce CSP della risposta. |
| `skip` | | `(req) => boolean`: pagine da lasciare come sono, per esempio l'amministrazione. |
| `assetsPath` | `/_sitoanorma` | Percorso dei file del banner. |
| `basePath` | `''` | Prefisso pubblico, se l'applicazione sta sotto un percorso. |
| `log` | `console.warn` | Dove scrivere gli avvisi; `false` li toglie. |

## Fornitori riconosciuti

| Servizio | Categoria | Riconosciuto da |
| --- | --- | --- |
| `google-tag-manager` | marketing | `googletagmanager.com/gtm.js` |
| `google-analytics` | analytics | `gtag/js?id=G-…`, `gtag('config', 'G-…')` |
| `google-ads` | marketing | `gtag/js?id=AW-…`, `googleadservices.com`, `googlesyndication.com` |
| `meta-pixel` | marketing | `connect.facebook.net/…/fbevents.js`, `fbq('init', …)` |
| `hotjar` | analytics | `static.hotjar.com` |
| `microsoft-clarity` | analytics | `clarity.ms/tag` |
| `linkedin-insight` | marketing | `snap.licdn.com` |
| `tiktok-pixel` | marketing | `analytics.tiktok.com` |
| `plausible` | analytics | `plausible.io/js/` |
| `youtube`, `vimeo` | marketing | iframe |
| `google-maps` | preferences | iframe |

```js
{
  autoMark: {
    exclude: ['plausible'],
    trackers: [
      { id: 'matomo', category: 'analytics', service: { name: 'Matomo', provider: 'Esempio Srl' }, src: [/\/matomo\.js/] },
    ],
  },
}
```

Dalle pagine spariscono i `<link>` con `preload`, `prefetch`, `preconnect`, `dns-prefetch` e `modulepreload` verso i servizi
bloccati. I middleware fanno lo stesso con l'header di risposta `Link`, di cui restano gli altri valori.

Si bloccano anche gli iframe e le immagini pixel dentro `<noscript>`: senza JavaScript il visitatore non può scegliere, quindi il
fornitore non viene contattato.

### Che cosa resta com'è

- Gli altri fornitori. Aggiungili con `autoMark.trackers`, oppure marca il tag a mano:
  `<script type="text/plain" data-legal-category="analytics" data-legal-service="…" data-legal-src="https://…">`.
- Gli elementi che hanno già `data-legal-category` e quelli con `data-automark="off"`.
- Gli script aggiunti nel browser dal codice del sito.

## Nelle pagine

```html
<sa-embed provider="youtube" video-id="dQw4w9WgXcQ" title="Presentazione"></sa-embed>
<button type="button" data-legal-action="reopen">Preferenze cookie</button>
<script>
  document.addEventListener('legal:consent', (e) => console.log(e.detail.categories));
</script>
```

Nel browser lo stato si legge con `window.legalConsent.has('analytics')`.

## `transformHtml()`

La stessa trasformazione su una stringa, per i server senza un middleware pronto. I due file del banner li pubblichi tu.

```js
import { transformHtml } from '@sitoanorma/node';

const { html, warnings } = transformHtml(
  '<html><head></head><body><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe></body></html>',
  { consentMode: true, config: { policyVersion: '2026-12-01' } },
  { bannerUrl: '/js/cookie-banner.min.js', embedUrl: '/js/embed.min.js' },
);
```

## Licenza

[PolyForm Shield 1.0.0](LICENSE) © [Magazzini UFO](https://magazziniufo.it): codice visibile, uso libero nei propri siti e in quelli dei clienti, anche per
lavoro. Non si può usare per realizzare un prodotto concorrente, nemmeno gratuito.
