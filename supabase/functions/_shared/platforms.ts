// Shared platform detection + URL normalization for the universal import engine.

export interface PlatformInfo {
  name: string;
  domain: string;
  buttonText: string;
  known: boolean;
}

const KNOWN: Array<{ match: RegExp; name: string }> = [
  { match: /(^|\.)daraz\./i, name: 'Daraz' },
  { match: /(^|\.)amazon\./i, name: 'Amazon' },
  { match: /(^|\.)aliexpress\./i, name: 'AliExpress' },
  { match: /(^|\.)ebay\./i, name: 'eBay' },
  { match: /(^|\.)etsy\./i, name: 'Etsy' },
  { match: /(^|\.)walmart\./i, name: 'Walmart' },
  { match: /(^|\.)alibaba\./i, name: 'Alibaba' },
  { match: /(^|\.)flipkart\./i, name: 'Flipkart' },
  { match: /(^|\.)shopee\./i, name: 'Shopee' },
  { match: /(^|\.)temu\./i, name: 'Temu' },
  { match: /(^|\.)noon\./i, name: 'Noon' },
  { match: /(^|\.)myshopify\.com$/i, name: 'Shopify Store' },
  { match: /(^|\.)bikroy\./i, name: 'Bikroy' },
  { match: /(^|\.)rokomari\./i, name: 'Rokomari' },
  { match: /(^|\.)pickaboo\./i, name: 'Pickaboo' },
];

export function detectPlatform(hostname: string): PlatformInfo {
  const domain = hostname.replace(/^www\.|^m\.|^mobile\./i, '').toLowerCase();
  for (const k of KNOWN) {
    if (k.match.test(domain)) {
      return { name: k.name, domain, buttonText: `Buy on ${k.name}`, known: true };
    }
  }
  return { name: 'Unknown', domain, buttonText: 'View Product', known: false };
}

const TRACKING_PARAMS = [
  /^utm_/i, /^gclid$/i, /^fbclid$/i, /^ref$/i, /^ref_$/i, /^spm$/i, /^scm$/i,
  /^aff_/i, /^_t$/i, /^srsltid$/i, /^psc$/i, /^th$/i, /^mc[a-z]*id$/i, /^from$/i,
  /^algo_/i, /^pdp_/i, /^sk$/i, /^cur_/i, /^tracelog$/i, /^gatewayAdapt$/i,
];

/** Canonical (dedupe) form: https, lowercase host, tracking params removed, no fragment. */
export function normalizeUrl(raw: string): string {
  const u = new URL(raw);
  u.protocol = 'https:';
  u.hostname = u.hostname.replace(/^m\.|^mobile\./i, '').toLowerCase();
  u.hash = '';
  const keep = new URLSearchParams();
  for (const [k, v] of u.searchParams.entries()) {
    if (!TRACKING_PARAMS.some((p) => p.test(k))) keep.append(k, v);
  }
  u.search = keep.toString();
  let out = u.toString();
  if (out.endsWith('/') && u.pathname !== '/') out = out.slice(0, -1);
  return out;
}

const BLOCKED_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[?::1\]?|172\.(1[6-9]|2\d|3[01])\.)/i;

/** Rejects non-https, private/internal targets, and dangerous schemes (SSRF guard). */
export function assertSafeUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new Error('INVALID_URL');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('INVALID_URL');
  if (BLOCKED_HOST.test(u.hostname)) throw new Error('BLOCKED_URL');
  if (!u.hostname.includes('.')) throw new Error('BLOCKED_URL');
  u.protocol = 'https:';
  return u;
}

export function looksLikeProductPage(u: URL): boolean {
  const p = u.pathname.toLowerCase();
  return /(\/dp\/|\/gp\/product|\/itm\/|\/item\/|\/product|\/products\/|\/listing\/|\/ip\/|-i\d|\.html$)/.test(p);
}
