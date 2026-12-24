import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { sitoanorma } from '@sitoanorma/node/hono';
import { altra, home, options } from './pagine.mjs';

const app = new Hono();
app.use(sitoanorma(options));
app.get('/', (c) => c.html(home));
app.get('/altra', (c) => c.html(altra));
serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) });
