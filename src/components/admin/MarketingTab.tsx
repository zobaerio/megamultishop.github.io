import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Bell, Package, Plus, Save, ShoppingCart, Trash2, X } from "lucide-react";
import {
  LOYALTY_DEFAULTS,
  LOYALTY_SETTING_KEYS,
  fetchAllBundles,
  type Bundle,
} from "@/lib/marketing";

/**
 * Step 11 admin: bundle offers, loyalty settings, abandoned carts.
 * Every value edited here is configuration the admin controls —
 * nothing is hardcoded or promised to customers anywhere else.
 * All reads fail soft: before migration 20261208320000 lands, the
 * sections show honest empty states instead of breaking the panel.
 */

const db = supabase as any;
const input =
  "px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm w-full";

type ProductLite = { id: string; name: string; price: number; discountPrice: number | null };

export default function MarketingTab() {
  return (
    <div className="space-y-8">
      <BundlesAdmin />
      <LoyaltySettings />
      <AbandonedCarts />
    </div>
  );
}

/* ── Bundles ─────────────────────────────────────────────────────── */

function BundlesAdmin() {
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [products, setProducts] = useState<ProductLite[]>([]);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [bundlePrice, setBundlePrice] = useState("");
  const [picked, setPicked] = useState<{ productId: string; quantity: number }[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setBundles(await fetchAllBundles());
  }, []);

  useEffect(() => {
    load();
    (async () => {
      const { data } = await db
        .from("products")
        .select("id, name, price, discount_price")
        .order("created_at", { ascending: false })
        .limit(500);
      setProducts(
        (data || []).map((p: any) => ({
          id: p.id,
          name: p.name,
          price: Number(p.price) || 0,
          discountPrice: p.discount_price != null ? Number(p.discount_price) : null,
        }))
      );
    })();
  }, [load]);

  const pickedTotal = picked.reduce((sum, p) => {
    const prod = products.find((x) => x.id === p.productId);
    return sum + (prod ? (prod.discountPrice ?? prod.price) * p.quantity : 0);
  }, 0);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(bundlePrice);
    if (!name.trim()) return toast.error("বান্ডলের নাম দিন");
    if (!(price >= 0)) return toast.error("সঠিক বান্ডল মূল্য দিন");
    if (picked.length === 0) return toast.error("অন্তত একটি প্রোডাক্ট যোগ করুন");
    setSaving(true);
    const { data, error } = await db
      .from("bundles")
      .insert({ name: name.trim().slice(0, 120), description: description.trim().slice(0, 500) || null, bundle_price: price })
      .select("id")
      .single();
    if (error) {
      setSaving(false);
      return toast.error(`বান্ডল তৈরি হয়নি: ${error.message}`);
    }
    const { error: itemError } = await db.from("bundle_items").insert(
      picked.map((p) => ({ bundle_id: data.id, product_id: p.productId, quantity: p.quantity }))
    );
    setSaving(false);
    if (itemError) return toast.error(`আইটেম যোগ হয়নি: ${itemError.message}`);
    toast.success("বান্ডল তৈরি হয়েছে");
    setName(""); setDescription(""); setBundlePrice(""); setPicked([]);
    load();
  };

  const toggle = async (b: Bundle) => {
    await db.from("bundles").update({ is_active: !b.isActive }).eq("id", b.id);
    load();
  };
  const remove = async (b: Bundle) => {
    if (!confirm(`"${b.name}" বান্ডল মুছে ফেলবেন?`)) return;
    await db.from("bundles").delete().eq("id", b.id);
    load();
  };

  const results = search.trim()
    ? products.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 8)
    : [];

  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
        <Package className="h-5 w-5 text-primary" /> বান্ডল অফার
      </h2>

      <form onSubmit={create} className="grid gap-3 rounded-xl border border-border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <input className={input} placeholder="বান্ডলের নাম (যেমন: ঈদ কম্বো)" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          <input className={input} type="number" min="0" placeholder="বান্ডল মূল্য ৳" value={bundlePrice} onChange={(e) => setBundlePrice(e.target.value)} />
        </div>
        <input className={input} placeholder="বর্ণনা (ঐচ্ছিক)" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />

        <div>
          <input className={input} placeholder="প্রোডাক্ট খুঁজে যোগ করুন…" value={search} onChange={(e) => setSearch(e.target.value)} />
          {results.length > 0 && (
            <div className="mt-1 overflow-hidden rounded-lg border border-border">
              {results.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    setPicked((prev) =>
                      prev.some((x) => x.productId === p.id) ? prev : [...prev, { productId: p.id, quantity: 1 }]
                    );
                    setSearch("");
                  }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50"
                >
                  <span className="min-w-0 truncate">{p.name}</span>
                  <span className="shrink-0 font-medium">৳{(p.discountPrice ?? p.price).toLocaleString()}</span>
                </button>
              ))}
            </div>
          )}
          {picked.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {picked.map((p) => {
                const prod = products.find((x) => x.id === p.productId);
                return (
                  <div key={p.productId} className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-1.5 text-sm">
                    <span className="min-w-0 flex-1 truncate">{prod?.name || p.productId}</span>
                    <input
                      type="number"
                      min="1"
                      value={p.quantity}
                      onChange={(e) =>
                        setPicked((prev) =>
                          prev.map((x) => (x.productId === p.productId ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x))
                        )
                      }
                      className="w-16 rounded border border-input bg-background px-2 py-1 text-sm"
                    />
                    <button type="button" onClick={() => setPicked((prev) => prev.filter((x) => x.productId !== p.productId))} className="text-destructive">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
              <p className="text-xs text-muted-foreground">
                আলাদা কিনলে মোট: ৳{pickedTotal.toLocaleString()}
                {Number(bundlePrice) > 0 && pickedTotal > 0 && (
                  <> · বান্ডলে সাশ্রয়: ৳{Math.max(0, pickedTotal - Number(bundlePrice)).toLocaleString()}</>
                )}
              </p>
            </div>
          )}
        </div>

        <button disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-primary py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">
          <Plus className="h-4 w-4" /> {saving ? "তৈরি হচ্ছে…" : "বান্ডল তৈরি করুন"}
        </button>
      </form>

      <div className="space-y-2">
        {bundles.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">এখনো কোনো বান্ডল নেই — উপরে তৈরি করুন</p>
        )}
        {bundles.map((b) => (
          <div key={b.id} className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-foreground">{b.name}</p>
              <p className="text-xs text-muted-foreground">
                {b.items.map((i) => `${i.product?.name || "?"}${i.quantity > 1 ? ` ×${i.quantity}` : ""}`).join(" + ") || "—"}
                {" · "}বান্ডল ৳{b.bundlePrice.toLocaleString()}
                {b.regularTotal > b.bundlePrice && ` · সাশ্রয় ৳{(b.regularTotal - b.bundlePrice).toLocaleString()}`}
              </p>
            </div>
            <button onClick={() => toggle(b)} className={`rounded-full px-3 py-1 text-xs font-semibold ${b.isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
              {b.isActive ? "চালু" : "বন্ধ"}
            </button>
            <button onClick={() => remove(b)} className="p-2 text-destructive"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── Loyalty settings ────────────────────────────────────────────── */

function LoyaltySettings() {
  const [enabled, setEnabled] = useState(LOYALTY_DEFAULTS.enabled);
  const [takaPerPoint, setTakaPerPoint] = useState(String(LOYALTY_DEFAULTS.takaPerPoint));
  const [pointValue, setPointValue] = useState(String(LOYALTY_DEFAULTS.pointValueTaka));
  const [minRedeem, setMinRedeem] = useState(String(LOYALTY_DEFAULTS.minRedeemPoints));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("site_settings")
        .select("key, value")
        .in("key", LOYALTY_SETTING_KEYS as unknown as string[]);
      const map = new Map((data || []).map((r: any) => [r.key, r.value || ""]));
      if (map.has("loyalty_enabled")) setEnabled(String(map.get("loyalty_enabled")).toLowerCase() === "true");
      if (map.get("loyalty_taka_per_point")) setTakaPerPoint(String(map.get("loyalty_taka_per_point")));
      if (map.get("loyalty_point_value_taka")) setPointValue(String(map.get("loyalty_point_value_taka")));
      if (map.get("loyalty_min_redeem_points")) setMinRedeem(String(map.get("loyalty_min_redeem_points")));
    })();
  }, []);

  const save = async () => {
    const rows = [
      { key: "loyalty_enabled", value: enabled ? "true" : "false" },
      { key: "loyalty_taka_per_point", value: String(Math.max(1, Number(takaPerPoint) || LOYALTY_DEFAULTS.takaPerPoint)) },
      { key: "loyalty_point_value_taka", value: String(Math.max(0, Number(pointValue) || 0)) },
      { key: "loyalty_min_redeem_points", value: String(Math.max(0, Number(minRedeem) || 0)) },
    ];
    setSaving(true);
    const { error } = await db.from("site_settings").upsert(rows, { onConflict: "key" });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("লয়্যালটি সেটিংস সেভ হয়েছে");
  };

  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
        <Save className="h-5 w-5 text-primary" /> লয়্যালটি পয়েন্ট সেটিংস
      </h2>
      <div className="grid gap-3 rounded-xl border border-border bg-card p-4">
        <label className="flex items-center gap-2 text-sm font-medium text-foreground">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 accent-primary" />
          লয়্যালটি পয়েন্ট চালু আছে
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">কত টাকায় ১ পয়েন্ট (ডেলিভার্ড অর্ডারে)</label>
            <input className={input} type="number" min="1" value={takaPerPoint} onChange={(e) => setTakaPerPoint(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">১ পয়েন্টের মূল্য (৳, ছাড় হিসেবে)</label>
            <input className={input} type="number" min="0" step="0.1" value={pointValue} onChange={(e) => setPointValue(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">সর্বনিম্ন কত পয়েন্ট থেকে ব্যবহার করা যাবে</label>
            <input className={input} type="number" min="0" value={minRedeem} onChange={(e) => setMinRedeem(e.target.value)} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          এই সংখ্যাগুলো ডিফল্ট মান — আপনি যেকোনো সময় বদলাতে পারবেন। পয়েন্ট শুধু ডেলিভারি সম্পন্ন অর্ডারেই জমে,
          আর অর্ডার বাতিল/রিটার্ন হলে জমা পয়েন্ট স্বয়ংক্রিয়ভাবে কেটে নেওয়া হয়। সব হিসাব সার্ভারেই হয় —
          গ্রাহকের ব্রাউজার থেকে পয়েন্টের পরিমাণ বদলানো যায় না।
        </p>
        <button onClick={save} disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-primary py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">
          <Save className="h-4 w-4" /> {saving ? "সেভ হচ্ছে…" : "সেটিংস সেভ করুন"}
        </button>
      </div>
    </section>
  );
}

/* ── Abandoned carts ─────────────────────────────────────────────── */

type AbandonedCart = {
  userId: string;
  items: any[];
  subtotal: number;
  itemCount: number;
  updatedAt: string;
  nudgeSentAt: string | null;
  name: string;
  phone: string;
  email: string;
};

function AbandonedCarts() {
  const [carts, setCarts] = useState<AbandonedCart[] | null>(null);
  const [nudging, setNudging] = useState<string | null>(null);

  const load = useCallback(async () => {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await db
      .from("cart_snapshots")
      .select("*")
      .gt("item_count", 0)
      .lt("updated_at", cutoff)
      .order("updated_at", { ascending: true })
      .limit(100);
    if (error) {
      setCarts([]);
      return;
    }
    const rows = (data || []) as any[];
    const ids = rows.map((r) => r.user_id);
    const profileById = new Map<string, any>();
    if (ids.length > 0) {
      const { data: profs } = await db
        .from("profiles")
        .select("user_id, full_name, phone")
        .in("user_id", ids);
      (profs || []).forEach((p: any) => profileById.set(p.user_id, p));
    }
    setCarts(
      rows.map((r) => ({
        userId: r.user_id,
        items: Array.isArray(r.items) ? r.items : [],
        subtotal: Number(r.subtotal) || 0,
        itemCount: Number(r.item_count) || 0,
        updatedAt: r.updated_at,
        nudgeSentAt: r.nudge_sent_at,
        name: profileById.get(r.user_id)?.full_name || "নাম নেই",
        phone: profileById.get(r.user_id)?.phone || "",
        email: "",
      }))
    );
  }, []);

  useEffect(() => { load(); }, [load]);

  const nudge = async (cart: AbandonedCart) => {
    setNudging(cart.userId);
    const { error } = await db.from("notifications").insert({
      user_id: cart.userId,
      title: "🛒 আপনার কার্ট অপেক্ষা করছে!",
      message: `আপনার কার্টে ${cart.itemCount}টি পণ্য (৳${cart.subtotal.toLocaleString()}) রয়ে গেছে। স্টক শেষ হওয়ার আগেই অর্ডার সম্পন্ন করুন।`,
      type: "cart",
      link: "/cart",
    });
    if (error) {
      setNudging(null);
      return toast.error(`নোটিফিকেশন পাঠানো যায়নি: ${error.message}`);
    }
    await db.from("cart_snapshots").update({ nudge_sent_at: new Date().toISOString() }).eq("user_id", cart.userId);
    setNudging(null);
    toast.success("নোটিফিকেশন পাঠানো হয়েছে");
    load();
  };

  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
        <ShoppingCart className="h-5 w-5 text-primary" /> পরিত্যক্ত কার্ট (২৪ ঘণ্টার বেশি)
      </h2>
      <p className="text-xs text-muted-foreground">
        লগইন করা গ্রাহকদের সার্ভারে সেভ করা কার্ট — ২৪ ঘণ্টা ধরে অপরিবর্তিত থাকলেই এখানে দেখায়।
        "নোটিফিকেশন পাঠান" দিলে গ্রাহক তার অ্যাকাউন্টে একটি ইন-অ্যাপ নোটিফিকেশন পাবেন।
        (ইমেইল/SMS রিকভারি ধাপ ৭ — Resend চালু হলে যোগ হবে।)
      </p>
      {carts === null ? (
        <p className="py-4 text-center text-sm text-muted-foreground">লোড হচ্ছে…</p>
      ) : carts.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">এখন কোনো পরিত্যক্ত কার্ট নেই</p>
      ) : (
        <div className="space-y-2">
          {carts.map((cart) => (
            <div key={cart.userId} className="rounded-lg border border-border bg-card p-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-foreground">
                    {cart.name}
                    {cart.phone && <span className="ml-2 font-normal text-muted-foreground">{cart.phone}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {cart.itemCount}টি পণ্য · ৳{cart.subtotal.toLocaleString()} · শেষ আপডেট{" "}
                    {new Date(cart.updatedAt).toLocaleString("bn-BD")}
                    {cart.nudgeSentAt && ` · নোটিফিকেশন: ${new Date(cart.nudgeSentAt).toLocaleString("bn-BD")}`}
                  </p>
                </div>
                <button
                  onClick={() => nudge(cart)}
                  disabled={nudging === cart.userId}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                >
                  <Bell className="h-3.5 w-3.5" />
                  {nudging === cart.userId ? "পাঠানো হচ্ছে…" : "নোটিফিকেশন পাঠান"}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {cart.items.slice(0, 6).map((it: any, idx: number) => (
                  <span key={idx} className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    {it.name} ×{it.quantity}
                  </span>
                ))}
                {cart.items.length > 6 && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    +আরও {cart.items.length - 6}টি
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
