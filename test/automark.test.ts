import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autoMark, buildServices, markedServices, parseAttrs, summary } from '../src/comune/automark.ts';

const page = readFileSync(new URL('./fixtures/page.html', import.meta.url), 'utf8');

test('marca GA4, GTM, Meta Pixel e YouTube; lascia il resto', () => {
  const r = autoMark(page);
  const ids = r.changes.map((c) => c.service);
  assert.deepEqual(ids, ['google-analytics', 'google-analytics', 'google-tag-manager', 'meta-pixel', 'google-tag-manager', 'youtube']);
  assert.match(r.html, /<script type="text\/plain" async data-legal-category="analytics" data-legal-service="google-analytics" data-legal-src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-ABC123"><\/script>/);
  assert.match(r.html, /<script type="text\/plain" data-legal-category="marketing" data-legal-service="meta-pixel">\n!function/);
  assert.match(r.html, /<iframe width="560" height="315" title="Video" allowfullscreen data-legal-category="marketing" data-legal-service="youtube" data-legal-src="https:\/\/www\.youtube\.com\/embed\/dQw4w9WgXcQ\?si=a&amp;b=1">/);
  // nessun src rimasto sull'iframe di YouTube
  assert.doesNotMatch(r.html, / src="https:\/\/www\.youtube\.com\/embed\/dQw4w9WgXcQ/);
  // invariati: JSON-LD, script del sito, commenti, data-automark="off", già marcati
  assert.match(r.html, /<script type="application\/ld\+json">/);
  assert.match(r.html, /<script src="\/js\/app\.js"><\/script>/);
  assert.match(r.html, /<noscript><iframe height="0" width="0" data-legal-category="marketing" data-legal-service="google-tag-manager" data-legal-src="https:\/\/www\.googletagmanager\.com\/ns\.html/);
  assert.match(r.html, /<!-- <iframe src="https:\/\/www\.youtube\.com\/embed\/commentato"><\/iframe> -->/);
  assert.match(r.html, /<iframe src="https:\/\/player\.vimeo\.com\/video\/76979871" data-automark="off"/);
  assert.match(r.html, /<iframe src="https:\/\/www\.google\.com\/maps\/embed\?pb=1" data-legal-category="preferences"/);
});

test('idempotente: una seconda passata non cambia nulla', () => {
  const once = autoMark(page).html;
  const twice = autoMark(once);
  assert.equal(twice.html, once);
  assert.equal(twice.changes.length, 0);
});

test('script module conserva il tipo in data-legal-type', () => {
  const r = autoMark('<script type="module" src="https://static.hotjar.com/c/hotjar-1.js"></script>');
  assert.equal(r.html, '<script type="text/plain" data-legal-category="analytics" data-legal-service="hotjar" data-legal-type="module" data-legal-src="https://static.hotjar.com/c/hotjar-1.js"></script>');
});

test('default di Consent Mode insieme a un altro fornitore: si blocca', () => {
  for (const [code, id] of [["fbq('init','1')", 'meta-pixel'], ["s.src='https://www.clarity.ms/tag/x'", 'microsoft-clarity'], ["gtag('config','G-1');s.src='https://www.googletagmanager.com/gtm.js?id=GTM-1'", 'google-tag-manager']]) {
    const r = autoMark(`<script>gtag('consent','default',{});${code};</script>`);
    assert.deepEqual([r.changes.map((c) => c.service), r.warnings], [[id], []], code);
  }
});

test('gli script bloccati che aspettano DOMContentLoaded o load partono lo stesso', () => {
  const r = autoMark(`<script>document.addEventListener('DOMContentLoaded', () => fbq('init','1'));window.addEventListener("load", f);x.document.addEventListener('DOMContentLoaded', g);</script>`);
  assert.ok(r.html.includes('("DOMContentLoaded", () => fbq') && r.html.includes('("load", f)') && r.html.includes("x.document.addEventListener('DOMContentLoaded', g)"));
});

test('non tocca lo script con il default di Consent Mode e avvisa', () => {
  const html = "<script>gtag('consent','default',{analytics_storage:'denied'});gtag('js', new Date());gtag('config','G-1');</script>";
  const r = autoMark(html);
  assert.equal(r.html, html);
  assert.equal(r.warnings.length, 1);
});

test('tracker personalizzati ed esclusioni', () => {
  const html = '<script src="https://cdn.matomo.cloud/x/matomo.js"></script><iframe src="https://www.youtube.com/embed/x"></iframe>';
  const r = autoMark(html, {
    exclude: ['youtube'],
    trackers: [{ id: 'matomo', category: 'analytics', service: { name: 'Matomo' }, src: [/matomo\.js/] }],
  });
  assert.deepEqual(r.changes.map((c) => c.service), ['matomo']);
  assert.match(r.html, /<iframe src="https:\/\/www\.youtube\.com\/embed\/x">/);
});

test('attributi tra apici singoli con virgolette', () => {
  const r = autoMark(`<iframe src='https://player.vimeo.com/video/1' title='Il "video"'>`);
  assert.equal(r.html, `<iframe title='Il "video"' data-legal-category="marketing" data-legal-service="vimeo" data-legal-src="https://player.vimeo.com/video/1">`);
});

test('parseAttrs', () => {
  assert.deepEqual(parseAttrs(' async src=a.js data-x="1"'), [
    { name: 'async', value: null, quote: '' },
    { name: 'src', value: 'a.js', quote: '"' },
    { name: 'data-x', value: '1', quote: '"' },
  ]);
});

test('servizi: quelli dell\'utente vincono, quelli trovati si aggiungono, gli sconosciuti si segnalano', () => {
  const marked = autoMark(page).html;
  const found = markedServices(marked);
  assert.deepEqual(markedServices('<sa-embed provider="vimeo" video-id="1"></sa-embed>'), ['vimeo']);
  assert.deepEqual(found.sort(), ['google-analytics', 'google-maps', 'google-tag-manager', 'meta-pixel', 'youtube']);
  const user = [{ id: 'google-analytics', name: 'GA del sito', category: 'analytics' as const }];
  const b = buildServices([...found, 'widget-x'], user);
  assert.equal(b.services[0]?.name, 'GA del sito');
  assert.deepEqual(b.added.sort(), ['google-maps', 'google-tag-manager', 'meta-pixel', 'youtube']);
  assert.deepEqual(b.unknown, ['widget-x']);
  const meta = b.services.find((s) => s.id === 'meta-pixel');
  assert.equal(meta?.category, 'marketing');
  assert.equal(meta?.provider, 'Meta Platforms Ireland Ltd');
});

test('riepilogo per il log', () => {
  assert.deepEqual(summary(new Map(), 3), ['autoMark: nessun tracker da marcare in 3 pagine.']);
  assert.deepEqual(summary(new Map([['youtube', 1], ['google-analytics', 2]]), 2), [
    'autoMark: 3 elementi marcati in 2 pagine.',
    '  google-analytics: 2',
    '  youtube: 1',
  ]);
});

test('<link> anticipati verso i fornitori bloccati: via; gli altri identici', () => {
  const gone = [
    '<link rel="preconnect" href="https://www.googletagmanager.com">', "<link rel='dns-prefetch' href='//connect.facebook.net' />", '<LINK href=https://static.hotjar.com rel=PREFETCH crossorigin>',
    '<link rel="preload" as="script" href="https://www.clarity.ms/tag/x" title="a > b">', '<link rel="modulepreload" href="https://mio.example/t.js">', '<link\nrel="preconnect nofollow"\nhref="https://i.ytimg.com">',
  ];
  const kept = [
    '<link rel="stylesheet" href="/app.css">', '<link rel="preload" href="/mio.example/t.js" as="script">', '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>', '<link rel=me href="https://www.youtube.com/@noi">',
    '<link rel="canonical" href="https://esempio.it/">', '<link rel="preconnect" href="https://nonclarity.ms">', '<link rel="preconnect" href="https://vimeocdn.com">', '<link rel="preconnect" href="https://www.youtube.com" data-automark="off">', '<link-card rel="preconnect" href="https://www.youtube.com"></link-card>',
  ];
  const hint = gone[0]!;
  const inside = [`<!-- ${hint} -->`, `<script>var a='${hint.replaceAll('"', '\\"')}';</script>`, `<style>/* ${hint} */</style>`, `<textarea>${hint}</textarea>`, `<template><template></template>${hint}</template>`];
  const options = { trackers: [{ id: 'mio', category: 'analytics' as const, service: { name: 'Mio' }, src: [/mio\.example/] }], exclude: ['vimeo'] };
  const r = autoMark([...gone, ...kept, ...inside, hint].join(''), options);
  assert.equal(r.html, [...kept, ...inside].join(''));
  assert.equal(r.changes.length, 0);
  // gli script dentro <template> si bloccano ancora, quelli scritti in una <textarea> sono testo
  const s = '<script src="https://static.hotjar.com/a.js"></script>';
  assert.match(autoMark(`<template>${s}</template>`).html, /data-legal-src/);
  assert.equal(autoMark(`<textarea>${s}</textarea>`).html, `<textarea>${s}</textarea>`);
});

test('pagina grande con tag rotti: tempo contenuto', () => {
  const page = '<link rel="preconnect" href="https://www.youtube.com'.repeat(2000) + '<p>x</p><link rel="icon" href="/i.png">'.repeat(40000);
  const start = performance.now();
  autoMark(page);
  assert.ok(performance.now() - start < 3000);
});

test('noscript e immagini pixel: bloccati anche per chi non ha JavaScript', () => {
  const r = autoMark(
    '<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-X" height="0"></iframe><img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=1&amp;ev=PageView&amp;noscript=1"/></noscript><img src="/logo.png" alt="a > b"><img src="https://www.facebook.com/trofeo.png">',
  );
  assert.deepEqual(r.changes.map((c) => [c.service, c.element]), [['google-tag-manager', 'iframe'], ['meta-pixel', 'img']]);
  assert.equal(
    r.html,
    '<noscript><iframe height="0" data-legal-category="marketing" data-legal-service="google-tag-manager" data-legal-src="https://www.googletagmanager.com/ns.html?id=GTM-X"></iframe><img height="1" width="1" style="display:none" data-legal-category="marketing" data-legal-service="meta-pixel" data-legal-src="https://www.facebook.com/tr?id=1&amp;ev=PageView&amp;noscript=1"></noscript><img src="/logo.png" alt="a > b"><img src="https://www.facebook.com/trofeo.png">',
  );
  assert.equal(autoMark(r.html).html, r.html);
});

test('un ">" dentro un attributo non nasconde il tracker', () => {
  assert.equal(autoMark('<script data-x="a>b" src="https://static.hotjar.com/a.js"></script>').changes.length, 1);
  assert.equal(autoMark('<iframe title="A > B" src="https://player.vimeo.com/video/1"></iframe>').changes.length, 1);
  // virgolette spaiate: il browser legge comunque src
  assert.equal(autoMark('<script src="https://static.hotjar.com/a.js" data-y=\'></script><p>x</p>').changes.length, 1);
});

test('espressioni con il flag g: ogni pagina dà lo stesso risultato', () => {
  const options = { trackers: [{ id: 'mio', category: 'analytics' as const, service: { name: 'Mio' }, src: [/mio\.example/g] }] };
  const html = '<script src="https://mio.example/a.js"></script>';
  assert.deepEqual([1, 2, 3].map(() => autoMark(html, options).changes.length), [1, 1, 1]);
});

test('mappe di Google senza /embed nel percorso', () => {
  for (const src of ['https://www.google.com/maps?q=Lodi&output=embed', 'https://www.google.com/maps/d/embed?mid=1', 'https://maps.google.it/maps?q=x']) assert.equal(autoMark(`<iframe src="${src}"></iframe>`).changes[0]?.service, 'google-maps');
});
