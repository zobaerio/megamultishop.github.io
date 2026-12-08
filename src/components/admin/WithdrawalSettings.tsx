import { useEffect, useState } from "react";
import { Settings2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  ALL_WITHDRAWAL_METHODS,
  WITHDRAWAL_METHOD_LABELS,
  fetchWithdrawalConfig,
  type WithdrawalConfig,
} from "@/lib/resellerWithdrawal";

/**
 * Reseller programme phase 8: admin withdrawal settings.
 *
 * Reads/writes the four `reseller_withdrawal_*` keys in site_settings
 * (the same upsert pattern as the shop's other admin settings). The
 * request_withdrawal RPC enforces these values server-side; saving here
 * takes effect on the very next withdrawal request.
 */
export default function WithdrawalSettings() {
  const [cfg, setCfg] = useState<WithdrawalConfig | null>(null);
  const [minAmount, setMinAmount] = useState("");
  const [feePercent, setFeePercent] = useState("");
  const [dailyLimit, setDailyLimit] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchWithdrawalConfig().then((c) => {
      setCfg(c);
      setMinAmount(String(c.minAmount));
      setFeePercent(String(c.feePercent));
      setDailyLimit(c.dailyLimit === null ? "" : String(c.dailyLimit));
    });
  }, []);

  const toggleMethod = (m: string) => {
    if (!cfg) return;
    const has = cfg.methods.includes(m);
    const methods = has ? cfg.methods.filter((x) => x !== m) : [...cfg.methods, m];
    if (methods.length === 0) return toast.error("অন্তত একটি মাধ্যম চালু রাখুন");
    setCfg({ ...cfg, methods });
  };

  const handleSave = async () => {
    if (!cfg) return;
    const min = Number(minAmount);
    const fee = Number(feePercent);
    const daily = dailyLimit.trim() === "" ? null : Number(dailyLimit);
    if (!Number.isFinite(min) || min <= 0) return toast.error("সর্বনিম্ন পরিমাণ সঠিকভাবে লিখুন");
    if (!Number.isFinite(fee) || fee < 0 || fee > 100) return toast.error("ফি ০–১০০% এর মধ্যে হতে হবে");
    if (daily !== null && (!Number.isFinite(daily) || daily <= 0)) return toast.error("দৈনিক সীমা সঠিকভাবে লিখুন, অথবা খালি রাখুন");
    setSaving(true);
    const rows = [
      { key: "reseller_withdrawal_min_amount", value: String(min) },
      { key: "reseller_withdrawal_fee_percent", value: String(fee) },
      { key: "reseller_withdrawal_daily_limit", value: daily === null ? "" : String(daily) },
      { key: "reseller_withdrawal_methods", value: cfg.methods.join(",") },
    ];
    const { error } = await supabase.from("site_settings").upsert(rows, { onConflict: "key" });
    setSaving(false);
    if (error) return toast.error(error.message);
    setCfg({ minAmount: min, feePercent: fee, dailyLimit: daily, methods: cfg.methods });
    toast.success("উত্তোলন সেটিংস সংরক্ষিত হয়েছে");
  };

  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3">
      <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
        <Settings2 className="w-4 h-4 text-primary" /> উত্তোলন সেটিংস (Withdrawal Settings)
      </h3>
      {!cfg ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
          <Loader2 className="w-4 h-4 animate-spin" /> লোড হচ্ছে…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs text-muted-foreground">সর্বনিম্ন উত্তোলন (৳)</span>
              <input type="number" min="1" value={minAmount} onChange={(e) => setMinAmount(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">উত্তোলন ফি (%)</span>
              <input type="number" min="0" max="100" step="0.1" value={feePercent} onChange={(e) => setFeePercent(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </label>
            <label className="block">
              <span className="text-xs text-muted-foreground">দৈনিক সীমা / রিসেলার (৳) — খালি = সীমাহীন</span>
              <input type="number" min="1" value={dailyLimit} onChange={(e) => setDailyLimit(e.target.value)} placeholder="সীমাহীন"
                className="mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </label>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1.5">যেসব মাধ্যমে উত্তোলন করা যাবে</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_WITHDRAWAL_METHODS.map((m) => {
                const on = cfg.methods.includes(m);
                return (
                  <button key={m} type="button" onClick={() => toggleMethod(m)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
                    {WITHDRAWAL_METHOD_LABELS[m]}
                  </button>
                );
              })}
            </div>
          </div>
          <button onClick={handleSave} disabled={saving}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 flex items-center gap-2">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} সংরক্ষণ করুন
          </button>
          <p className="text-[11px] text-muted-foreground">সংরক্ষণের পরের আবেদন থেকেই নতুন নিয়ম কার্যকর হবে। ফি কাটা হয় মোট পরিমাণ থেকে — রিসেলার পান (পরিমাণ − ফি)।</p>
        </>
      )}
    </div>
  );
}
