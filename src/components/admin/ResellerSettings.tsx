import { useEffect, useState } from "react";
import { Settings2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Reseller programme phase 11: reseller configuration panel.
 *
 * Sits directly under the P8 WithdrawalSettings editor (same sub-tab,
 * same site_settings upsert pattern) and covers the remaining
 * reseller-wide knobs:
 *
 *   - reseller_coupon_max_percent — the cap create_reseller_coupon
 *     enforces (P9). Until now it could only be changed by SQL.
 *   - referral_commission_percent — the rate handle_reseller_commission
 *     reads live on every order (P11 migration; seeded 10, so saving
 *     the default changes nothing).
 *
 * Withdrawal min/fee/daily-limit/methods are NOT duplicated here —
 * they live in the WithdrawalSettings editor right above this panel.
 */
export default function ResellerSettings() {
  const [couponMax, setCouponMax] = useState("");
  const [commissionPct, setCommissionPct] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("site_settings")
        .select("key, value")
        .in("key", ["reseller_coupon_max_percent", "referral_commission_percent"]);
      const m = new Map((data || []).map((r: any) => [r.key, r.value || ""]));
      setCouponMax(m.get("reseller_coupon_max_percent") || "10");
      setCommissionPct(m.get("referral_commission_percent") || "10");
      setLoaded(true);
    })();
  }, []);

  const handleSave = async () => {
    const cap = Number(couponMax);
    const rate = Number(commissionPct);
    if (!Number.isFinite(cap) || cap <= 0 || cap > 100) return toast.error("কুপন ছাড়ের সীমা ১–১০০% এর মধ্যে হতে হবে");
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return toast.error("কমিশন হার ০–১০০% এর মধ্যে হতে হবে");
    setSaving(true);
    const rows = [
      { key: "reseller_coupon_max_percent", value: String(cap) },
      { key: "referral_commission_percent", value: String(rate) },
    ];
    const { error } = await supabase.from("site_settings").upsert(rows, { onConflict: "key" });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("রিসেলার সেটিংস সংরক্ষিত হয়েছে");
  };

  const input = "mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3">
      <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
        <Settings2 className="w-4 h-4 text-primary" /> রিসেলার সেটিংস (Reseller Settings)
      </h3>
      {!loaded ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
          <Loader2 className="w-4 h-4 animate-spin" /> লোড হচ্ছে…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-muted-foreground">রিসেলার কুপনে সর্বোচ্চ ছাড় (%)</span>
              <input type="number" min="1" max="100" step="0.5" value={couponMax} onChange={(e) => setCouponMax(e.target.value)} className={input} />
              <span className="text-[11px] text-muted-foreground">রিসেলার নিজের কুপনে এর বেশি ছাড় দিতে পারবে না (P9)</span>
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">রেফারেল কমিশন হার (%)</span>
              <input type="number" min="0" max="100" step="0.5" value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} className={input} />
              <span className="text-[11px] text-muted-foreground">নতুন অর্ডার থেকেই কার্যকর — আগের কমিশন বদলাবে না</span>
            </label>
          </div>
          <button onClick={handleSave} disabled={saving}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 flex items-center gap-2">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} সংরক্ষণ করুন
          </button>
          <p className="text-[11px] text-muted-foreground">উত্তোলনের সর্বনিম্ন/ফি/দৈনিক সীমা/মাধ্যম — উপরের "উত্তোলন সেটিংস" প্যানেলে।</p>
        </>
      )}
    </div>
  );
}
