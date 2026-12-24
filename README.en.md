<p align="center">
  <a href="https://sitoanorma.it/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=node">
    <img src="https://raw.githubusercontent.com/sitoanorma/cookie-banner/main/.github/logo.svg" alt="SitoANorma" width="72" height="72">
  </a>
</p>

<h1 align="center">@sitoanorma/node</h1>

<p align="center">
  The free cookie banner by <a href="https://sitoanorma.it/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=node"><strong>SitoANorma</strong></a> for Express, Fastify and Hono.<br>
  A middleware that adds the banner to HTML pages and blocks third-party scripts and embeds until consent.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@sitoanorma/node"><img src="https://img.shields.io/npm/v/@sitoanorma/node?color=1a56db" alt="npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-PolyForm_Shield-1a56db" alt="PolyForm Shield 1.0.0 license"></a>
</p>

Italiano: [README.md](README.md)

For sites that render HTML on the server, with any template engine. Your pages do not need to change.

## Installation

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
    lang: 'en',
    policyVersion: '2026-12-01',
    cookiePolicyUrl: '/cookie-policy',
    services: [
      {
        id: 'google-analytics', name: 'Google Analytics 4', category: 'analytics', provider: 'Google Ireland Ltd',
        cookies: [{ name: '_ga', duration: '2 years' }, { name: '_ga_*', duration: '2 years' }],
      },
      { id: 'youtube', name: 'YouTube', category: 'marketing', provider: 'Google Ireland Ltd' },
    ],
  },
}));

app.get('/', (req, res) => {
  res.send('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Home</title></head><body><h1>Home</h1></body></html>');
});

app.listen(3000);
```

Register it before your routes and `express.static`. If you use `compression()`, register `compression()` first and then `sitoanorma()`. The middleware also works with `node:http`.

### Fastify

```js
import Fastify from 'fastify';
import { sitoanorma } from '@sitoanorma/node/fastify';

const app = Fastify();
await app.register(sitoanorma, {
  consentMode: true,
  config: { lang: 'en', policyVersion: '2026-12-01', cookiePolicyUrl: '/cookie-policy' },
});
await app.listen({ port: 3000 });
```

If a plugin compresses your responses, register `sitoanorma` first.

### Hono

```js
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { sitoanorma } from '@sitoanorma/node/hono';

const app = new Hono();
app.use(sitoanorma({
  consentMode: true,
  config: { lang: 'en', policyVersion: '2026-12-01', cookiePolicyUrl: '/cookie-policy' },
}));
serve({ fetch: app.fetch, port: 3000 });
```

It needs a runtime that can read `node_modules`, such as Node.

## What it does

1. Writes the configuration, the Consent Mode default (if enabled) and the service declaration at the start of the `<head>`.
2. Serves the banner from your own site, under `/_sitoanorma/`, and adds `embed.js` to pages that contain `<sa-embed>`.
3. Rewrites scripts and iframes of known providers so that they start only after consent.

It only touches `text/html` responses. It reads the whole page before sending it, so streamed HTML becomes a single response;
everything else passes through unchanged. Transformed pages have no `ETag` or `Last-Modified`.

**List every service in `config.services`, including those used on a single page.** The banner asks for the categories of the
declared services and of those found on the page the visitor is viewing. If a detected provider is missing from the list, the
middleware reports it in the log.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `config` | `{}` | Configuration of the [banner](https://github.com/sitoanorma/cookie-banner#opzioni), without functions. |
| `consentMode` | `false` | Google Consent Mode v2 default in the HTML. |
| `autoMark` | `true` | Blocks known providers; `false` or `{ trackers, exclude }`. |
| `nonce` | | `(req) => string`: CSP nonce of the response. |
| `skip` | | `(req) => boolean`: pages to leave alone, such as the admin area. |
| `assetsPath` | `/_sitoanorma` | Path of the banner files. |
| `basePath` | `''` | Public prefix, if the app is mounted under a path. |
| `log` | `console.warn` | Where warnings go; `false` silences them. |

## Detected providers

| Service | Category | Detected from |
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
      { id: 'matomo', category: 'analytics', service: { name: 'Matomo', provider: 'Example Ltd' }, src: [/\/matomo\.js/] },
    ],
  },
}
```

`<link>` tags with `preload`, `prefetch`, `preconnect`, `dns-prefetch` and `modulepreload` to blocked services are removed from
the pages. The middleware does the same with the `Link` response header, and its other values stay.

Iframes and pixel images inside `<noscript>` are blocked too: without JavaScript the visitor cannot choose, so the provider is
not contacted.

### What is left alone

- Other providers. Add them with `autoMark.trackers`, or mark the tag by hand:
  `<script type="text/plain" data-legal-category="analytics" data-legal-service="…" data-legal-src="https://…">`.
- Elements that already have `data-legal-category` and those with `data-automark="off"`.
- Scripts added in the browser by the site's own code.

## In your pages

```html
<sa-embed provider="youtube" video-id="dQw4w9WgXcQ" title="Introduction"></sa-embed>
<button type="button" data-legal-action="reopen">Cookie settings</button>
<script>
  document.addEventListener('legal:consent', (e) => console.log(e.detail.categories));
</script>
```

In the browser, read the state with `window.legalConsent.has('analytics')`.

## `transformHtml()`

The same transformation on a string, for servers without a ready-made middleware. You publish the two banner files yourself.

```js
import { transformHtml } from '@sitoanorma/node';

const { html, warnings } = transformHtml(
  '<html><head></head><body><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe></body></html>',
  { consentMode: true, config: { policyVersion: '2026-12-01' } },
  { bannerUrl: '/js/cookie-banner.min.js', embedUrl: '/js/embed.min.js' },
);
```

## License

[PolyForm Shield 1.0.0](LICENSE) © [Magazzini UFO](https://magazziniufo.it): source available, free to use on your own sites and on your clients' sites, including
paid work. You may not use it to build a competing product, not even a free one.
