import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transformHtml } from '../src/comune/html.ts';

const A = { bannerUrl: '/_s/b.js', embedUrl: '/_s/e.js' };

test('configurazione dopo il charset e prima di ogni script; tracker bloccati e dichiarati', () => {
  const { html, changes } = transformHtml('<!doctype html><html><head><meta charset="utf-8"><script src="https://www.googletagmanager.com/gtag/js?id=G-X1"></script></head><body></body></html>', { consentMode: true, config: { policyVersion: '1' } }, { ...A, nonce: 'n"1' });
  const order = ['<meta charset="utf-8">', 'id="sitoanorma-consent"', '"consent","default"', 'data-legal="cookie-declaration"', 'src="/_s/b.js"', 'type="text/plain"'].map((s) => html.indexOf(s));
  assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1]!)), order.join());
  assert.match(html, /nonce="n&quot;1"/);
  assert.match(html, /"id":"google-analytics"/);
  assert.doesNotMatch(html, /<script src="https/);
  assert.equal(changes.length, 1);
});

test('embed.js solo con <sa-embed>; frammenti senza head: solo blocco; niente doppioni', () => {
  const page = (b: string) => `<html><head></head><body>${b}</body></html>`;
  assert.doesNotMatch(transformHtml(page(''), {}, A).html, /e\.js/);
  const one = transformHtml(page('<sa-embed provider="youtube" video-id="abcd"></sa-embed>'), {}, A).html;
  assert.match(one, /e\.js/);
  assert.equal(transformHtml(one, {}, A).html, one);
  const f = transformHtml('<header>x</header><iframe src="https://www.youtube.com/embed/abcd"></iframe>', {}, A).html;
  assert.doesNotMatch(f, /sitoanorma-consent/);
  assert.match(f, /data-legal-src="https:\/\/www\.youtube/);
});

test('<head> in un commento non conta, <header> non è <head>', () => {
  const { html } = transformHtml('<html><!-- <head> --><head lang="it"><title>x</title></head><header></header></html>', {}, A);
  assert.ok(html.indexOf('sitoanorma-consent') > html.indexOf('<head lang="it">'));
});

test('servizi del sito nella dichiarazione, quella del sito vince; autoMark false lascia i tag', () => {
  const own = '<script type="application/json" data-legal="cookie-declaration">{}</script>';
  assert.equal(transformHtml(`<head>${own}</head>`, { config: { services: [{ id: 'a', name: 'A', category: 'analytics' }] } }, A).html.match(/cookie-declaration/g)!.length, 1);
  const raw = '<head><link rel="preconnect" href="https://static.hotjar.com"><script src="https://static.hotjar.com/x.js"></script></head>';
  assert.ok(transformHtml(raw, { autoMark: false }, A).html.endsWith(raw.slice('<head>'.length)));
  assert.doesNotMatch(transformHtml(raw, {}, A).html, /<link/);
});
