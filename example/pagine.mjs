/** Pagine con script e iframe scritti come li danno i fornitori: il middleware li blocca. Il server di prova fa da terzo. */
const page = (title, body) => `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<link rel="icon" href="data:,">
<title>${title}</title>
<script async src="http://127.0.0.1:4599/analytics.js"></script>
</head>
<body>
<nav><a id="home" href="/">Home</a> <a id="altra" href="/altra">Altra pagina</a></nav>
<main><h1>${title}</h1>
<p id="stato">Statistiche non attive</p>
${body}</main>
<script type="text/plain" data-legal-category="analytics" data-legal-service="statistiche">window.__inline = 1; document.getElementById('stato').textContent = 'Statistiche attive';</script>
<footer><button type="button" data-legal-action="reopen">Preferenze cookie</button></footer>
</body>
</html>`;

export const home = page('Pagina di prova', '<iframe src="http://127.0.0.1:4599/embed.html" title="Contenuto di terzi" width="480" height="270"></iframe>');
export const altra = page('Altra pagina', '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Video di prova" width="480" height="270"></iframe>');

export const options = {
  consentMode: true,
  config: { policyVersion: '2026-12-01', cookiePolicyUrl: '/cookie-policy' },
  autoMark: {
    trackers: [
      { id: 'statistiche', category: 'analytics', service: { name: 'Statistiche di prova', provider: 'Esempio S.r.l.' }, src: [/127\.0\.0\.1:4599\/analytics\.js/] },
      { id: 'contenuti', category: 'marketing', service: { name: 'Contenuti di prova' }, iframe: [/127\.0\.0\.1:4599\/embed/] },
    ],
  },
};
