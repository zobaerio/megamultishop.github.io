import { useEffect, useMemo, useState } from "react";
import { FileDown, FileText, Loader2, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { ResolvedRange } from "@/lib/resellerDateRange";
import {
  computeStatement,
  downloadCSV,
  printLedgerStatement,
  statementToCSV,
  type LedgerTxn,
} from "@/lib/resellerStatement";

/**
 * Reseller programme phase 12: wallet statement export.
 *
 * Gives the reseller the two exports the P3-filtered sales report
 * (ExportReport) does not cover: the wallet ledger itself, for the
 * SAME date range selected in the dashboard filter.
 *
 * The full ledger is fetched oldest-first (the dashboard's own ledger
 * list is capped at the latest 100 rows, which cannot produce a
 * correct opening balance for an arbitrary period). Opening/closing
 * balances are derived from the rows' stored balance_after — see
 * lib/resellerStatement. If the P7 ledger table does not exist yet,
 * this section renders nothing.
 */
export default function WalletStatement({
  userId,
  range,
  rangeLabel,
}: {
  userId: string;
  range: ResolvedRange;
  rangeLabel: string;
}) {
  const [txns, setTxns] = useState<LedgerTxn[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data, error } = await (supabase as any)
        .from("reseller_wallet_transactions")
        .select("id, type, amount, balance_after, reference_type, note, created_at")
        .eq("reseller_id", userId)
        .order("created_at", { ascending: true })
        .limit(5000);
      if (error) {
        setTxns(null); // ledger migration not applied yet
      } else {
        setTxns((data as LedgerTxn[]) || []);
      }
      setLoading(false);
    })();
  }, [userId]);

  const statement = useMemo(
    () => (txns ? computeStatement(txns, range) : null),
    [txns, range]
  );

  if (loading) return null;
  if (!txns || !statement) return null;

  const fmt = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

  const exportLedgerCSV = () => {
    downloadCSV(
      `wallet-statement-${Date.now()}.csv`,
      statementToCSV({ resellerLabel: "আমার ওয়ালেট", periodLabel: rangeLabel, statement })
    );
    toast.success("লেজার CSV ডাউনলোড হয়েছে");
  };

  const printStatement = () => {
    printLedgerStatement({
      resellerLabel: "আমার ওয়ালেট",
      periodLabel: rangeLabel,
      statement,
    });
  };

  return (
    <div className="bg-card rounded-lg border border-border p-5">
      <h2 className="font-display font-bold text-foreground mb-3 flex items-center gap-2">
        <ReceiptText className="w-5 h-5 text-primary" /> ওয়ালেট স্টেটমেন্ট
      </h2>
      <p className="text-xs text-muted-foreground mb-4">
        নির্বাচিত সময়ের ({rangeLabel}) লেজার হিসাব — ওপেনিং ব্যালেন্স {fmt(statement.opening)},
        মোট জমা {fmt(statement.totalIn)}, মোট খরচ {fmt(statement.totalOut)},
        ক্লোজিং ব্যালেন্স {fmt(statement.closing)}।
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          onClick={exportLedgerCSV}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-success text-success-foreground text-sm font-medium hover:opacity-90"
        >
          <FileText className="w-4 h-4" /> লেজার CSV
        </button>
        <button
          onClick={printStatement}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90"
        >
          <FileDown className="w-4 h-4" /> স্টেটমেন্ট প্রিন্ট / PDF
        </button>
      </div>
    </div>
  );
}

export function WalletStatementFallback() {
  return (
    <div className="bg-card rounded-lg border border-border p-5 flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="w-4 h-4 animate-spin" /> স্টেটমেন্ট লোড হচ্ছে…
    </div>
  );
}
