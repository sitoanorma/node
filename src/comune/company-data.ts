// Copia di comune/src/company-data.ts: si modifica là, poi node scripts/sync.mjs.
/** Dati societari con gli attributi data-legal="company-info" e data-legal-field della SPEC. Funzioni pure. */

export interface CompanyInfoData {
  /** Ragione sociale. */
  name: string;
  /** Forma giuridica (es. "S.r.l."), se non è già nella ragione sociale. */
  legalForm?: string;
  /** Partita IVA. */
  vat?: string;
  /** Codice fiscale, se diverso dalla partita IVA. */
  taxCode?: string;
  /** Sede legale. */
  address?: string;
  /** Numero REA (es. "MI-1234567"). */
  rea?: string;
  /** Capitale sociale (es. "10.000 € i.v."). */
  capital?: string;
  pec?: string;
  email?: string;
  phone?: string;
}

export type CompanyField = 'name' | 'legal-form' | 'vat' | 'tax-code' | 'address' | 'rea' | 'capital' | 'pec' | 'email' | 'phone';

export type CompanyLabels = Partial<Record<CompanyField, string>>;

export const COMPANY_LABELS: Record<'it' | 'en', Record<CompanyField, string>> = {
  it: { name: '', 'legal-form': '', vat: 'P.IVA', 'tax-code': 'C.F.', address: 'Sede legale', rea: 'REA', capital: 'Capitale sociale', pec: 'PEC', email: 'Email', phone: 'Tel.' },
  en: { name: '', 'legal-form': '', vat: 'VAT no.', 'tax-code': 'Tax code', address: 'Registered office', rea: 'REA', capital: 'Share capital', pec: 'PEC', email: 'Email', phone: 'Phone' },
};

const KEYS: [keyof CompanyInfoData, CompanyField][] = [
  ['name', 'name'],
  ['legalForm', 'legal-form'],
  ['vat', 'vat'],
  ['taxCode', 'tax-code'],
  ['address', 'address'],
  ['rea', 'rea'],
  ['capital', 'capital'],
  ['pec', 'pec'],
  ['email', 'email'],
  ['phone', 'phone'],
];

export interface CompanyItem {
  field: CompanyField;
  label: string;
  value: string;
  /** mailto: o tel: per email, PEC e telefono. */
  href?: string;
}

/** Campi presenti, nell'ordine della SPEC, con etichetta e link. */
export function companyItems(data: CompanyInfoData, lang: 'it' | 'en' = 'it', labels: CompanyLabels = {}): CompanyItem[] {
  const base = COMPANY_LABELS[lang];
  const out: CompanyItem[] = [];
  for (const [key, field] of KEYS) {
    const value = data[key]?.trim();
    if (!value) continue;
    const item: CompanyItem = { field, label: labels[field] ?? base[field], value };
    if (field === 'email' || field === 'pec') item.href = `mailto:${value}`;
    if (field === 'phone') item.href = `tel:${value.replace(/[^\d+]/g, '')}`;
    out.push(item);
  }
  return out;
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export interface CompanyHtmlOptions {
  lang?: 'it' | 'en';
  labels?: CompanyLabels;
  /** Elemento contenitore (predefinito 'p'); 'address' è adatto al footer. */
  as?: 'p' | 'div' | 'address' | 'span';
  /** Separatore tra i campi (predefinito ' · '). */
  separator?: string;
  class?: string;
}

/** HTML del blocco: <p data-legal="company-info"> con uno <span data-legal-field> per campo. */
export function companyInfoHtml(data: CompanyInfoData, o: CompanyHtmlOptions = {}): string {
  const tag = o.as ?? 'p';
  const sep = escapeHtml(o.separator ?? ' · ');
  const parts: string[] = [];
  for (const it of companyItems(data, o.lang, o.labels)) {
    const inner = it.href ? `<a href="${escapeHtml(it.href)}">${escapeHtml(it.value)}</a>` : escapeHtml(it.value);
    const span = `<span data-legal-field="${it.field}">${inner}</span>`;
    const text = it.label ? `${escapeHtml(it.label)} ${span}` : span;
    // La forma giuridica segue la ragione sociale senza separatore.
    if (it.field === 'legal-form' && parts.length) parts[parts.length - 1] += ` ${text}`;
    else parts.push(text);
  }
  const cls = o.class ? ` class="${escapeHtml(o.class)}"` : '';
  return `<${tag} data-legal="company-info"${cls}>${parts.join(sep)}</${tag}>`;
}
