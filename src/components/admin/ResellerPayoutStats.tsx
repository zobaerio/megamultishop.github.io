import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchResellerMoney } from "@/lib/resellerBalances";

const fmt = (n: number) => "৳" + Math.round(n).toLocaleString("en-US");

type Stats = {
  earned: number; paid: number; pending: number;
  pendingCount: number; bkash: number; nagad: number;
  available: number; ledger: number;
};

export default function ResellerPayoutStats() {
  const [s, setS] = useState<Stats | null>(null);

  useEffect(() => {
    const load = async () => {
      // P12 fix: money totals come from the ONE shared definition
      // (lib/resellerBalances — the same numbers the Sales table, the
      // Reseller Centre and the reseller's own dashboard show). The
      // old inline math ignored the P7 wallet ledger entirely and
      // deducted ledger-held withdrawals a second time, so the
      // "বাকি ব্যালেন্স" card disagreed with every other surface.
      const [moneyMap, w] = await Promise.all([
        fetchResellerMoney(),
        supabase.from("reseller_withdrawals").select("amount, status, payment_method"),
      ]);
      let earned = 0;
      let available = 0;
      let ledger = 0;
      moneyMap.forEach((m) => {
        earned += m.commission + m.credits;
        available += m.available;
        ledger += m.ledger;
      });
      const sum = (rows: any[] | null, k: string) => (rows || []).reduce((a, r) => a + Number(r[k] || 0), 0);
      const ws = (w.data || []) as any[];
      const paidRows = ws.filter((x) => x.status === "paid");
      const pendRows = ws.filter((x) => x.status === "pending" || x.status === "approved");
      setS({
        earned,
        paid: sum(paidRows, "amount"),
        pending: sum(pendRows, "amount"),
        pendingCount: pendRows.length,
        bkash: sum(paidRows.filter((x) => x.payment_method === "bkash"), "amount"),
        nagad: sum(paidRows.filter((x) => x.payment_method === "nagad"), "amount"),
        available,
        ledger,
      });
    };
    load();
    const ch = supabase
      .channel("reseller-payout-stats")
      .on("postgres_changes", { event: "*", schema: "public", table: "reseller_withdrawals" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "reseller_commissions" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "reseller_wallet_transactions" }, load)
      .subscribe();
    const t = setInterval(load, 30000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, []);

  const cards = s
    ? [
        { label: "মোট কমিশন", value: fmt(s.earned), sub: "রিসেলারদের আয়" },
        { label: "উইথড্র পেন্ডিং", value: fmt(s.pending), sub: `${s.pendingCount}টি রিকোয়েস্ট`, warn: s.pendingCount > 0 },
        { label: "পরিশোধিত", value: fmt(s.paid), sub: "মোট দেওয়া হয়েছে" },
        { label: "বিকাশে দেওয়া", value: fmt(s.bkash), sub: `নগদে ${fmt(s.nagad)}` },
        { label: "বাকি ব্যালেন্স", value: fmt(s.available), sub: `কমিশন ব্যালেন্স + ওয়ালেট লেজার (${fmt(s.ledger)})` },
      ]
    : [];

  return (
    <div>
      <h3 className="text-sm font-bold text-foreground mb-2">🤝 রিসেলার কমিশন ও উইথড্র (লাইভ)</h3>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 sm:gap-3">
        {!s
          ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-20 rounded-xl bg-muted animate-pulse" />)
          : cards.map((c) => (
              <div key={c.label} className={`rounded-xl border p-3 bg-card ${c.warn ? "border-primary" : "border-border"}`}>
                <p className="text-[11px] text-muted-foreground">{c.label}</p>
                <p className={`text-lg font-extrabold ${c.warn ? "text-primary" : "text-foreground"}`}>{c.value}</p>
                <p className="text-[11px] text-muted-foreground">{c.sub}</p>
              </div>
            ))}
      </div>
    </div>
  );
}
