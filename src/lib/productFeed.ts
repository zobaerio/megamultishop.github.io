import { supabase } from "@/integrations/supabase/client";
import { SITE_URL } from "@/lib/seo";

/**
 * Step 14: Google Merchant Center product feed, generated in the
 * browser from LIVE product rows (Admin → Marketing → প্রোডাক্ট ফিড).
 * There is no server endpoint in this SPA, so the admin downloads the
 * XML and uploads it to Merchant Center / Meta Commerce Manager.
 * Every field comes from the product row itself — nothing is invented:
 * no brand is emitted when the product has none, and the description
 * falls back to the same name+category text the product page uses.
 */

interface FeedProduct {
  id: string;
  sku: string | null;
  name: string;
  slug: string;
  description: string | null;
  images: string[] | null;
  price: number;
  discount_price: number | null;
  stock: number;
  category: string;
  brand: string | null;
}

const PAGE_SIZE = 1000;
const FEED_COLUMNS =
  "id, sku, name, slug, description, images, price, discount_price, stock, category, brand";

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function money(n: number): string {
  return `${Number(n).toFixed(2)} BDT`;
}

async function fetchAllProducts(): Promise<FeedProduct[]> {
  const db = supabase as any;
  const all: FeedProduct[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await db
      .from("products")
      .select(FEED_COLUMNS)
      .order("slug", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data || []) as FeedProduct[];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

export interface FeedResult {
  xml: string;
  productCount: number;
  skippedNoImage: number;
}

/** Builds the Merchant RSS 2.0 XML from every product in the catalogue. */
export async function generateProductFeedXml(): Promise<FeedResult> {
  const products = await fetchAllProducts();
  const items: string[] = [];
  let skippedNoImage = 0;

  for (const p of products) {
    const images = (p.images || []).filter(Boolean);
    if (!images.length) {
      // Merchant Center rejects items without an image — leave them
      // out and report the count honestly instead of faking one.
      skippedNoImage++;
      continue;
    }
    const description =
      plainText(p.description || "") ||
      `${p.name} — ${p.category.replace(/-/g, " ")} at Mega Multi Shop. Fast delivery across Bangladesh with Cash on Delivery.`;
    const lines: string[] = [
      "    <item>",
      `      <g:id>${xmlEscape(p.sku || p.id)}</g:id>`,
      `      <g:title>${xmlEscape(p.name.slice(0, 150))}</g:title>`,
      `      <g:description>${xmlEscape(description.slice(0, 5000))}</g:description>`,
      `      <g:link>${SITE_URL}/product/${xmlEscape(p.slug)}</g:link>`,
      `      <g:image_link>${xmlEscape(images[0])}</g:image_link>`,
    ];
    for (const extra of images.slice(1, 11)) {
      lines.push(`      <g:additional_image_link>${xmlEscape(extra)}</g:additional_image_link>`);
    }
    lines.push(`      <g:availability>${p.stock > 0 ? "in_stock" : "out_of_stock"}</g:availability>`);
    lines.push(`      <g:price>${money(p.price)}</g:price>`);
    if (p.discount_price != null && p.discount_price > 0 && p.discount_price < p.price) {
      lines.push(`      <g:sale_price>${money(p.discount_price)}</g:sale_price>`);
    }
    lines.push("      <g:condition>new</g:condition>");
    if (p.brand?.trim()) {
      lines.push(`      <g:brand>${xmlEscape(p.brand.trim())}</g:brand>`);
    }
    lines.push("    </item>");
    items.push(lines.join("\n"));
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "  <channel>",
    "    <title>Mega Multi Shop — Product Feed</title>",
    `    <link>${SITE_URL}/</link>`,
    "    <description>All products from Mega Multi Shop, generated from live catalogue data.</description>",
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");

  return { xml, productCount: items.length, skippedNoImage };
}

/** Generates the feed and triggers a browser download of the XML file. */
export async function downloadProductFeed(): Promise<FeedResult> {
  const result = await generateProductFeedXml();
  const blob = new Blob([result.xml], { type: "application/xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "product-feed.xml";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return result;
}
