// I tre middleware su server veri, con richieste HTTP vere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import express from 'express';
import compression from 'compression';
import Fastify from 'fastify';
import { Hono } from 'hono';
import { sitoanorma as forExpress } from '../dist/express.js';
import { sitoanorma as forFastify } from '../dist/fastify.js';
import { sitoanorma as forHono } from '../dist/hono.js';
import { linkCleaner } from '../dist/link.js';

const PAGE = '<!doctype html><html><head><meta charset="utf-8"><title>è</title><script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST1"></script></head><body><iframe src="https://www.youtube.com/embed/abcd1234"></iframe>è</body></html>';
const opts = { consentMode: true, config: { policyVersion: '1', cookiePolicyUrl: '/c' }, nonce: () => 'abc', skip: (r) => (r.path ?? r.url ?? r.req?.path ?? '').includes('/admin') };

function get(port, path, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    http.request({ port, host: '127.0.0.1', path, headers, method }, (res) => {
      const b = [];
      res.on('data', (c) => b.push(c)).on('end', () => resolve({ status: res.statusCode, headers: res.headers, buf: Buffer.concat(b), body: Buffer.concat(b).toString() }));
    }).on('error', reject).end();
  });
}
async function listen(handler, fn) {
  const s = http.createServer(handler).listen(0, '127.0.0.1');
  await new Promise((r) => s.once('listening', r));
  try { await fn(s.address().port); } finally { s.closeAllConnections(); s.close(); }
}
function checkPage(r) {
  assert.equal(r.status, 200);
  assert.match(r.body, /<meta charset="utf-8"><script id="sitoanorma-consent" nonce="abc">window\.legalConsentConfig/);
  assert.match(r.body, /data-legal-src="https:\/\/www\.googletagmanager\.com/);
  assert.match(r.body, /<iframe data-legal-category="marketing"/);
  assert.match(r.body, /è<\/body><\/html>$/);
  if (r.headers['content-length']) assert.equal(Number(r.headers['content-length']), r.buf.length);
}
async function checkAsset(port, body) {
  const src = /<script defer src="([^"]+)"/.exec(body)[1];
  const a = await get(port, src);
  assert.equal(a.status, 200);
  assert.match(a.headers['content-type'], /javascript/);
  assert.match(a.headers['cache-control'], /immutable/);
  assert.ok(a.buf.length > 10000);
}

test('Express: send, streaming, writeHead, file statici, JSON, HEAD, 304, skip', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sa-node-'));
  writeFileSync(join(dir, 'statica.html'), PAGE);
  const app = express();
  app.use(forExpress(opts));
  app.get('/', (_, res) => res.send(PAGE));
  app.get('/admin', (_, res) => res.send(PAGE));
  app.get('/json', (_, res) => res.json({ html: PAGE }));
  app.get('/vuota', (_, res) => res.status(204).end());
  app.get('/stream', (_, res) => { res.setHeader('content-type', 'text/html'); const b = Buffer.from(PAGE); let i = 0; const t = setInterval(() => { if (i >= b.length) { clearInterval(t); res.end(); } else { res.write(b.subarray(i, i + 37)); i += 37; } }, 1); });
  app.get('/head', (_, res) => { res.writeHead(200, 'OK', { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(PAGE), 'X-Uno': '1' }); res.end(PAGE); });
  app.get('/piatto', (_, res) => { res.writeHead(200, ['Content-Type', 'text/html', 'X-Uno', '1']); res.end(PAGE); });
  app.use(express.static(dir));
  await listen(app, async (p) => {
    for (const u of ['/', '/stream', '/head', '/piatto', '/statica.html']) checkPage(await get(p, u));
    assert.equal((await get(p, '/head')).headers['x-uno'], '1');
    assert.equal((await get(p, '/admin')).body, PAGE);
    assert.equal(JSON.parse((await get(p, '/json')).body).html, PAGE);
    assert.equal((await get(p, '/vuota')).status, 204);
    const h = await get(p, '/', {}, 'HEAD');
    assert.equal(h.status, 200);
    assert.equal(h.body, '');
    // Copia in cache di prima del banner: la pagina arriva di nuovo intera.
    const plain = express().use(express.static(dir));
    let etag;
    await listen(plain, async (q) => { etag = (await get(q, '/statica.html')).headers.etag; });
    checkPage(await get(p, '/statica.html', { accept: 'text/html', 'if-none-match': etag }));
    await checkAsset(p, (await get(p, '/')).body);
  });
  rmSync(dir, { recursive: true });
});

test('Express con compression() prima: pagina compressa e trasformata; nell\'ordine sbagliato avvisa', async () => {
  const good = express().use(compression({ threshold: 0 })).use(forExpress(opts)).get('/', (_, res) => res.send(PAGE));
  await listen(good, async (p) => {
    const r = await get(p, '/', { 'accept-encoding': 'gzip' });
    assert.equal(r.headers['content-encoding'], 'gzip');
    checkPage({ ...r, headers: {}, body: gunzipSync(r.buf).toString() });
  });
  const log = [];
  const bad = express().use(forExpress({ ...opts, log: (m) => log.push(m) })).use(compression({ threshold: 0 })).get('/', (_, res) => res.send(PAGE));
  await listen(bad, async (p) => {
    const r = await get(p, '/', { 'accept-encoding': 'gzip' });
    assert.equal(gunzipSync(r.buf).toString(), PAGE);
  });
  assert.match(log.join(), /già compresso/);
});

test('Allegati HTML da scaricare: restano com\'erano nei tre middleware', async () => {
  const cd = 'attachment; filename="fattura.html"';
  const ex = express().use(forExpress(opts)).get('/', (_, res) => res.set('Content-Disposition', cd).send(PAGE));
  await listen(ex, async (p) => assert.equal((await get(p, '/')).body, PAGE));
  const fa = Fastify();
  await fa.register(forFastify, opts);
  fa.get('/', (_, r) => r.header('content-disposition', cd).type('text/html').send(PAGE));
  assert.equal((await fa.inject('/')).body, PAGE);
  await fa.close();
  const ho = new Hono();
  ho.use(forHono(opts));
  ho.get('/', (c) => c.html(PAGE, 200, { 'content-disposition': cd }));
  assert.equal(await (await ho.request('/')).text(), PAGE);
});

const OWN = '</app.css>; rel=preload; as=style';
const OTHER = '<https://esempio.it/?a=1,2>; rel="canonical"; title="uno, due"';
const HINTS = '<https://www.googletagmanager.com/gtag/js?id=G-1,2>; as=script; rel="preload", <https://connect.facebook.net>; rel=preconnect';

test('Link: via gli indizi verso i servizi bloccati, il resto invariato', async () => {
  const clean = linkCleaner({ trackers: [{ id: 'mio', category: 'analytics', service: { name: 'Mio' }, src: [/mio\.example/] }], exclude: ['hotjar'] });
  for (const rel of ['preload', 'prefetch', 'preconnect', 'dns-prefetch', 'modulepreload', '"preload nofollow"', 'PRELOAD']) assert.equal(clean(`<//www.clarity.ms/tag/x>; rel=${rel}`), '', rel);
  assert.equal(clean(`${HINTS}, ${OWN}, ${OTHER}`), `${OWN}, ${OTHER}`);
  assert.equal(clean('<https://mio.example/t.js>;rel=preload,</a,b.js>;rel=preload'), '</a,b.js>;rel=preload');
  for (const same of [`${OWN} ,  ${OTHER}`, '<https://www.youtube.com/@noi>; rel="me"', '<https://static.hotjar.com>; rel=preconnect', '<https://nonclarity.ms>; rel=preconnect', 'rotto "<', '']) assert.equal(clean(same), same);
});

test('Link nei tre middleware: più valori, header ripetuti, autoMark spento', async () => {
  const join2 = (v) => String(v).replace(/,\s+/g, ',');
  const want = join2(`${OWN},${OTHER}`);
  for (const [o, expected] of [[opts, want], [{ ...opts, autoMark: false }, join2(`${HINTS},${OWN},${OTHER}`)]]) {
    const ex = express().use(forExpress(o));
    ex.get('/', (_, res) => { res.append('Link', HINTS); res.append('Link', `${OWN}, ${OTHER}`); res.send(PAGE); });
    ex.get('/solo', (_, res) => { res.set('Link', HINTS); res.send(PAGE); });
    ex.get('/early', (_, res) => { res.writeEarlyHints({ link: [HINTS.split(', ')[1], OWN] }); res.send(PAGE); });
    await listen(ex, async (p) => {
      assert.equal(join2((await get(p, '/')).headers.link), expected);
      const early = await new Promise((resolve, reject) => {
        let info;
        http.get({ port: p, host: '127.0.0.1', path: '/early' }, (res) => res.resume().on('end', () => resolve(info))).on('information', (i) => { info = i.headers.link; }).on('error', reject);
      });
      assert.equal(early.includes('facebook'), o.autoMark === false);
      assert.ok(early.includes('/app.css'));
      if (o === opts) assert.equal((await get(p, '/solo')).headers.link, undefined);
    });

    const fa = Fastify();
    await fa.register(forFastify, o);
    fa.get('/', (_, r) => r.header('link', [HINTS, `${OWN}, ${OTHER}`]).type('text/html').send(PAGE));
    fa.get('/solo', (_, r) => r.header('link', HINTS).type('text/html').send(PAGE));
    assert.equal(join2((await fa.inject('/')).headers.link), expected);
    if (o === opts) assert.equal((await fa.inject('/solo')).headers.link, undefined);
    await fa.close();

    const ho = new Hono();
    ho.use(forHono(o));
    ho.get('/', (c) => { c.header('Link', HINTS); c.header('Link', `${OWN}, ${OTHER}`, { append: true }); return c.html(PAGE); });
    ho.get('/solo', (c) => { c.header('Link', HINTS); return c.html(PAGE); });
    assert.equal(join2((await ho.request('/')).headers.get('link')), expected);
    if (o === opts) assert.equal((await ho.request('/solo')).headers.get('link'), null);
  }
});

test('node:http senza framework', async () => {
  const mw = forExpress(opts);
  await listen((req, res) => mw(req, res, () => { res.setHeader('Content-Type', 'text/html'); res.end(PAGE); }), async (p) => checkPage(await get(p, '/')));
});

test('Fastify: stringa, stream, JSON, skip, file del banner', async () => {
  const app = Fastify();
  await app.register(forFastify, opts);
  app.get('/', (_, r) => r.type('text/html').send(PAGE));
  app.get('/stream', (_, r) => r.type('text/html').send(Readable.from([Buffer.from(PAGE)])));
  app.get('/admin', (_, r) => r.type('text/html').send(PAGE));
  app.get('/json', () => ({ html: PAGE }));
  await app.listen({ port: 0, host: '127.0.0.1' });
  try {
    const p = app.server.address().port;
    checkPage(await get(p, '/'));
    checkPage(await get(p, '/stream'));
    assert.equal((await get(p, '/admin')).body, PAGE);
    assert.equal(JSON.parse((await get(p, '/json')).body).html, PAGE);
    await checkAsset(p, (await get(p, '/')).body);
  } finally { await app.close(); }
});

test('Hono: pagina, JSON, skip, HEAD, header conservati, file del banner', async () => {
  const app = new Hono();
  app.use(forHono(opts));
  app.get('/', (c) => { c.header('X-Uno', '1'); c.header('ETag', '"a"'); return c.html(PAGE); });
  app.get('/admin', (c) => c.html(PAGE));
  app.get('/json', (c) => c.json({ html: PAGE }));
  const r = await app.request('/');
  const body = await r.text();
  checkPage({ status: r.status, headers: {}, body, buf: Buffer.from(body) });
  assert.equal(r.headers.get('x-uno'), '1');
  assert.equal(r.headers.get('etag'), null);
  assert.equal(await (await app.request('/admin')).text(), PAGE);
  assert.equal((await (await app.request('/json')).json()).html, PAGE);
  const a = await app.request(/<script defer src="([^"]+)"/.exec(body)[1]);
  assert.match(a.headers.get('content-type'), /javascript/);
  assert.ok((await a.text()).length > 10000);
});
