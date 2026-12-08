import { useEffect, useState } from "react";
import { Coins, Loader2 } from "lucide-react";
import {
  fetchLoyaltyBalance,
  fetchLoyaltyConfig,
  fetchLoyaltyHistory,
  type LoyaltyConfig,
  type LoyaltyTxn,
} from "@/lib/marketing";

const TYPE_LABELS: Record<string, string> = {
  earn: "অর্ডার ডেলিভারিতে অর্জন",
  earn_reversal: "অর্ডার বাতিল — পয়েন্ট কর্তন",
  redeem: "চেকআউটে ব্যবহার",
  redeem_reversal: "অর্ডার বাতিল — পয়েন্ট ফেরত",
  admin_credit: "অ্যাডমিন ক্রেডিট",
  admin_debit: "অ্যাডমিন কর্তন",
};

/**
 * Step 11: the customer's loyalty wallet — balance, how the current
 * (admin-configured) rates work, and the append-only history. All
 * numbers come from the server ledger; this component computes
 * nothing about money itself.
 */
export default function LoyaltyTab({ userId }: { userId: string }) {
  const [balance, setBalance] = useState<number | null>(null);
  const [config, setConfig] = useState<LoyaltyConfig | null>(null);
  const [history, setHistory] = useState<LoyaltyTxn[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [b, c, h] = await Promise.all([
        fetchLoyaltyBalance(userId),
        fetchLoyaltyConfig(),
        fetchLoyaltyHistory(userId),
      ]);
      setBalance(b);
      setConfig(c);
      setHistory(h);
      setLoading(false);
    })();
  }, [userId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  // Pre-migration (helpers returned null) or programme switched off:
  // say so honestly instead of showing a fake zero wallet.
  if (balance === null || (config && !config.enabled)) {
    return (
      <div className="bg-card rounded-xl border border-border p-12 text-center shadow-card">
        <Coins className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
        <p className="text-foreground font-medium">লয়্যালটি পয়েন্ট এখন চালু নেই</p>
        <p className="text-sm text-muted-foreground mt-1">চালু হলে আপনার পয়েন্ট ব্যালেন্স এখানে দেখা যাবে</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-gradient-primary rounded-xl p-5 text-primary-foreground shadow-elevated">
        <p className="text-xs opacity-90">আপনার পয়েন্ট ব্যালেন্স</p>
        <p className="mt-1 font-display text-3xl font-extrabold">
          {balance.toLocaleString()} <span className="text-base font-bold">পয়েন্ট</span>
        </p>
        {config && (
          <p className="mt-1 text-xs opacity-90">
            মূল্য: প্রতি পয়েন্ট ৳{config.pointValueTaka} ছাড় · কমপক্ষে {config.minRedeemPoints} পয়েন্ট হলে চেকআউটে ব্যবহার করা যায়
          </p>
        )}
      </div>

      {config && (
        <div className="bg-card rounded-xl border border-border p-4 shadow-card text-sm text-muted-foreground space-y-1.5">
          <p className="font-medium text-foreground">কীভাবে পয়েন্ট পাবেন?</p>
          <p>• প্রতি ৳{config.takaPerPoint} কেনাকাটায় ১ পয়েন্ট — অর্ডার ডেলিভারি সম্পন্ন হলেই জমা হয়।</p>
          <p>• অর্ডার বাতিল বা রিটার্ন হলে সেই অর্ডারের পয়েন্ট কেটে নেওয়া হয়।</p>
          <p>• চেকআউটে পয়েন্ট ব্যবহার করলে প্রতি পয়েন্টে ৳{config.pointValueTaka} ছাড় পাবেন।</p>
        </div>
      )}

      <div className="bg-card rounded-xl border border-border shadow-card overflow-hidden">
        <p className="px-4 py-3 border-b border-border font-medium text-foreground text-sm">পয়েন্টের ইতিহাস</p>
        {history === null || history.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            এখনো কোনো পয়েন্ট লেনদেন হয়নি — প্রথম ডেলিভারি সম্পন্ন অর্ডারেই পয়েন্ট জমা হবে
          </p>
        ) : (
          <div className="divide-y divide-border">
            {history.map((tx) => (
              <div key={tx.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {TYPE_LABELS[tx.type] || tx.type}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(tx.createdAt).toLocaleString("bn-BD")}
                    {tx.note ? ` · ${tx.note}` : ""}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-sm font-bold ${tx.points >= 0 ? "text-success" : "text-destructive"}`}>
                    {tx.points >= 0 ? "+" : ""}{tx.points.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-muted-foreground">ব্যালেন্স {tx.balanceAfter.toLocaleString()}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
