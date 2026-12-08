import { supabase } from "@/integrations/supabase/client";

/**
 * Reseller programme phase 11: the ONE available-balance definition,
 * shared by the admin Sales summary and the admin Reseller Centre so
 * admin and reseller always see the same number.
 *
 * It mirrors the DB's own definition (P8 migration header) exactly —
 * which is the definition ResellerDashboard shows the reseller:
 *
 *   earned          = SUM(reseller_commissions.commission_amount)
 *                   + SUM(reseller_credits.amount)
 *   ledger          = SUM(reseller_wallet_transactions.amount)
 *                     (read from the reseller_wallet_balances view)
 *   legacyAvailable = earned
 *                   − SUM(withdrawals 'paid',            has_ledger_hold = false)
 *                   − SUM(withdrawals 'pending'/'approved', has_ledger_hold = false)
 *   available       = legacyAvailable + ledger
 *
 * Withdrawals WITH a ledger hold are excluded from the two legacy sums:
 * their hold/release/paid rows already account for them inside the
 * ledger, so counting both would deduct every P8 withdrawal twice.
 */
export type ResellerMoney = {
  commission: number;
  credits: number;
  paidLegacy: number;
  pendingLegacy: number;
  ledger: number;
  /** কমিশন ব্যালেন্স — legacy available (commissions + credits − legacy withdrawals) */
  legacyAvailable: number;
  /** মোট ব্যালেন্স — what the reseller can actually withdraw */
  available: number;
};

const emptyMoney = (): ResellerMoney => ({
  commission: 0,
  credits: 0,
  paidLegacy: 0,
  pendingLegacy: 0,
  ledger: 0,
  legacyAvailable: 0,
  available: 0,
});

/** Money breakdown for every reseller that appears in any money table. */
export async function fetchResellerMoney(): Promise<Map<string, ResellerMoney>> {
  const db = supabase as any;
  const [{ data: comms }, { data: creds }, { data: wds }, { data: bals }] = await Promise.all([
    db.from("reseller_commissions").select("reseller_id, commission_amount"),
    db.from("reseller_credits").select("reseller_id, amount"),
    db.from("reseller_withdrawals").select("reseller_id, amount, status, has_ledger_hold"),
    // P7 view (security_invoker — admins read every reseller's row).
    // May not exist until migration 20261208230000 is applied; then the
    // query errors, data is null, and ledger simply reads 0.
    db.from("reseller_wallet_balances").select("reseller_id, balance"),
  ]);

  const map = new Map<string, ResellerMoney>();
  const get = (id: string) => {
    let m = map.get(id);
    if (!m) {
      m = emptyMoney();
      map.set(id, m);
    }
    return m;
  };

  (comms || []).forEach((c: any) => { get(c.reseller_id).commission += Number(c.commission_amount || 0); });
  (creds || []).forEach((c: any) => { get(c.reseller_id).credits += Number(c.amount || 0); });
  (wds || []).forEach((w: any) => {
    if (w.has_ledger_hold) return; // accounted inside the ledger — never twice
    const m = get(w.reseller_id);
    if (w.status === "paid") m.paidLegacy += Number(w.amount || 0);
    if (w.status === "pending" || w.status === "approved") m.pendingLegacy += Number(w.amount || 0);
  });
  (bals || []).forEach((b: any) => { get(b.reseller_id).ledger = Number(b.balance || 0); });

  map.forEach((m) => {
    m.legacyAvailable = m.commission + m.credits - m.paidLegacy - m.pendingLegacy;
    m.available = m.legacyAvailable + m.ledger;
  });
  return map;
}
