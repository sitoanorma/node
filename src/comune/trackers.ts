// Copia di comune/src/trackers.ts: si modifica là, poi node scripts/sync.mjs.
/** Tabella dei tracker noti: come riconoscerli nell'HTML e con quale categoria e servizio marcarli. */
import type { Category, Service } from '@sitoanorma/cookie-banner';

export interface Tracker {
  /** Id del servizio (data-legal-service), in minuscolo con trattini. */
  id: string;
  category: Category;
  /** Voce per la dichiarazione dei servizi del banner. */
  service: Omit<Service, 'id' | 'category'>;
  /** Script esterni: confronto sull'attributo src. */
  src?: RegExp[];
  /** Script inline: confronto sul contenuto. */
  inline?: RegExp[];
  /** Iframe: confronto sull'attributo src. */
  iframe?: RegExp[];
  /** Immagini pixel, di solito dentro <noscript>: confronto sull'attributo src. */
  pixel?: RegExp[];
}

const GOOGLE = { provider: 'Google Ireland Ltd', country: 'IE', transfer: 'US (Data Privacy Framework)', policy: 'https://policies.google.com/privacy' };
const META = { provider: 'Meta Platforms Ireland Ltd', country: 'IE', transfer: 'US (Data Privacy Framework)', policy: 'https://www.facebook.com/privacy/policy/' };

export const TRACKERS: Tracker[] = [
  {
    id: 'google-tag-manager',
    category: 'marketing',
    service: { name: 'Google Tag Manager', purpose: 'Caricamento dei tag di terze parti configurati nel contenitore.', ...GOOGLE },
    src: [/googletagmanager\.com\/gtm\.js/i],
    inline: [/googletagmanager\.com\/gtm\.js/i],
    iframe: [/googletagmanager\.com\/ns\.html/i],
  },
  {
    id: 'google-analytics',
    category: 'analytics',
    service: {
      name: 'Google Analytics 4',
      purpose: 'Statistiche di visita.',
      ...GOOGLE,
      cookies: [
        { name: '_ga', duration: '2 anni' },
        { name: '_ga_*', duration: '2 anni' },
      ],
    },
    src: [/googletagmanager\.com\/gtag\/js\?[^"']*id=GT?-/i, /google-analytics\.com\/(analytics|ga)\.js/i],
    inline: [/gtag\(\s*['"]config['"]\s*,\s*['"]GT?-/i, /gtag\(\s*['"]js['"]/i],
  },
  {
    id: 'google-ads',
    category: 'marketing',
    service: { name: 'Google Ads', purpose: 'Misura delle conversioni e pubblicità.', ...GOOGLE },
    src: [/googletagmanager\.com\/gtag\/js\?[^"']*id=(AW|DC)-/i, /googleadservices\.com/i, /googlesyndication\.com/i],
    inline: [/gtag\(\s*['"]config['"]\s*,\s*['"](AW|DC)-/i],
    pixel: [/googleadservices\.com\/pagead\/conversion\//i, /[./]doubleclick\.net\//i],
  },
  {
    id: 'meta-pixel',
    category: 'marketing',
    service: { name: 'Meta Pixel', purpose: 'Misura delle conversioni e pubblicità su Facebook e Instagram.', ...META, cookies: [{ name: '_fbp', duration: '3 mesi' }] },
    src: [/connect\.facebook\.net\/[^"']*\/fbevents\.js/i],
    inline: [/connect\.facebook\.net\/[^"']*\/fbevents\.js/i, /\bfbq\(\s*['"]init['"]/i],
    pixel: [/[./]facebook\.com\/tr(\/|\?|$)/i],
  },
  {
    id: 'hotjar',
    category: 'analytics',
    service: { name: 'Hotjar', purpose: 'Mappe di calore e registrazione delle sessioni.', provider: 'Hotjar Ltd', country: 'MT', policy: 'https://www.hotjar.com/legal/policies/privacy/' },
    src: [/static\.hotjar\.com/i],
    inline: [/static\.hotjar\.com/i],
  },
  {
    id: 'microsoft-clarity',
    category: 'analytics',
    service: { name: 'Microsoft Clarity', purpose: 'Mappe di calore e registrazione delle sessioni.', provider: 'Microsoft Ireland Operations Ltd', country: 'IE', transfer: 'US (Data Privacy Framework)', policy: 'https://privacy.microsoft.com/privacystatement' },
    src: [/clarity\.ms\/tag/i],
    inline: [/clarity\.ms\/tag/i],
  },
  {
    id: 'linkedin-insight',
    category: 'marketing',
    service: { name: 'LinkedIn Insight Tag', purpose: 'Misura delle conversioni e pubblicità su LinkedIn.', provider: 'LinkedIn Ireland Unlimited Company', country: 'IE', transfer: 'US (Data Privacy Framework)', policy: 'https://www.linkedin.com/legal/privacy-policy' },
    src: [/snap\.licdn\.com/i],
    inline: [/snap\.licdn\.com/i, /_linkedin_partner_id/i],
    pixel: [/px\.ads\.linkedin\.com\//i],
  },
  {
    id: 'tiktok-pixel',
    category: 'marketing',
    service: { name: 'TikTok Pixel', purpose: 'Misura delle conversioni e pubblicità su TikTok.', provider: 'TikTok Technology Ltd', country: 'IE', policy: 'https://www.tiktok.com/legal/privacy-policy-eea' },
    src: [/analytics\.tiktok\.com/i],
    inline: [/analytics\.tiktok\.com/i],
  },
  {
    id: 'plausible',
    category: 'analytics',
    service: { name: 'Plausible Analytics', purpose: 'Statistiche di visita.', provider: 'Plausible Insights OÜ', country: 'EE', policy: 'https://plausible.io/privacy' },
    src: [/plausible\.io\/js\//i],
  },
  {
    id: 'youtube',
    category: 'marketing',
    service: { name: 'YouTube', purpose: 'Video incorporati.', ...GOOGLE },
    iframe: [/(^|\/\/)(www\.|m\.)?youtube(-nocookie)?\.com\/embed\//i],
  },
  {
    id: 'vimeo',
    category: 'marketing',
    service: { name: 'Vimeo', purpose: 'Video incorporati.', provider: 'Vimeo.com Inc.', country: 'US', transfer: 'US (Data Privacy Framework)', policy: 'https://vimeo.com/privacy' },
    iframe: [/player\.vimeo\.com\/video\//i],
  },
  {
    id: 'google-maps',
    category: 'preferences',
    service: { name: 'Google Maps', purpose: 'Mappe incorporate.', ...GOOGLE },
    iframe: [/google\.[a-z.]+\/maps(\/embed|\/d\/|\?)/i, /maps\.google\.[a-z.]+\/maps/i],
  },
];

/** Voce della dichiarazione per un tracker. */
export function serviceOf(t: Tracker): Service {
  return { id: t.id, category: t.category, ...t.service };
}
