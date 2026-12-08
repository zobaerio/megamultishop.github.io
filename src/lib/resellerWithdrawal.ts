import { supabase } from "@/integrations/supabase/client";

/**
 * Reseller programme phase 8: withdrawal configuration.
 *
 * Stored as keys in the shop's existing `site_settings` key/value table
 * (migration 20261208240000 seeds the defaults; the DB functions
 * request_withdrawal / review_withdrawal enforce the same values
 * server-side, so anything shown here is display + instant feedback —
 * the database is the authority).
 */

export type WithdrawalConfig = {
  minAmount: number;
  feePercent: number;
  dailyLimit: number | null; // null = unlimited
  methods: string[];
};

export const WITHDRAWAL_SETTING_KEYS = [
  "reseller_withdrawal_min_amount",
  "reseller_withdrawal_fee_percent",
  "reseller_withdrawal_daily_limit",
  "reseller_withdrawal_methods",
] as const;

export const DEFAULT_WITHDRAWAL_CONFIG: WithdrawalConfig = {
  minAmount: 500,
  feePercent: 0,
  dailyLimit: null,
  methods: ["bkash", "nagad", "rocket", "bank"],
};

export const WITHDRAWAL_METHOD_LABELS: Record<string, string> = {
  bkash: "বিকাশ (bKash)",
  nagad: "নগদ (Nagad)",
  rocket: "রকেট (Rocket)",
  bank: "ব্যাংক ট্রান্সফার (Bank)",
};

export const ALL_WITHDRAWAL_METHODS = Object.keys(WITHDRAWAL_METHOD_LABELS);

export function parseWithdrawalConfig(rows: { key: string; value: string | null }[]): WithdrawalConfig {
  const map = new Map(rows.map((r) => [r.key, r.value || ""]));
  const min = Number(map.get("reseller_withdrawal_min_amount"));
  const fee = Number(map.get("reseller_withdrawal_fee_percent"));
  const dailyRaw = (map.get("reseller_withdrawal_daily_limit") || "").trim();
  const daily = dailyRaw === "" ? null : Number(dailyRaw);
  const methods = (map.get("reseller_withdrawal_methods") || "")
    .split(",")
    .map((m) => m.trim().toLowerCase())
    .filter((m) => ALL_WITHDRAWAL_METHODS.includes(m));
  return {
    minAmount: Number.isFinite(min) && min > 0 ? min : DEFAULT_WITHDRAWAL_CONFIG.minAmount,
    feePercent: Number.isFinite(fee) && fee >= 0 ? fee : 0,
    dailyLimit: daily !== null && Number.isFinite(daily) && daily > 0 ? daily : null,
    methods: methods.length > 0 ? methods : [...DEFAULT_WITHDRAWAL_CONFIG.methods],
  };
}

export async function fetchWithdrawalConfig(): Promise<WithdrawalConfig> {
  try {
    const { data } = await supabase
      .from("site_settings")
      .select("key, value")
      .in("key", WITHDRAWAL_SETTING_KEYS as unknown as string[]);
    if (!data || data.length === 0) return { ...DEFAULT_WITHDRAWAL_CONFIG };
    return parseWithdrawalConfig(data as { key: string; value: string | null }[]);
  } catch {
    return { ...DEFAULT_WITHDRAWAL_CONFIG };
  }
}

/** Fee + net for a gross amount under this config (display preview). */
export function withdrawalFee(amount: number, cfg: WithdrawalConfig): { fee: number; net: number } {
  const fee = Math.round(((amount * cfg.feePercent) / 100) * 100) / 100;
  return { fee, net: amount - fee };
}
