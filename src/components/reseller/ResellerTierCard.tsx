import { useEffect, useState } from "react";
import { Award } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Reseller programme phase 12: tier card (spec §16).
 *
 * Shows the reseller's current tier and progress to the next one,
 * computed server-side by reseller_tier_status (migration
 * 20261208280000) from lifetime completed sales — reseller-placed
 * (P6) + referral orders, excluding cancelled/returned/refunded.
 *
 * Tiers are admin CONFIG. The commission bonus percent is deliberately
 * NOT displayed as a promise here: bonuses are not wired into the
 * commission calculation in this phase (see the migration header) —
 * only the admin-written perks text is shown, exactly as configured.
 *
 * If the P12 migration has not been applied yet, the RPC errors and
 * this card simply renders nothing (same pattern as the P7 ledger).
 */

type TierStatus = {
  lifetime_sales: number;
  tier_name: string;
  tier_name_bn: string | null;
  tier_perks: string | null;
  next_tier_name: string | null;
  next_tier_name_bn: string | null;
  next_tier_min_sales: number | null;
  sales_to_next: number | null;
};

const fmt = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

export default function ResellerTierCard({ userId }: { userId: string }) {
  const [status, setStatus] = useState<TierStatus | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await (supabase as any).rpc("reseller_tier_status", {
        p_user_id: userId,
      });
      if (error || !data || data.length === 0) return; // migration pending / no tiers configured
      setStatus(data[0] as TierStatus);
    })();
  }, [userId]);

  if (!status) return null;

  const sales = Number(status.lifetime_sales || 0);
  const nextMin = status.next_tier_min_sales != null ? Number(status.next_tier_min_sales) : null;
  const pct = nextMin && nextMin > 0 ? Math.min(100, Math.round((sales / nextMin) * 100)) : 100;

  return (
    <div className="bg-card rounded-xl border border-border p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="font-display font-bold text-foreground text-lg flex items-center gap-2 min-w-0">
          <Award className="w-5 h-5 text-primary flex-shrink-0" />
          <span className="truncate">আমার টিয়ার</span>
        </h2>
        <div className="text-right flex-shrink-0">
          <p className="text-xl md:text-2xl font-bold text-primary">
            {status.tier_name_bn || status.tier_name}
            <span className="text-sm font-medium text-muted-foreground"> ({status.tier_name})</span>
          </p>
          <p className="text-xs text-muted-foreground">সর্বমোট বিক্রি: {fmt(sales)}</p>
        </div>
      </div>

      {nextMin != null ? (
        <div className="mt-4">
          <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground mb-1.5">
            <span>
              পরের টিয়ার: <b className="text-foreground">{status.next_tier_name_bn || status.next_tier_name}</b> ({fmt(nextMin)})
            </span>
            <span>আর {fmt(Number(status.sales_to_next || 0))} বিক্রি বাকি • {pct}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-success font-medium">🏆 আপনি সর্বোচ্চ টিয়ারে আছেন!</p>
      )}

      {status.tier_perks && (
        <p className="mt-3 text-xs text-muted-foreground bg-muted/50 rounded-lg p-3 whitespace-pre-line">
          {status.tier_perks}
        </p>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">
        টিয়ার হিসাব হয় সম্পন্ন বিক্রির উপর (বাতিল/রিটার্ন/রিফান্ড বাদে) — রেফারেল ও নিজে দেওয়া অর্ডার দুটোই ধরা হয়।
      </p>
    </div>
  );
}
