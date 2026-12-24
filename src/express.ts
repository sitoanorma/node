/**
 * Middleware per Express, e per ogni server con la firma (req, res, next): Connect, NestJS, Polka, node:http.
 * Va registrato prima delle rotte e dopo compression().
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ASSET_HEADERS, STALE_HEADERS, charsetOf, createEngine, isAttachment, isHtml, type SitoanormaNodeOptions } from './core.ts';

export type { SitoanormaNodeOptions } from './core.ts';
export type Middleware = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void;

type Callback = (err?: Error | null) => void;

export function sitoanorma(options: SitoanormaNodeOptions<IncomingMessage> = {}): Middleware {
  const engine = createEngine(options);

  return function sitoanormaMiddleware(req, res, next) {
    const url = (req as { originalUrl?: string }).originalUrl ?? req.url ?? '/';
    const path = (req.url ?? '/').split('?', 1)[0]!;
    const asset = req.method === 'GET' || req.method === 'HEAD' ? engine.asset(path) : undefined;
    if (asset) {
      res.writeHead(200, { ...ASSET_HEADERS, 'content-length': asset.body.length });
      res.end(req.method === 'HEAD' ? undefined : asset.body);
      return;
    }
    if (engine.skip(req)) return next();

    // La copia nella cache del browser può essere di prima del banner: per le pagine niente risposte 304 né parziali.
    if (/text\/html/i.test(req.headers.accept ?? '')) {
      delete req.headers['if-none-match'];
      delete req.headers['if-modified-since'];
      delete req.headers.range;
    }

    const write = res.write;
    const end = res.end;
    const writeHead = res.writeHead;
    const flushHeaders = res.flushHeaders;
    const chunks: Buffer[] = [];
    let mode: 'unknown' | 'html' | 'pass' = 'unknown';

    // I 103 Early Hints arrivano al browser prima della pagina: stessa pulizia.
    const early = res.writeEarlyHints;
    if (early) res.writeEarlyHints = function (hints, cb) {
      const { link: before, ...others } = hints;
      const link = engine.link(before);
      if (link) early.call(res, { ...others, link }, cb);
      else cb?.();
    };

    const restore = () => {
      res.write = write;
      res.end = end;
      res.writeHead = writeHead;
      res.flushHeaders = flushHeaders;
    };

    /** Decide alla prima scrittura, quando il tipo di contenuto è noto. */
    const decide = (): boolean => {
      if (mode !== 'unknown') return mode === 'html';
      const type = res.getHeader('content-type');
      const encoding = res.getHeader('content-encoding');
      const html = !res.headersSent && isHtml(type) && !isAttachment(res.getHeader('content-disposition')) && res.statusCode !== 206 && res.statusCode !== 304 && res.statusCode !== 204;
      if (html && encoding && encoding !== 'identity') {
        engine.warn(`HTML già compresso (${String(encoding)}), pagina lasciata com'è: registra sitoanorma() dopo compression(). Primo caso: ${url}`);
        mode = 'pass';
      } else if (html && charsetOf(String(type)) === null) {
        engine.warn(`codifica non gestita in "${String(type)}", pagina lasciata com'è. Primo caso: ${url}`);
        mode = 'pass';
      } else mode = html ? 'html' : 'pass';
      if (mode === 'pass') restore();
      return mode === 'html';
    };

    const push = (chunk: unknown, enc?: unknown) => {
      if (chunk === undefined || chunk === null) return;
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, typeof enc === 'string' ? (enc as BufferEncoding) : 'utf8') : Buffer.from(chunk as Uint8Array));
    };

    // writeHead con gli header: si registrano con setHeader e si aspetta il corpo.
    res.writeHead = function (status: number, ...rest: unknown[]) {
      res.statusCode = status;
      if (typeof rest[0] === 'string') res.statusMessage = rest.shift() as string;
      const h = rest[0] as Record<string, string | number | string[]> | unknown[] | undefined;
      if (Array.isArray(h)) {
        // Elenco piatto [nome, valore, nome, valore] oppure elenco di coppie.
        const flat = (h as unknown[]).flat() as string[];
        for (let i = 0; i + 1 < flat.length; i += 2) res.appendHeader(flat[i]!, flat[i + 1]!);
      } else if (h) for (const [k, v] of Object.entries(h)) if (v !== undefined) res.setHeader(k, v);
      if (!decide()) writeHead.call(res, res.statusCode);
      return res;
    } as typeof res.writeHead;

    // Con lo streaming gli header dell'HTML partono alla fine, insieme alla pagina trasformata.
    res.flushHeaders = function () {
      if (!decide()) flushHeaders.call(res);
    };

    res.write = function (chunk: unknown, enc?: unknown, cb?: unknown) {
      if (!decide()) return (write as (...a: unknown[]) => boolean).call(res, chunk, enc, cb);
      push(chunk, enc);
      const done = (typeof enc === 'function' ? enc : cb) as Callback | undefined;
      if (done) process.nextTick(done);
      return true;
    } as typeof res.write;

    res.end = function (chunk?: unknown, enc?: unknown, cb?: unknown) {
      if (!decide()) return (end as (...a: unknown[]) => ServerResponse).call(res, chunk, enc, cb);
      const done = (typeof chunk === 'function' ? chunk : typeof enc === 'function' ? enc : cb) as Callback | undefined;
      if (typeof chunk !== 'function') push(chunk, enc);
      restore();
      for (const h of STALE_HEADERS) res.removeHeader(h);
      const link = engine.link(res.getHeader('link'));
      if (link) res.setHeader('link', link);
      else res.removeHeader('link');
      if (req.method === 'HEAD') return (end as (...a: unknown[]) => ServerResponse).call(res, done);
      const cs = charsetOf(String(res.getHeader('content-type')))!;
      const body = Buffer.from(engine.transform(Buffer.concat(chunks).toString(cs), req, url), cs);
      // Se compression() è attivo toglie da sé Content-Length.
      res.setHeader('content-length', body.length);
      return (end as (...a: unknown[]) => ServerResponse).call(res, body, done);
    } as typeof res.end;

    next();
  };
}

export default sitoanorma;
