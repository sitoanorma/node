import Fastify from 'fastify';
import { sitoanorma } from '@sitoanorma/node/fastify';
import { altra, home, options } from './pagine.mjs';

const app = Fastify();
await app.register(sitoanorma, options);
app.get('/', (_, reply) => reply.type('text/html').send(home));
app.get('/altra', (_, reply) => reply.type('text/html').send(altra));
await app.listen({ port: Number(process.env.PORT ?? 3000) });
