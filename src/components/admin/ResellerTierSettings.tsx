import { useEffect, useState } from "react";
import { Award, Loader2, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Reseller programme phase 12: tier editor (spec §16).
 *
 * Tiers live in the reseller_tiers table (migration 20261208280000) —
 * pure CONFIG: name, lifetime-sales threshold, display order, active
 * flag, admin-written perks text, and a commission bonus percent.
 *
 * ⚠️ The bonus percent is NOT applied to commissions anywhere yet —
 * it is config/display only until the owner confirms the bonus policy
 * (see the migration header). This panel says so in plain language so
 * no admin mistakes a saved number for live money.
 */

type Tier = {
  id: string;
  name: string;
  name_bn: string | null;
  min_total_sales: number | string;
  commission_bonus_percent: number | string;
  perks: string | null;
  sort_order: number | string;
  is_active: boolean;
};

const db = supabase as any;
const input =
  "w-full px-2.5 py-1.5 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring";

export default function ResellerTierSettings() {
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = async () => {
    const { data, error } = await db
      .from("reseller_tiers")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("min_total_sales", { ascending: true });
    if (error) {
      setMissing(true); // P12 migration not applied yet
    } else {
      setTiers((data as Tier[]) || []);
    }
    setLoaded(true);
  };

  useEffect(() => {
    load();
  }, []);

  const patch = (id: string, p: Partial<Tier>) =>
    setTiers((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t)));

  const save = async (t: Tier) => {
    const min = Number(t.min_total_sales);
    const bonus = Number(t.commission_bonus_percent);
    const order = Number(t.sort_order);
    if (!t.name.trim()) return toast.error("টিয়ারের নাম (English) আবশ্যক");
    if (!Number.isFinite(min) || min < 0) return toast.error("সর্বনিম্ন বিক্রি ০ বা তার বেশি হতে হবে");
    if (!Number.isFinite(bonus) || bonus < 0 || bonus > 100) return toast.error("বোনাস হার ০–১০০% এর মধ্যে হতে হবে");
    setBusyId(t.id);
    const { error } = await db
      .from("reseller_tiers")
      .update({
        name: t.name.trim(),
        name_bn: t.name_bn?.trim() || null,
        min_total_sales: min,
        commission_bonus_percent: bonus,
        perks: t.perks?.trim() || null,
        sort_order: Number.isFinite(order) ? order : 0,
        is_active: t.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", t.id);
    setBusyId(null);
    if (error) return toast.error(error.message);
    toast.success(`"${t.name}" টিয়ার সংরক্ষিত হয়েছে`);
    load();
  };

  const add = async () => {
    setAdding(true);
    const nextOrder = tiers.reduce((m, t) => Math.max(m, Number(t.sort_order) || 0), 0) + 1;
    const { error } = await db.from("reseller_tiers").insert({
      name: `Tier ${nextOrder}`,
      name_bn: "",
      min_total_sales: 0,
      commission_bonus_percent: 0,
      perks: null,
      sort_order: nextOrder,
      is_active: true,
    });
    setAdding(false);
    if (error) return toast.error(error.message);
    toast.success("নতুন টিয়ার যোগ হয়েছে — নাম ও শর্ত বসিয়ে সংরক্ষণ করুন");
    load();
  };

  const remove = async (t: Tier) => {
    if (!confirm(`"${t.name}" টিয়ার মুছে ফেলবেন?`)) return;
    setBusyId(t.id);
    const { error } = await db.from("reseller_tiers").delete().eq("id", t.id);
    setBusyId(null);
    if (error) return toast.error(error.message);
    toast.success("টিয়ার মোছা হয়েছে");
    load();
  };

  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3">
      <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
        <Award className="w-4 h-4 text-primary" /> রিসেলার টিয়ার সেটিংস (Tiers — Phase 12)
      </h3>
      <p className="text-[11px] text-muted-foreground">
        টিয়ার নির্ধারিত হয় রিসেলারের সর্বমোট সম্পন্ন বিক্রি দিয়ে (বাতিল/রিটার্ন/রিফান্ড বাদে)।
        সুবিধার লেখা (perks) যেমন লিখবেন, রিসেলার ঠিক তেমনই দেখবেন — কনফিগ ছাড়া কোনো সুবিধা প্রতিশ্রুত নয়।
        <b className="text-foreground"> বোনাস % এখন শুধু কনফিগ — কমিশনে স্বয়ংক্রিয়ভাবে যোগ হয় না;</b> মালিকের নিশ্চিতকরণের পর আলাদা করে চালু হবে।
      </p>

      {!loaded ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
          <Loader2 className="w-4 h-4 animate-spin" /> লোড হচ্ছে…
        </div>
      ) : missing ? (
        <p className="text-sm text-warning">
          reseller_tiers টেবিল এখনো তৈরি হয়নি — P12 মাইগ্রেশন (20261208280000) প্রয়োগ বাকি।
        </p>
      ) : (
        <>
          <div className="space-y-3">
            {tiers.map((t) => (
              <div key={t.id} className="rounded-lg border border-border p-3 space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="block">
                    <span className="text-[11px] text-muted-foreground">নাম (English)</span>
                    <input value={t.name} onChange={(e) => patch(t.id, { name: e.target.value })} className={input} />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-muted-foreground">নাম (বাংলা)</span>
                    <input value={t.name_bn || ""} onChange={(e) => patch(t.id, { name_bn: e.target.value })} className={input} />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-muted-foreground">সর্বনিম্ন মোট বিক্রি (৳)</span>
                    <input
                      type="number"
                      min="0"
                      value={t.min_total_sales}
                      onChange={(e) => patch(t.id, { min_total_sales: e.target.value })}
                      className={input}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-muted-foreground">বোনাস % (শুধু কনফিগ)</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={t.commission_bonus_percent}
                      onChange={(e) => patch(t.id, { commission_bonus_percent: e.target.value })}
                      className={input}
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_90px] gap-2">
                  <label className="block">
                    <span className="text-[11px] text-muted-foreground">সুবিধার বিবরণ (perks — রিসেলার যেমন দেখবেন)</span>
                    <textarea
                      value={t.perks || ""}
                      onChange={(e) => patch(t.id, { perks: e.target.value })}
                      rows={2}
                      placeholder="খালি রাখলে কোনো সুবিধা দেখানো হবে না"
                      className={input}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-muted-foreground">ক্রম</span>
                    <input
                      type="number"
                      value={t.sort_order}
                      onChange={(e) => patch(t.id, { sort_order: e.target.value })}
                      className={input}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={t.is_active}
                      onChange={(e) => patch(t.id, { is_active: e.target.checked })}
                      className="accent-primary"
                    />
                    সক্রিয়
                  </label>
                  <button
                    onClick={() => save(t)}
                    disabled={busyId !== null}
                    className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {busyId === t.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />} সংরক্ষণ
                  </button>
                  <button
                    onClick={() => remove(t)}
                    disabled={busyId !== null}
                    className="px-2.5 py-1.5 rounded-lg bg-destructive/10 text-destructive text-xs font-semibold disabled:opacity-50 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> মুছুন
                  </button>
                </div>
              </div>
            ))}
            {tiers.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">কোনো টিয়ার নেই — নতুন যোগ করুন</p>
            )}
          </div>
          <button
            onClick={add}
            disabled={adding}
            className="px-3 py-2 rounded-lg bg-muted text-foreground text-sm font-medium disabled:opacity-50 flex items-center gap-1.5"
          >
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} নতুন টিয়ার
          </button>
        </>
      )}
    </div>
  );
}
