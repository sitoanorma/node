import { randomBytes } from 'node:crypto';
import express from 'express';
import { sitoanorma } from '@sitoanorma/node/express';
import { altra, home, options } from './pagine.mjs';

const app = express();
// Con una Content Security Policy a nonce: gli script della pagina e del banner portano lo stesso nonce.
app.use((req, res, next) => {
  req.nonce = randomBytes(16).toString('base64');
  res.setHeader('Content-Security-Policy', `script-src 'nonce-${req.nonce}' 'strict-dynamic'; style-src 'nonce-${req.nonce}'; object-src 'none'; base-uri 'none'`);
  next();
});
app.use(sitoanorma({ ...options, nonce: (req) => req.nonce }));
const withNonce = (html, req) => html.replaceAll('<script', `<script nonce="${req.nonce}"`);
app.get('/', (req, res) => res.send(withNonce(home, req)));
app.get('/altra', (req, res) => res.send(withNonce(altra, req)));
app.listen(process.env.PORT ?? 3000);
