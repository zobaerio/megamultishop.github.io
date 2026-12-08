import { supabase } from "@/integrations/supabase/client";
import { ORDER_STATUSES, TERMINAL_BAD_STATUSES } from "@/lib/orderStatus";
import {
  resolveRange,
  toLocalDateInput,
  type DateRangeSelection,
  type ResolvedRange,
} from "@/lib/resellerDateRange";
import { categories } from "@/data/categories";

/**
 * Roadmap step 8 — admin analytics & reports.
 *
 * Every number here comes from live rows in orders / order_items /
 * products, aggregated in the client (the shop's order volume is in
 * the thousands, so paginated fetches + in-memory aggregation are
 * fine; if orders ever reach the hundreds of thousands this should
 * move into SQL/RPC aggregates).
 *
 * Definitions (also printed as a footnote in the UI):
 *  - "Revenue" orders = every order in the range EXCEPT the terminal
 *    bad statuses (cancelled / returned / refunded). Revenue, AOV,
 *    the trend chart, top products/categories, coupon performance and
 *    the margin estimate all use this same eligible set, so the
 *    numbers reconcile with each other. The status breakdown and the
 *    total-order count cover ALL orders in the range.
 *  - Revenue per order = orders.total (what the customer paid,
 *    delivery charge included, coupon discount already deducted).
 *  - order_items.price is the LINE TOTAL (unit price × quantity) —
 *    that is the write convention in Checkout (and P6 reseller
 *    orders matched it), so item revenue = price, never price × qty.
 *  - Margin estimate = Σ (item price − products.base_price × qty)
 *    over items whose product still exists AND has a base_price.
 *    The coverage % (share of item revenue with a known base_price)
 *    is reported alongside; the estimate is labelled আনুমানিক.
 */

const PAGE = 1000;
const ID_CHUNK = 200;

export interface AnalyticsOrder {
  id: string;
  created_at: string;
  total: number;
  discount: number;
  order_status: string;
  payment_method: string;
  referral_code: string | null;
  reseller_id: string | null;
  coupon_code: string | null;
}

export interface ProductAgg {
  key: string;
  name: string;
  quantity: number;
  revenue: number;
}

export interface CategoryAgg {
  slug: string;
  label: string;
  revenue: number;
  quantity: number;
}

export interface CouponAgg {
  code: string;
  uses: number;
  discount: number;
}

export interface AnalyticsData {
  totalOrders: number;
  eligibleOrders: number;
  revenue: number;
  aov: number;
  codCount: number;
  codRevenue: number;
  prepaidCount: number;
  prepaidRevenue: number;
  statusCounts: { status: string; count: number }[];
  trend: { label: string; revenue: number; orders: number }[];
  trendMonthly: boolean;
  topByRevenue: ProductAgg[];
  topByQuantity: ProductAgg[];
  categories: CategoryAgg[];
  coupons: CouponAgg[];
  couponOrders: number;
  couponDiscount: number;
  resellerCount: number;
  resellerRevenue: number;
  resellerSharePct: number;
  /** null when no sold item has a known base_price */
  margin: number | null;
  marginCoveragePct: number;
}

export interface LowStockProduct {
  id: string;
  name: string;
  category: string;
  stock: number;
}

const BAD = new Set<string>(TERMINAL_BAD_STATUSES as unknown as string[]);
const isEligible = (o: AnalyticsOrder) => !BAD.has(o.order_status);

/* ── Category slug → Bengali label (from the static category tree) ── */
const CATEGORY_LABELS: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const group of categories) {
    map[group.slug] = group.name;
    for (const sub of group.subcategories || []) {
      map[sub.slug] = `${sub.name} (${group.name})`;
    }
  }
  return map;
})();

export function categoryLabel(slug: string): string {
  return CATEGORY_LABELS[slug] || slug;
}

/* ── Paginated fetches ───────────────────────────────────────────── */

async function fetchOrders(range: ResolvedRange): Promise<AnalyticsOrder[]> {
  const rows: AnalyticsOrder[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = (supabase as any)
      .from("orders")
      .select(
        "id, created_at, total, discount, order_status, payment_method, referral_code, reseller_id, coupon_code"
      )
      .order("created_at", { ascending: true })
      .range(from, from + PAGE - 1);
    if (range.from) q = q.gte("created_at", range.from.toISOString());
    if (range.to) q = q.lte("created_at", range.to.toISOString());
    const { data, error } = await q;
    if (error) throw error;
    const batch = (data || []) as AnalyticsOrder[];
    rows.push(...batch);
    if (batch.length < PAGE) break;
  }
  return rows.map((o) => ({
    ...o,
    total: Number(o.total) || 0,
    discount: Number(o.discount) || 0,
  }));
}

interface AnalyticsItem {
  order_id: string;
  product_id: string | null;
  product_name: string;
  price: number;
  quantity: number;
}

async function fetchItems(orderIds: string[]): Promise<AnalyticsItem[]> {
  const rows: AnalyticsItem[] = [];
  for (let i = 0; i < orderIds.length; i += ID_CHUNK) {
    const chunk = orderIds.slice(i, i + ID_CHUNK);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("order_items")
        .select("order_id, product_id, product_name, price, quantity")
        .in("order_id", chunk)
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      const batch = (data || []) as AnalyticsItem[];
      rows.push(...batch);
      if (batch.length < PAGE) break;
    }
  }
  return rows.map((it) => ({
    ...it,
    price: Number(it.price) || 0,
    quantity: Number(it.quantity) || 0,
  }));
}

interface ProductLite {
  id: string;
  name: string;
  category: string;
  base_price: number | null;
}

async function fetchProducts(ids: string[]): Promise<Map<string, ProductLite>> {
  const map = new Map<string, ProductLite>();
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const chunk = ids.slice(i, i + ID_CHUNK);
    const { data, error } = await supabase
      .from("products")
      .select("id, name, category, base_price")
      .in("id", chunk);
    if (error) throw error;
    (data || []).forEach((p: any) =>
      map.set(p.id, {
        id: p.id,
        name: p.name,
        category: p.category,
        base_price: p.base_price == null ? null : Number(p.base_price),
      })
    );
  }
  return map;
}

/** Current low-stock snapshot (not range-bound) — same threshold as the Inventory tab. */
export async function fetchLowStock(threshold = 10, limit = 50): Promise<LowStockProduct[]> {
  const { data, error } = await supabase
    .from("products")
    .select("id, name, category, stock")
    .lte("stock", threshold)
    .order("stock", { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data || []) as LowStockProduct[];
}

/* ── Trend bucketing ─────────────────────────────────────────────── */

function buildTrend(
  eligible: AnalyticsOrder[],
  range: ResolvedRange
): { trend: AnalyticsData["trend"]; monthly: boolean } {
  if (eligible.length === 0) return { trend: [], monthly: false };
  const times = eligible.map((o) => new Date(o.created_at).getTime());
  const from = range.from ? range.from.getTime() : Math.min(...times);
  const to = range.to ? range.to.getTime() : Math.max(...times);
  const monthly = (to - from) / 86400000 > 92;

  const buckets = new Map<string, { label: string; revenue: number; orders: number }>();
  const keyOf = (d: Date) =>
    monthly ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : toLocalDateInput(d);
  const labelOf = (d: Date) =>
    monthly
      ? d.toLocaleDateString("bn-BD", { month: "short", year: "numeric" })
      : d.toLocaleDateString("bn-BD", { day: "numeric", month: "short" });

  const cursor = new Date(from);
  if (monthly) cursor.setDate(1);
  const end = new Date(to);
  while (cursor <= end) {
    const key = keyOf(cursor);
    if (!buckets.has(key)) buckets.set(key, { label: labelOf(cursor), revenue: 0, orders: 0 });
    if (monthly) cursor.setMonth(cursor.getMonth() + 1);
    else cursor.setDate(cursor.getDate() + 1);
  }
  for (const o of eligible) {
    const b = buckets.get(keyOf(new Date(o.created_at)));
    if (b) {
      b.revenue += o.total;
      b.orders += 1;
    }
  }
  return { trend: Array.from(buckets.values()), monthly };
}

/* ── Main aggregation ────────────────────────────────────────────── */

export async function computeAnalytics(sel: DateRangeSelection): Promise<AnalyticsData> {
  const range = resolveRange(sel);
  const orders = await fetchOrders(range);
  const eligible = orders.filter(isEligible);

  const revenue = eligible.reduce((s, o) => s + o.total, 0);
  const aov = eligible.length > 0 ? revenue / eligible.length : 0;

  let codCount = 0,
    codRevenue = 0,
    prepaidCount = 0,
    prepaidRevenue = 0;
  for (const o of eligible) {
    if (String(o.payment_method || "").toLowerCase() === "cod") {
      codCount += 1;
      codRevenue += o.total;
    } else {
      prepaidCount += 1;
      prepaidRevenue += o.total;
    }
  }

  const statusMap = new Map<string, number>();
  for (const o of orders) statusMap.set(o.order_status, (statusMap.get(o.order_status) || 0) + 1);
  const statusCounts = ORDER_STATUSES.map((s) => ({ status: s as string, count: statusMap.get(s) || 0 }));

  const { trend, monthly } = buildTrend(eligible, range);

  // Coupons (eligible orders only — a cancelled order's coupon did nothing)
  const couponMap = new Map<string, CouponAgg>();
  let couponOrders = 0,
    couponDiscount = 0;
  for (const o of eligible) {
    const code = (o.coupon_code || "").trim().toUpperCase();
    if (!code) continue;
    couponOrders += 1;
    couponDiscount += o.discount;
    const cur = couponMap.get(code) || { code, uses: 0, discount: 0 };
    cur.uses += 1;
    cur.discount += o.discount;
    couponMap.set(code, cur);
  }
  const coupons = Array.from(couponMap.values()).sort((a, b) => b.discount - a.discount);

  // Reseller-attributed share (placed by a reseller OR carrying a referral code)
  let resellerCount = 0,
    resellerRevenue = 0;
  for (const o of eligible) {
    if (o.reseller_id || (o.referral_code && o.referral_code.trim() !== "")) {
      resellerCount += 1;
      resellerRevenue += o.total;
    }
  }
  const resellerSharePct = revenue > 0 ? (resellerRevenue / revenue) * 100 : 0;

  // Items → top products, categories, margin
  const items = eligible.length > 0 ? await fetchItems(eligible.map((o) => o.id)) : [];
  const productIds = Array.from(
    new Set(items.map((it) => it.product_id).filter((x): x is string => !!x))
  );
  const products = productIds.length > 0 ? await fetchProducts(productIds) : new Map<string, ProductLite>();

  const prodMap = new Map<string, ProductAgg>();
  const catMap = new Map<string, CategoryAgg>();
  let marginSum = 0,
    coveredRevenue = 0,
    itemsRevenue = 0,
    coveredItems = 0;
  for (const it of items) {
    itemsRevenue += it.price;
    const product = it.product_id ? products.get(it.product_id) : undefined;
    const key = it.product_id || `name:${it.product_name}`;
    const cur = prodMap.get(key) || {
      key,
      name: product?.name || it.product_name,
      quantity: 0,
      revenue: 0,
    };
    cur.quantity += it.quantity;
    cur.revenue += it.price;
    prodMap.set(key, cur);

    if (product) {
      const c = catMap.get(product.category) || {
        slug: product.category,
        label: categoryLabel(product.category),
        revenue: 0,
        quantity: 0,
      };
      c.revenue += it.price;
      c.quantity += it.quantity;
      catMap.set(product.category, c);

      if (product.base_price != null) {
        marginSum += it.price - product.base_price * it.quantity;
        coveredRevenue += it.price;
        coveredItems += 1;
      }
    }
  }
  const allProducts = Array.from(prodMap.values());
  const topByRevenue = allProducts.slice().sort((a, b) => b.revenue - a.revenue).slice(0, 10);
  const topByQuantity = allProducts.slice().sort((a, b) => b.quantity - a.quantity).slice(0, 10);
  const categoriesAgg = Array.from(catMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 10);

  return {
    totalOrders: orders.length,
    eligibleOrders: eligible.length,
    revenue,
    aov,
    codCount,
    codRevenue,
    prepaidCount,
    prepaidRevenue,
    statusCounts,
    trend,
    trendMonthly: monthly,
    topByRevenue,
    topByQuantity,
    categories: categoriesAgg,
    coupons,
    couponOrders,
    couponDiscount,
    resellerCount,
    resellerRevenue,
    resellerSharePct,
    margin: coveredItems > 0 ? marginSum : null,
    marginCoveragePct: itemsRevenue > 0 ? (coveredRevenue / itemsRevenue) * 100 : 0,
  };
}

/* ── CSV export ──────────────────────────────────────────────────── */

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

function csvEscape(v: unknown) {
  const s = String(v ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Filtered summary as CSV lines (downloadCSV from resellerStatement adds the BOM). */
export function analyticsToCSV(data: AnalyticsData, periodLabel: string): string[] {
  const lines: string[] = [];
  lines.push("Mega Multi Shop - Sales Analytics Report");
  lines.push(`Period,${csvEscape(periodLabel)}`);
  lines.push(`Generated,${new Date().toLocaleString()}`);
  lines.push("Note,Cancelled/returned/refunded orders are excluded from revenue figures");
  lines.push("");
  lines.push("Summary");
  lines.push(`Total Orders (all statuses),${data.totalOrders}`);
  lines.push(`Revenue Orders (excl. cancelled/returned/refunded),${data.eligibleOrders}`);
  lines.push(`Revenue (BDT),${Math.round(data.revenue)}`);
  lines.push(`Average Order Value (BDT),${Math.round(data.aov)}`);
  lines.push(`COD Orders,${data.codCount}`);
  lines.push(`COD Revenue (BDT),${Math.round(data.codRevenue)}`);
  lines.push(`Prepaid Orders,${data.prepaidCount}`);
  lines.push(`Prepaid Revenue (BDT),${Math.round(data.prepaidRevenue)}`);
  lines.push(
    `Estimated Margin (BDT),${data.margin == null ? "N/A" : Math.round(data.margin)}`
  );
  lines.push(`Margin Coverage (% of item revenue with known buy price),${data.marginCoveragePct.toFixed(1)}`);
  lines.push(`Reseller-attributed Orders,${data.resellerCount}`);
  lines.push(`Reseller-attributed Revenue (BDT),${Math.round(data.resellerRevenue)}`);
  lines.push(`Reseller Share (%),${data.resellerSharePct.toFixed(1)}`);
  lines.push("");
  lines.push(data.trendMonthly ? "Monthly Trend" : "Daily Trend");
  lines.push("Period,Revenue (BDT),Orders");
  data.trend.forEach((t) => lines.push([csvEscape(t.label), Math.round(t.revenue), t.orders].join(",")));
  lines.push("");
  lines.push("Orders by Status");
  lines.push("Status,Orders");
  data.statusCounts.forEach((s) => lines.push([csvEscape(s.status), s.count].join(",")));
  lines.push("");
  lines.push("Top Products by Revenue");
  lines.push("Product,Quantity,Revenue (BDT)");
  data.topByRevenue.forEach((p) =>
    lines.push([csvEscape(p.name), p.quantity, Math.round(p.revenue)].join(","))
  );
  lines.push("");
  lines.push("Top Categories by Revenue");
  lines.push("Category,Quantity,Revenue (BDT)");
  data.categories.forEach((c) =>
    lines.push([csvEscape(c.label), c.quantity, Math.round(c.revenue)].join(","))
  );
  lines.push("");
  lines.push("Coupon Performance");
  lines.push("Coupon Code,Uses,Total Discount (BDT)");
  data.coupons.forEach((c) => lines.push([csvEscape(c.code), c.uses, Math.round(c.discount)].join(",")));
  lines.push(`Total Coupon Orders,${data.couponOrders}`);
  lines.push(`Total Coupon Discount (BDT),${Math.round(data.couponDiscount)}`);
  return lines;
}

/* ── Printable report (print-window pattern, Bengali-safe) ──────── */

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const fmtTk = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

export function printAnalyticsReport(data: AnalyticsData, periodLabel: string) {
  const statusRows = data.statusCounts
    .map((s) => `<tr><td>${esc(s.status)}</td><td style="text-align:right">${s.count}</td></tr>`)
    .join("");
  const productRows = data.topByRevenue
    .map(
      (p, i) =>
        `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td style="text-align:right">${p.quantity}</td><td style="text-align:right">${fmtTk(p.revenue)}</td></tr>`
    )
    .join("");
  const categoryRows = data.categories
    .map(
      (c, i) =>
        `<tr><td>${i + 1}</td><td>${esc(c.label)}</td><td style="text-align:right">${c.quantity}</td><td style="text-align:right">${fmtTk(c.revenue)}</td></tr>`
    )
    .join("");
  const couponRows = data.coupons
    .map(
      (c) =>
        `<tr><td>${esc(c.code)}</td><td style="text-align:right">${c.uses}</td><td style="text-align:right">${fmtTk(c.discount)}</td></tr>`
    )
    .join("");
  const trendRows = data.trend
    .map(
      (t) =>
        `<tr><td>${esc(t.label)}</td><td style="text-align:right">${t.orders}</td><td style="text-align:right">${fmtTk(t.revenue)}</td></tr>`
    )
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Sales Report - ${esc(periodLabel)}</title>
<style>
  * { box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; }
  body { margin: 0; padding: 32px; color: #1a1a1a; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #ff5722; padding-bottom: 16px; }
  .brand { font-size: 26px; font-weight: 800; color: #ff5722; }
  .brand small { display: block; font-size: 12px; color: #666; font-weight: 400; margin-top: 2px; }
  .inv { text-align: right; font-size: 13px; color: #444; }
  .inv b { font-size: 18px; color: #1a1a1a; letter-spacing: 2px; }
  .cards { display: flex; gap: 12px; flex-wrap: wrap; margin: 20px 0; }
  .card { flex: 1 1 140px; background: #faf7f5; border: 1px solid #eee; border-radius: 8px; padding: 12px; }
  .card h4 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #ff5722; }
  .card p { margin: 0; font-size: 18px; font-weight: 700; }
  .card small { color: #666; font-size: 11px; }
  h3 { margin: 24px 0 8px; font-size: 15px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { background: #ff5722; color: #fff; text-align: left; padding: 8px; }
  td { padding: 8px; border-bottom: 1px solid #eee; }
  .cols { display: flex; gap: 24px; }
  .cols > div { flex: 1; }
  .foot { margin-top: 28px; font-size: 12px; color: #777; text-align: center; border-top: 1px dashed #ddd; padding-top: 12px; }
  @media print { body { padding: 12px; } }
</style></head><body>
  <div class="head">
    <div class="brand">Mega Multi Shop<small>megamultishop.vercel.app</small></div>
    <div class="inv"><b>SALES REPORT</b><br>Period: ${esc(periodLabel)}<br>Generated: ${esc(new Date().toLocaleString("en-GB"))}</div>
  </div>
  <div class="cards">
    <div class="card"><h4>মোট আয়</h4><p>${fmtTk(data.revenue)}</p><small>${data.eligibleOrders}টি অর্ডার থেকে</small></div>
    <div class="card"><h4>মোট অর্ডার</h4><p>${data.totalOrders}</p><small>সব স্ট্যাটাস মিলিয়ে</small></div>
    <div class="card"><h4>গড় অর্ডার মূল্য</h4><p>${fmtTk(data.aov)}</p></div>
    <div class="card"><h4>আনুমানিক মার্জিন</h4><p>${data.margin == null ? "—" : fmtTk(data.margin)}</p><small>ক্রয়মূল্য জানা আছে ${data.marginCoveragePct.toFixed(0)}% পণ্য-আয়ের</small></div>
    <div class="card"><h4>COD</h4><p>${fmtTk(data.codRevenue)}</p><small>${data.codCount}টি অর্ডার</small></div>
    <div class="card"><h4>প্রিপেইড</h4><p>${fmtTk(data.prepaidRevenue)}</p><small>${data.prepaidCount}টি অর্ডার</small></div>
    <div class="card"><h4>রিসেলার বিক্রি</h4><p>${fmtTk(data.resellerRevenue)}</p><small>${data.resellerCount}টি অর্ডার · মোট আয়ের ${data.resellerSharePct.toFixed(1)}%</small></div>
    <div class="card"><h4>কুপন ছাড়</h4><p>${fmtTk(data.couponDiscount)}</p><small>${data.couponOrders}টি অর্ডারে</small></div>
  </div>
  <h3>${data.trendMonthly ? "মাসিক" : "দৈনিক"} বিক্রির ধারা</h3>
  <table><thead><tr><th>সময়</th><th style="text-align:right">অর্ডার</th><th style="text-align:right">আয়</th></tr></thead>
  <tbody>${trendRows || `<tr><td colspan="3" style="text-align:center;color:#777">এই সময়ে কোনো বিক্রি হয়নি</td></tr>`}</tbody></table>
  <div class="cols">
    <div>
      <h3>স্ট্যাটাস অনুযায়ী অর্ডার</h3>
      <table><thead><tr><th>স্ট্যাটাস</th><th style="text-align:right">অর্ডার</th></tr></thead><tbody>${statusRows}</tbody></table>
    </div>
    <div>
      <h3>কুপন পারফরম্যান্স</h3>
      <table><thead><tr><th>কোড</th><th style="text-align:right">ব্যবহার</th><th style="text-align:right">মোট ছাড়</th></tr></thead>
      <tbody>${couponRows || `<tr><td colspan="3" style="text-align:center;color:#777">এই সময়ে কোনো কুপন ব্যবহৃত হয়নি</td></tr>`}</tbody></table>
    </div>
  </div>
  <h3>শীর্ষ পণ্য (আয় অনুযায়ী)</h3>
  <table><thead><tr><th style="width:36px">#</th><th>পণ্য</th><th style="text-align:right">পরিমাণ</th><th style="text-align:right">আয়</th></tr></thead>
  <tbody>${productRows || `<tr><td colspan="4" style="text-align:center;color:#777">এই সময়ে কোনো পণ্য বিক্রি হয়নি</td></tr>`}</tbody></table>
  <h3>শীর্ষ ক্যাটাগরি (আয় অনুযায়ী)</h3>
  <table><thead><tr><th style="width:36px">#</th><th>ক্যাটাগরি</th><th style="text-align:right">পরিমাণ</th><th style="text-align:right">আয়</th></tr></thead>
  <tbody>${categoryRows || `<tr><td colspan="4" style="text-align:center;color:#777">এই সময়ে কোনো বিক্রি হয়নি</td></tr>`}</tbody></table>
  <div class="foot">বাতিল, ফেরত ও রিফান্ড করা অর্ডার আয়, পণ্য, ক্যাটাগরি, কুপন ও মার্জিন হিসাবে ধরা হয়নি। মার্জিন আনুমানিক — শুধু যেসব পণ্যের ক্রয়মূল্য (base price) জানা আছে সেগুলোর উপর ভিত্তি করে। Mega Multi Shop</div>
  <script>window.onload = () => setTimeout(() => window.print(), 250);</script>
</body></html>`;

  const w = window.open("", "_blank", "width=820,height=900");
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
}
