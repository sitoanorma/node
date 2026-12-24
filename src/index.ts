/**
 * @sitoanorma/node: inserisce il banner nelle pagine HTML e blocca script ed embed di terze parti.
 * I middleware sono in @sitoanorma/node/express, /fastify e /hono; qui la funzione che trasforma una stringa HTML.
 */
export { transformHtml, type HtmlOptions, type HtmlAssets, type HtmlResult } from './comune/html.ts';
export { autoMark, buildServices, markedServices, trackerTable, type AutoMarkOptions, type AutoMarkResult, type AutoMarkChange } from './comune/automark.ts';
export { TRACKERS, type Tracker } from './comune/trackers.ts';
export { companyInfoHtml, companyItems, type CompanyInfoData, type CompanyHtmlOptions, type CompanyLabels } from './comune/company-data.ts';
export { embedHtml, type EmbedOptions } from './comune/embed-html.ts';
export { headScript, safeJson } from './comune/head.ts';
export { loadAssets, type Asset, type Assets } from './assets.ts';
export type { SitoanormaNodeOptions } from './core.ts';
