import { supabase } from "@/integrations/supabase/client";

/**
 * Step 16 (enterprise/P2) client helpers: gift cards, reminder
 * subscriptions, display-currency rates, POS orders.
 *
 * Everything fails SOFT (step 9/10/11 pattern): before migration
 * 20261208350000 is applied, queries error and the helpers return
 * empty/null, so the shop renders exactly as before.
 *
 * Money rules: the client NEVER decides a gift-card value. Purchase
 * goes through the purchase_gift_card RPC (amount validated against
 * admin config), redemption is only QUOTED here — the amount that
 * actually lands on an order is clamped server-side by the
 * trg_clamp_gift_card_redemption trigger and posted by DB triggers.
 */

const db = supabase as any;

/* ── Gift cards ──────────────────────────────────────────────────── */

export type GiftCardStatus = "pending_payment" | "active" | "deactivated";

export interface GiftCard {
  id: string;
  code: string;
  buyerUserId: string | null;
  recipientName: string | null;
  recipientPhone: string | null;
  message: string | null;
  initialValue: number;
  balance: number;
  status: GiftCardStatus;
  paymentMethod: string | null;
  paymentTxnId: string | null;
  paymentSenderNumber: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface GiftCardTransaction {
  id: string;
  giftCardId: string;
  type: "issue" | "redeem" | "refund";
  amount: number;
  balanceAfter: number;
  orderId: string | null;
  note: string | null;
  createdAt: string;
}

function mapGiftCard(r: any): GiftCard {
  return {
    id: r.id,
    code: r.code,
    buyerUserId: r.buyer_user_id ?? null,
    recipientName: r.recipient_name ?? null,
    recipientPhone: r.recipient_phone ?? null,
    message: r.message ?? null,
    initialValue: Number(r.initial_value) || 0,
    balance: Number(r.balance) || 0,
    status: r.status,
    paymentMethod: r.payment_method ?? null,
    paymentTxnId: r.payment_txn_id ?? null,
    paymentSenderNumber: r.payment_sender_number ?? null,
    expiresAt: r.expires_at ?? null,
    createdAt: r.created_at,
  };
}

/** Cards the signed-in user bought (RLS also enforces ownership). */
export async function fetchMyGiftCards(userId: string): Promise<GiftCard[]> {
  try {
    const { data, error } = await db
      .from("gift_cards")
      .select("*")
      .eq("buyer_user_id", userId)
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return data.map(mapGiftCard);
  } catch {
    return [];
  }
}

/** All cards (admin view). */
export async function fetchAllGiftCards(limit = 200): Promise<GiftCard[]> {
  try {
    const { data, error } = await db
      .from("gift_cards")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data.map(mapGiftCard);
  } catch {
    return [];
  }
}

export async function fetchGiftCardTransactions(cardId: string): Promise<GiftCardTransaction[]> {
  try {
    const { data, error } = await db
      .from("gift_card_transactions")
      .select("*")
      .eq("gift_card_id", cardId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error || !data) return [];
    return data.map((r: any) => ({
      id: r.id,
      giftCardId: r.gift_card_id,
      type: r.type,
      amount: Number(r.amount) || 0,
      balanceAfter: Number(r.balance_after) || 0,
      orderId: r.order_id ?? null,
      note: r.note ?? null,
      createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

export interface GiftCardPurchaseInput {
  amount: number;
  recipientName: string;
  recipientPhone: string;
  message: string;
  paymentMethod: "bkash" | "nagad" | "bank";
  txnId: string;
  senderNumber: string;
}

/**
 * Creates a PENDING card via RPC. The card holds no value until an
 * admin verifies the manual payment and activates it.
 * Returns the card code; throws an Error with a user-facing message.
 */
export async function purchaseGiftCard(input: GiftCardPurchaseInput): Promise<string> {
  const { data, error } = await db.rpc("purchase_gift_card", {
    p_amount: input.amount,
    p_recipient_name: input.recipientName,
    p_recipient_phone: input.recipientPhone,
    p_message: input.message,
    p_payment_method: input.paymentMethod,
    p_txn_id: input.txnId,
    p_sender_number: input.senderNumber,
  });
  if (error) {
    const msg = error.message || "";
    if (msg.includes("purchase_gift_card") || error.code === "PGRST202") {
      throw new Error("গিফট কার্ড সেবা এখনো চালু হয়নি");
    }
    const range = msg.match(/amount_out_of_range:(\d+):(\d+)/);
    if (range) throw new Error(`পরিমাণ ৳${range[1]} থেকে ৳${range[2]} এর মধ্যে হতে হবে`);
    if (msg.includes("login_required")) throw new Error("গিফট কার্ড কিনতে লগইন করুন");
    if (msg.includes("txn_required")) throw new Error("সঠিক Transaction ID দিন");
    if (msg.includes("sender_required")) throw new Error("যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি দিন");
    if (msg.includes("payment_method_required")) throw new Error("পেমেন্ট মাধ্যম বেছে নিন");
    throw new Error("গিফট কার্ড তৈরি করা যায়নি — আবার চেষ্টা করুন");
  }
  return String(data);
}

export type GiftCardQuote =
  | { status: "active"; balance: number; expiresAt: string | null }
  | { status: "pending" | "deactivated" | "expired" | "invalid"; balance: 0; expiresAt: null };

/** Bearer balance check by exact code (RPC). Null = service unavailable. */
export async function quoteGiftCard(code: string): Promise<GiftCardQuote | null> {
  try {
    const { data, error } = await db.rpc("gift_card_quote", { p_code: code.trim() });
    if (error || !data) return null;
    const status = String(data.status || "invalid");
    if (status === "active") {
      return { status, balance: Number(data.balance) || 0, expiresAt: data.expires_at ?? null };
    }
    return { status: status as GiftCardQuote["status"], balance: 0, expiresAt: null };
  } catch {
    return null;
  }
}

export async function adminActivateGiftCard(cardId: string): Promise<{ error: string | null }> {
  const { error } = await db.rpc("admin_activate_gift_card", { p_card_id: cardId });
  return { error: error ? error.message : null };
}

export async function adminIssueGiftCard(input: {
  amount: number;
  recipientName: string;
  recipientPhone: string;
  message: string;
}): Promise<{ code: string | null; error: string | null }> {
  const { data, error } = await db.rpc("admin_issue_gift_card", {
    p_amount: input.amount,
    p_recipient_name: input.recipientName,
    p_recipient_phone: input.recipientPhone,
    p_message: input.message,
  });
  if (error) {
    const range = (error.message || "").match(/amount_out_of_range:(\d+):(\d+)/);
    if (range) return { code: null, error: `পরিমাণ ৳${range[1]} থেকে ৳${range[2]} এর মধ্যে হতে হবে` };
    return { code: null, error: error.message };
  }
  return { code: String(data), error: null };
}

/** Admin status toggle (deactivate / reactivate) — plain row update under the admin RLS policy. */
export async function adminSetGiftCardStatus(
  cardId: string,
  status: "active" | "deactivated"
): Promise<{ error: string | null }> {
  const { error } = await db.from("gift_cards").update({ status }).eq("id", cardId);
  return { error: error ? error.message : null };
}

/* ── Reminder subscriptions ──────────────────────────────────────── */

export const SUBSCRIPTION_INTERVALS = [7, 15, 30, 60, 90] as const;

export interface ProductSubscription {
  id: string;
  userId: string;
  productId: string;
  quantity: number;
  selectedSize: string | null;
  intervalDays: number;
  status: "active" | "paused" | "cancelled";
  nextReminderDate: string;
  lastRemindedAt: string | null;
  createdAt: string;
  productName: string | null;
  productSlug: string | null;
  productImage: string | null;
  productPrice: number | null;
}

function mapSubscription(r: any): ProductSubscription {
  const p = r.products || null;
  return {
    id: r.id,
    userId: r.user_id,
    productId: r.product_id,
    quantity: Number(r.quantity) || 1,
    selectedSize: r.selected_size ?? null,
    intervalDays: Number(r.interval_days) || 30,
    status: r.status,
    nextReminderDate: r.next_reminder_date,
    lastRemindedAt: r.last_reminded_at ?? null,
    createdAt: r.created_at,
    productName: p?.name ?? null,
    productSlug: p?.slug ?? null,
    productImage: Array.isArray(p?.images) ? p.images[0] ?? null : null,
    productPrice: p ? Number(p.discount_price ?? p.price) || 0 : null,
  };
}

const SUBSCRIPTION_SELECT =
  "*, products(name, slug, images, price, discount_price)";

export async function fetchMySubscriptions(userId: string): Promise<ProductSubscription[]> {
  try {
    const { data, error } = await db
      .from("product_subscriptions")
      .select(SUBSCRIPTION_SELECT)
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return data.map(mapSubscription);
  } catch {
    return [];
  }
}

export async function fetchAllSubscriptions(limit = 100): Promise<ProductSubscription[]> {
  try {
    const { data, error } = await db
      .from("product_subscriptions")
      .select(SUBSCRIPTION_SELECT)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data.map(mapSubscription);
  } catch {
    return [];
  }
}

export async function createSubscription(input: {
  userId: string;
  productId: string;
  quantity: number;
  selectedSize?: string;
  intervalDays: number;
}): Promise<{ error: string | null }> {
  const next = new Date();
  next.setDate(next.getDate() + input.intervalDays);
  const { error } = await db.from("product_subscriptions").insert({
    user_id: input.userId,
    product_id: input.productId,
    quantity: Math.max(1, Math.floor(input.quantity) || 1),
    selected_size: input.selectedSize || null,
    interval_days: input.intervalDays,
    status: "active",
    next_reminder_date: next.toISOString().slice(0, 10),
  });
  return { error: error ? error.message : null };
}

export async function setSubscriptionStatus(
  id: string,
  status: "active" | "paused" | "cancelled",
  intervalDays?: number
): Promise<{ error: string | null }> {
  const patch: Record<string, unknown> = { status };
  if (status === "active" && intervalDays) {
    // Resuming restarts the clock from today — no surprise instant reminder.
    const next = new Date();
    next.setDate(next.getDate() + intervalDays);
    patch.next_reminder_date = next.toISOString().slice(0, 10);
  }
  const { error } = await db.from("product_subscriptions").update(patch).eq("id", id);
  return { error: error ? error.message : null };
}

/**
 * Fires due reminder notifications for the signed-in user (RPC).
 * Fire-and-forget: returns how many reminders were created, 0 on any
 * failure (including pre-migration).
 */
export async function processMySubscriptionReminders(): Promise<number> {
  try {
    const { data, error } = await db.rpc("process_my_subscription_reminders");
    if (error) return 0;
    return Number(data) || 0;
  } catch {
    return 0;
  }
}

/* ── Display currency (multi-currency, display-only) ─────────────── */

export type DisplayCurrency = "BDT" | "USD" | "EUR" | "INR";

export type FxRates = Partial<Record<Exclude<DisplayCurrency, "BDT">, number>>;

export const FX_SETTING_KEYS: Record<Exclude<DisplayCurrency, "BDT">, string> = {
  USD: "fx_usd_bdt",
  EUR: "fx_eur_bdt",
  INR: "fx_inr_bdt",
};

export const CURRENCY_SYMBOLS: Record<DisplayCurrency, string> = {
  BDT: "৳",
  USD: "$",
  EUR: "€",
  INR: "₹",
};

/**
 * Admin-entered BDT-per-unit rates from site_settings. A currency is
 * offered ONLY when the admin has entered a positive rate — rates are
 * never fetched or invented. Fails soft to {} (BDT only).
 */
export async function fetchFxRates(): Promise<FxRates> {
  try {
    const keys = Object.values(FX_SETTING_KEYS);
    const { data, error } = await db
      .from("site_settings")
      .select("key, value")
      .in("key", keys);
    if (error || !data) return {};
    const byKey = new Map((data as any[]).map((r) => [r.key, r.value]));
    const rates: FxRates = {};
    (Object.keys(FX_SETTING_KEYS) as Array<keyof typeof FX_SETTING_KEYS>).forEach((cur) => {
      const rate = Number(byKey.get(FX_SETTING_KEYS[cur]));
      if (Number.isFinite(rate) && rate > 0) rates[cur] = rate;
    });
    return rates;
  } catch {
    return {};
  }
}

/* ── POS (admin walk-in / counter orders) ────────────────────────── */

export interface PosLine {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  selectedSize?: string;
  selectedImage?: string;
}

/**
 * Creates a walk-in sale as an ordinary order (source='pos',
 * payment_status='paid', order_status='completed') so it flows
 * through the same stock deduction, invoice and reporting as every
 * other order. Payment methods stay inside the orders CHECK list
 * (cash is recorded as 'cod' + a POS payment_note; the paid status is
 * what distinguishes it from a delivery COD order).
 */
export async function createPosOrder(input: {
  customerName: string;
  phone: string;
  paymentMethod: "cod" | "bkash" | "nagad";
  txnId?: string;
  lines: PosLine[];
}): Promise<{ trackingId: string } | { error: string }> {
  const subtotal = input.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const orderId = crypto.randomUUID();
  const payload: Record<string, unknown> = {
    full_name: input.customerName.trim().slice(0, 100) || "দোকানের ক্রেতা",
    phone: input.phone.trim().slice(0, 11),
    address: "দোকানের কাউন্টার (POS)",
    city: "dhaka",
    payment_method: input.paymentMethod,
    payment_status: "paid",
    payment_amount: subtotal,
    payment_txn_id: input.txnId?.trim().slice(0, 60) || null,
    payment_note:
      input.paymentMethod === "cod"
        ? "POS walk-in cash sale"
        : "POS walk-in sale",
    order_status: "completed",
    subtotal,
    discount: 0,
    delivery_charge: 0,
    total: subtotal,
    user_id: null,
  };
  // source is a step-16 column; retry without it pre-migration (same
  // client id, so no duplicate order) — checkout's step-12 pattern.
  let { error } = await db
    .from("orders")
    .insert({ id: orderId, ...payload, source: "pos" });
  if (error) {
    ({ error } = await db.from("orders").insert({ id: orderId, ...payload }));
  }
  if (error) return { error: error.message };

  const { data: tid } = await db.rpc("order_tracking_id", { _id: orderId });

  const items = input.lines.map((l) => ({
    order_id: orderId,
    product_id: l.productId,
    product_name: l.productName + (l.selectedSize ? ` (${l.selectedSize})` : ""),
    quantity: l.quantity,
    price: l.unitPrice * l.quantity,
    selected_size: l.selectedSize || null,
    selected_image: l.selectedImage || null,
  }));
  const { error: itemsError } = await db.from("order_items").insert(items);
  if (itemsError) return { error: itemsError.message };
  return { trackingId: (tid as string) || "" };
}
