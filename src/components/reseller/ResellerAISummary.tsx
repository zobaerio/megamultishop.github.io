import { useState } from "react";
import { Sparkles, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  stats: {
    totalOrders: number;
    totalItemsSold: number;
    totalSalesAmount: number;
    totalCommission: number;
    availableBalance: number;
  };
  topProducts: Array<{ product_name: string; total_quantity: number; total_sales: number }>;
  recentSales: Array<{ product_name: string; quantity: number; total: number }>;
}

export default function ResellerAISummary({ stats, topProducts, recentSales }: Props) {
  const [summary, setSummary] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const generate = async () => {
    setLoading(true);
    setSummary("");
    try {
      const { data, error } = await supabase.functions.invoke("reseller-ai-summary", {
        body: { stats, topProducts, recentSales },
      });
      if (error) throw error;
      if ((data as any)?.error) {
        toast.error((data as any).error);
      } else {
        setSummary((data as any).summary);
      }
    } catch (e: any) {
      const msg = e?.message || "AI সারাংশ তৈরি করা যায়নি";
      if (msg.includes("429")) toast.error("একটু পরে আবার চেষ্টা করুন (rate limit)");
      else if (msg.includes("402")) toast.error("AI credit শেষ — workspace-এ credit যোগ করুন");
      else toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-primary/5 via-card to-accent/5 rounded-lg border border-border p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display font-bold text-foreground flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" /> AI পারফরম্যান্স সারাংশ
        </h2>
        <button
          onClick={generate}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : summary ? <RefreshCw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
          {loading ? "তৈরি হচ্ছে..." : summary ? "আবার তৈরি করুন" : "সারাংশ তৈরি করুন"}
        </button>
      </div>

      {summary ? (
        <div className="bg-card/80 rounded-lg p-4 text-sm text-foreground whitespace-pre-wrap leading-relaxed">
          {summary}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          আপনার বিক্রি, কমিশন ও টপ প্রোডাক্টের উপর ভিত্তি করে AI দিয়ে ব্যক্তিগত সারাংশ ও পরামর্শ পান।
        </p>
      )}
    </div>
  );
}
