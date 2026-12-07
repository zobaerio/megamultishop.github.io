import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/apify';

type Normalized = {
  name: string;
  price: number;
  description: string;
  images: string[];
  category: string;
  source: 'amazon' | 'aliexpress';
};

function num(v: unknown): number {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(/[^0-9.]/g, ''));
    if (isFinite(n)) return n;
  }
  return 0;
}

function pickImages(item: any): string[] {
  const raw = [
    ...(Array.isArray(item?.images) ? item.images : []),
    ...(Array.isArray(item?.imageUrls) ? item.imageUrls : []),
    ...(Array.isArray(item?.galleryImages) ? item.galleryImages : []),
    item?.thumbnailImage,
    item?.image,
    item?.mainImage,
  ];
  const urls = raw
    .map((i: any) => (typeof i === 'string' ? i : i?.url || i?.src || i?.image))
    .filter((u: any) => typeof u === 'string' && u.startsWith('http'));
  return Array.from(new Set(urls)).slice(0, 6);
}

function normalize(item: any, source: 'amazon' | 'aliexpress'): Normalized {
  const price = num(
    item?.price?.value ?? item?.price ?? item?.salePrice ?? item?.currentPrice ?? item?.priceValue,
  );
  return {
    name: String(item?.title || item?.name || item?.productTitle || 'Imported product').slice(0, 200),
    price,
    description: String(
      item?.description ||
        (Array.isArray(item?.features) ? item.features.join('\n') : '') ||
        item?.productDescription ||
        '',
    ).slice(0, 4000),
    images: pickImages(item),
    category: 'fashion',
    source,
  };
}

async function runActor(actorId: string, input: Record<string, unknown>) {
  const lovableKey = Deno.env.get('LOVABLE_API_KEY');
  const apifyKey = Deno.env.get('APIFY_API_KEY');
  if (!lovableKey) throw new Error('LOVABLE_API_KEY is not configured');
  if (!apifyKey) throw new Error('APIFY_API_KEY is not configured');

  const res = await fetch(
    `${GATEWAY_URL}/acts/${actorId}/run-sync-get-dataset-items?timeout=120&memory=1024`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        'X-Connection-Api-Key': apifyKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    },
  );

  if (!res.ok) {
    const body = await res.text();
    console.error(`Apify request failed [${res.status}]: ${body}`);
    throw new Error(`[${res.status}]: ${body}`);
  }
  const items = await res.json();
  return Array.isArray(items) ? items : [];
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

    const { data: userData, error: userErr } = await authClient.auth.getUser();
    const user = userData?.user;
    if (userErr || !user) return json({ error: 'Unauthorized' }, 401);

    const { data: roles } = await authClient
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id);
    const roleList = (roles || []).map((r: any) => r.role);
    const isAdmin = roleList.includes('admin');
    const isReseller = roleList.includes('reseller');
    if (!isAdmin && !isReseller) return json({ error: 'Forbidden' }, 403);

    const body = await req.json().catch(() => ({}));
    const url = typeof body?.url === 'string' ? body.url.trim() : '';
    const category = typeof body?.category === 'string' && body.category ? body.category : 'fashion';
    const markup = Math.max(0, Math.min(500, Number(body?.markupPercent) || 0));
    const bdtRate = Math.max(1, Number(body?.bdtRate) || 120);
    const save = body?.save !== false;

    if (!/^https?:\/\//i.test(url)) return json({ error: 'একটি সঠিক প্রোডাক্ট লিংক দিন' }, 400);

    const isAmazon = /amazon\./i.test(url);
    const isAli = /aliexpress\./i.test(url);
    if (!isAmazon && !isAli)
      return json({ error: 'শুধু Amazon বা AliExpress প্রোডাক্ট লিংক সাপোর্ট করে' }, 400);

    let items: any[] = [];
    if (isAmazon) {
      items = await runActor('junglee~amazon-crawler', {
        categoryOrProductUrls: [{ url }],
        maxItemsPerStartUrl: 1,
        maxItems: 1,
        scrapeProductDetails: true,
      });
    } else {
      items = await runActor('epctex~aliexpress-scraper', {
        startUrls: [{ url }],
        maxItems: 1,
        includeDescription: true,
      });
    }

    if (items.length === 0)
      return json({ error: 'এই লিংক থেকে কোনো প্রোডাক্ট ডেটা পাওয়া যায়নি' }, 422);

    const product = normalize(items[0], isAmazon ? 'amazon' : 'aliexpress');
    const bdtPrice = Math.max(1, Math.round(product.price * bdtRate * (1 + markup / 100)));
    const preview = { ...product, category, priceBdt: bdtPrice, sourceUrl: url };

    if (!save) return json({ product: preview, saved: false });

    const slugBase = product.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 60) || 'imported-product';

    const service = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: inserted, error: insertErr } = await service
      .from('products')
      .insert({
        name: product.name,
        slug: `${slugBase}-${Date.now().toString(36)}`,
        price: bdtPrice,
        base_price: bdtPrice,
        stock: 10,
        category,
        description: `${product.description}\n\nSource: ${url}`.trim(),
        images: product.images,
        reseller_id: isAdmin ? null : user.id,
      })
      .select('id, slug')
      .single();

    if (insertErr) {
      console.error('Insert failed:', insertErr.message);
      return json({ error: insertErr.message }, 500);
    }

    return json({ product: preview, saved: true, id: inserted.id, slug: inserted.slug });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('import-product error:', message);
    return json({ error: message }, 500);
  }
});
