/** Plugin per Fastify 5. Va registrato prima di @fastify/compress, che deve comprimere la pagina già trasformata. */
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import { ASSET_HEADERS, STALE_HEADERS, charsetOf, createEngine, isAttachment, isHtml, type SitoanormaNodeOptions } from './core.ts';

export type { SitoanormaNodeOptions } from './core.ts';

async function toBuffer(payload: unknown): Promise<Buffer | null> {
  if (typeof payload === 'string') return Buffer.from(payload);
  if (Buffer.isBuffer(payload)) return payload;
  if (payload instanceof Uint8Array) return Buffer.from(payload);
  if (payload && typeof (payload as AsyncIterable<unknown>)[Symbol.asyncIterator] === 'function') {
    const chunks: Buffer[] = [];
    for await (const c of payload as AsyncIterable<string | Uint8Array>) chunks.push(typeof c === 'string' ? Buffer.from(c) : Buffer.from(c));
    return Buffer.concat(chunks);
  }
  return null;
}

const plugin: FastifyPluginCallback<SitoanormaNodeOptions<FastifyRequest>> = (app, options, done) => {
  const engine = createEngine<FastifyRequest>(options);

  app.addHook('onRequest', async (req, reply) => {
    const asset = req.method === 'GET' || req.method === 'HEAD' ? engine.asset(req.url.split('?', 1)[0]!) : undefined;
    if (asset) return reply.headers(ASSET_HEADERS).send(asset.body);
    // La copia nella cache del browser può essere di prima del banner: per le pagine niente risposte 304 né parziali.
    if (/text\/html/i.test(req.headers.accept ?? '') && !engine.skip(req)) {
      delete req.headers['if-none-match'];
      delete req.headers['if-modified-since'];
      delete req.headers.range;
    }
  });

  app.addHook('onSend', async (req, reply, payload) => {
    const type = reply.getHeader('content-type');
    if (!isHtml(type) || isAttachment(reply.getHeader('content-disposition')) || payload === null || payload === undefined || reply.statusCode === 206 || engine.skip(req)) return payload;
    const encoding = reply.getHeader('content-encoding');
    if (encoding && encoding !== 'identity') {
      engine.warn(`HTML già compresso (${String(encoding)}), pagina lasciata com'è: registra @sitoanorma/node prima del plugin che comprime. Primo caso: ${req.url}`);
      return payload;
    }
    const cs = charsetOf(String(type));
    if (!cs) {
      engine.warn(`codifica non gestita in "${String(type)}", pagina lasciata com'è. Primo caso: ${req.url}`);
      return payload;
    }
    const raw = await toBuffer(payload);
    if (!raw) return payload;
    for (const h of STALE_HEADERS) reply.removeHeader(h);
    const link = engine.link(reply.getHeader('link'));
    reply.removeHeader('link');
    if (link) reply.header('link', link);
    return Buffer.from(engine.transform(raw.toString(cs), req, req.url), cs);
  });

  done();
};

// Come fa fastify-plugin: gli hook valgono per tutta l'applicazione, non solo per il contesto del plugin.
export const sitoanorma = Object.assign(plugin, {
  [Symbol.for('skip-override')]: true,
  [Symbol.for('fastify.display-name')]: '@sitoanorma/node',
  [Symbol.for('plugin-meta')]: { name: '@sitoanorma/node', fastify: '5.x' },
});

export default sitoanorma;
