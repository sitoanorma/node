/** Middleware per Hono su Node, Bun e Deno. Va registrato prima delle rotte e dopo compress(). */
import type { Context, MiddlewareHandler } from 'hono';
import { ASSET_HEADERS, STALE_HEADERS, charsetOf, createEngine, isAttachment, isHtml, type SitoanormaNodeOptions } from './core.ts';

export type { SitoanormaNodeOptions } from './core.ts';

export function sitoanorma(options: SitoanormaNodeOptions<Context> = {}): MiddlewareHandler {
  const engine = createEngine<Context>(options);

  return async (c, next) => {
    const method = c.req.method;
    const asset = method === 'GET' || method === 'HEAD' ? engine.asset(c.req.path) : undefined;
    if (asset) return new Response(method === 'HEAD' ? null : new Uint8Array(asset.body), { headers: ASSET_HEADERS });
    await next();
    if (engine.skip(c)) return;

    const res = c.res;
    const type = res.headers.get('content-type');
    if (!res.body || !isHtml(type) || isAttachment(res.headers.get('content-disposition')) || res.status === 206) return;
    const encoding = res.headers.get('content-encoding');
    if (encoding && encoding !== 'identity') {
      engine.warn(`HTML già compresso (${encoding}), pagina lasciata com'è: registra sitoanorma() dopo compress(). Primo caso: ${c.req.path}`);
      return;
    }
    if (charsetOf(type!) !== 'utf8') {
      engine.warn(`codifica non gestita in "${type}", pagina lasciata com'è. Primo caso: ${c.req.path}`);
      return;
    }
    const headers = new Headers(res.headers);
    for (const h of STALE_HEADERS) headers.delete(h);
    const link = engine.link(headers.get('link'));
    if (link) headers.set('link', String(link));
    else headers.delete('link');
    const html = engine.transform(await res.text(), c, c.req.path);
    // Hono unisce gli header della risposta precedente: si azzera prima di sostituirla.
    c.res = undefined;
    c.res = new Response(html, { status: res.status, statusText: res.statusText, headers });
  };
}

export default sitoanorma;
