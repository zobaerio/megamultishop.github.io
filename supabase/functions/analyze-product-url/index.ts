import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  assertSafeUrl,
  detectPlatform,
  looksLikeProductPage,
  normalizeUrl,
} from '../_shared/platforms.ts';

/**
 * Universal external product analyzer.
 * Only reads publicly available metadata (JSON-LD Product schema + OpenGraph).
 * No CAPTCHA / anti-bot / login bypass, no protected data access. If the page
 * does not expose public metadata, the response asks the admin to enter data manually.
 */

type Normalized = {
  name: string;
  description: string;
  images: string[];
  price: number | null;
  originalPrice: number | null;
  currency: string | null;
  brand: string | null;
  category: string | null;
  sku: string | null;
  stock: number | null;
  variations: Array<{ name: string; options: string[] }>;
  seller: string | null;
  rating: number | null;
  reviewCount: number | null;
  externalProductId: string | null;
};

const empty = (): Normalized => ({
  name: '',
  description: '',
  images: [],
  price: null,
  originalPrice: null,
  currency: null,
  brand: null,
  category: null,
  sku: null,
  stock: null,
  variations: [],
  seller: null,
  rating: null,
  reviewCount: null,
  externalProductId: null,
});

function num(v: unknown): number | null {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(/[^0-9.]/g, ''));
    if (isFinite(n)) return n;
  }
  return null;
}

function decode(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)));
}

function metaTags(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /<meta\b[^>]*>/gi;
  for (const tag of html.match(re) || []) {
    const key = /(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    const val = /content\s*=\s*["']([\s\S]*?)["']/i.exec(tag)?.[1];
    if (key && val) out[key.toLowerCase()] = decode(val.trim());
  }
  return out;
}

function jsonLdBlocks(html: string): any[] {
  const blocks: any[] = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      const parsed = JSON.parse(m[1].trim());
      blocks.push(...(Array.isArray(parsed) ? parsed : [parsed]));
    } catch {
      /* ignore malformed blocks */
    }
  }
  const flat: any[] = [];
  for (const b of blocks) {
    flat.push(b);
    if (Array.isArray(b?.['@graph'])) flat.push(...b['@graph']);
  }
  return flat;
}

function typeOf(node: any): string[] {
  const t = node?.['@type'];
  return (Array.isArray(t) ? t : [t]).filter(Boolean).map((x: any) => String(x).toLowerCase());
}

function absolutize(src: string, base: URL): string | null {
  try {
    const u = new URL(src, base);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function extract(html: string, base: URL): { data: Normalized; method: 'metadata' | 'none' } {
  const data = empty();
  const meta = metaTags(html);
  let found = false;

  // --- JSON-LD Product structured data (preferred) ---
  const product = jsonLdBlocks(html).find((n) => typeOf(n).includes('product'));
  if (product) {
    found = true;
    data.name = String(product.name || '').slice(0, 200);
    data.description = String(product.description || '').slice(0, 4000);
    data.brand =
      (typeof product.brand === 'string' ? product.brand : product.brand?.name) || null;
    data.sku = product.sku ? String(product.sku) : null;
    data.externalProductId = product.productID ? String(product.productID) : data.sku;
    data.category = typeof product.category === 'string' ? product.category : null;

    const imgs = Array.isArray(product.image) ? product.image : [product.image];
    data.images = imgs
      .map((i: any) => (typeof i === 'string' ? i : i?.url))
      .filter(Boolean)
      .map((i: string) => absolutize(i, base))
      .filter((i): i is string => !!i);

    const offersRaw = product.offers;
    const offers = Array.isArray(offersRaw) ? offersRaw : offersRaw ? [offersRaw] : [];
    const offer = offers.find((o: any) => o?.price ?? o?.lowPrice) || offers[0];
    if (offer) {
      data.price = num(offer.price ?? offer.lowPrice ?? offer.highPrice);
      data.currency = offer.priceCurrency ? String(offer.priceCurrency).toUpperCase() : null;
      data.seller =
        (typeof offer.seller === 'string' ? offer.seller : offer.seller?.name) || null;
      if (typeof offer.availability === 'string') {
        data.stock = /instock|limited|preorder/i.test(offer.availability) ? 10 : 0;
      }
    }
    const agg = product.aggregateRating;
    if (agg) {
      data.rating = num(agg.ratingValue);
      data.reviewCount = num(agg.reviewCount ?? agg.ratingCount);
    }
  }

  // --- OpenGraph / standard meta fallback & gap filling ---
  const ogName = meta['og:title'] || meta['twitter:title'] || '';
  const ogDesc = meta['og:description'] || meta['twitter:description'] || meta['description'] || '';
  const ogImage = meta['og:image'] || meta['og:image:secure_url'] || meta['twitter:image'] || '';
  const ogPrice =
    meta['product:price:amount'] || meta['og:price:amount'] || meta['twitter:data1'] || '';
  const ogCurrency = meta['product:price:currency'] || meta['og:price:currency'] || '';

  if (!data.name && ogName) {
    data.name = ogName.slice(0, 200);
    found = true;
  }
  if (!data.description && ogDesc) data.description = ogDesc.slice(0, 4000);
  if (data.images.length === 0 && ogImage) {
    const abs = absolutize(ogImage, base);
    if (abs) data.images = [abs];
  }
  if (data.price === null && ogPrice) data.price = num(ogPrice);
  if (!data.currency && ogCurrency) data.currency = ogCurrency.toUpperCase();
  if (!data.brand && meta['og:site_name']) data.brand = meta['og:site_name'];

  if (!data.name) {
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
    if (title) {
      data.name = decode(title.trim()).slice(0, 200);
      found = true;
    }
  }

  data.images = Array.from(new Set(data.images)).slice(0, 8);
  return { data, method: found && data.name ? 'metadata' : 'none' };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  try {
    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await authClient.auth.getUser();
    const user = userData?.user;
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { data: roles } = await authClient.from('user_roles').select('role').eq('user_id', user.id);
    const roleList = (roles || []).map((r: any) => r.role);
    if (!roleList.some((r: string) => ['admin', 'super_admin', 'reseller'].includes(r))) {
      return json({ error: 'Forbidden' }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!rawUrl) return json({ error: 'একটি প্রোডাক্ট লিংক দিন', code: 'INVALID_URL' }, 400);

    let safe: URL;
    try {
      safe = assertSafeUrl(rawUrl);
    } catch (e) {
      const code = e instanceof Error ? e.message : 'INVALID_URL';
      return json(
        {
          error:
            code === 'BLOCKED_URL'
              ? 'এই লিংকটি নিরাপদ নয় — শুধু পাবলিক https প্রোডাক্ট লিংক দিন'
              : 'লিংকটি সঠিক নয়। একটি সম্পূর্ণ https লিংক দিন',
          code,
        },
        400,
      );
    }

    const canonicalUrl = normalizeUrl(safe.toString());
    const platform = detectPlatform(safe.hostname);

    // Duplicate detection (canonical + raw source url)
    const { data: dupes } = await authClient
      .from('products')
      .select('id, name, slug, source_url')
      .or(`canonical_url.eq.${canonicalUrl},source_url.eq.${rawUrl}`)
      .limit(1);
    const duplicate = dupes?.[0] || null;

    // Platform config (metadata import can be disabled per platform)
    const { data: platformRow } = await authClient
      .from('marketplace_platforms')
      .select('*')
      .eq('domain', platform.domain)
      .maybeSingle();

    let method: 'metadata' | 'manual' = 'manual';
    let status: 'success' | 'partial' | 'manual_required' = 'manual_required';
    let data = empty();
    let notice: string | null = null;

    const metadataAllowed = platformRow ? platformRow.metadata_enabled !== false : true;

    if (metadataAllowed) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 12000);
        const res = await fetch(canonicalUrl, {
          redirect: 'follow',
          signal: ctrl.signal,
          headers: {
            'User-Agent': 'MegaMultiShopBot/1.0 (+product metadata reader)',
            Accept: 'text/html,application/xhtml+xml',
            'Accept-Language': 'en,bn;q=0.8',
          },
        });
        clearTimeout(timer);

        if (res.status === 401 || res.status === 403 || res.status === 429) {
          notice =
            res.status === 429
              ? 'সাইটটি এখন বেশি রিকোয়েস্ট নিচ্ছে না — কিছুক্ষণ পরে আবার চেষ্টা করুন বা ম্যানুয়ালি তথ্য দিন।'
              : 'এই সাইট পাবলিক প্রোডাক্ট তথ্য শেয়ার করে না — নিচে তথ্যগুলো ম্যানুয়ালি দিন।';
        } else if (res.ok) {
          const type = res.headers.get('content-type') || '';
          if (type.includes('html') || type.includes('xml')) {
            const html = (await res.text()).slice(0, 1_500_000);
            const out = extract(html, new URL(canonicalUrl));
            if (out.method === 'metadata') {
              data = out.data;
              method = 'metadata';
              const complete = !!data.name && data.price !== null && data.images.length > 0;
              status = complete ? 'success' : 'partial';
            }
          }
        }
      } catch (_e) {
        notice = 'অটোমেটিক তথ্য আনা যায়নি — নিচে ম্যানুয়ালি তথ্য দিন।';
      }
    } else {
      notice = 'এই প্ল্যাটফর্মে অটো ইমপোর্ট বন্ধ আছে — ম্যানুয়ালি তথ্য দিন।';
    }

    if (status === 'manual_required' && !notice) {
      notice =
        'আমরা এই প্রোডাক্টটি অটোমেটিক ইমপোর্ট করতে পারিনি। অনুগ্রহ করে তথ্যগুলো ম্যানুয়ালি দিন।';
    }

    return json({
      sourceUrl: rawUrl,
      canonicalUrl,
      platform: {
        name: platformRow?.name || platform.name,
        domain: platform.domain,
        known: platform.known || !!platformRow,
        buttonText: platformRow?.default_button_text || platform.buttonText,
        affiliateEnabled: platformRow ? platformRow.affiliate_enabled !== false : true,
      },
      looksLikeProduct: looksLikeProductPage(safe),
      importMethod: method,
      importStatus: status,
      notice,
      duplicate,
      product: data,
    });
  } catch (e) {
    console.error('analyze-product-url error:', e instanceof Error ? e.message : e);
    return json({ error: 'বিশ্লেষণ করা যায়নি। আবার চেষ্টা করুন।', code: 'ANALYZE_FAILED' }, 500);
  }
});
