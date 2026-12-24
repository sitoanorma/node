# Changelog

## [0.1.0] - 2026-12-24

Prima versione. Middleware per Express, Fastify e Hono e funzione `transformHtml()`.
Preload, prefetch, preconnect, dns-prefetch e modulepreload verso i servizi bloccati vengono tolti dai tag `<link>` delle pagine
e dall'header di risposta `Link`.
Riconosce i tag con `>` dentro un attributo e blocca anche iframe e pixel dentro `<noscript>`.
Le risposte con `Content-Disposition: attachment` restano com'erano.
