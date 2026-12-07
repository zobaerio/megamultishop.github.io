import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Package, Truck, CheckCircle2, Heart, Wallet, Loader2 } from "lucide-react";

interface Stats {
  total: number;
  pending: number;
  delivered: number;
  wishlist: number;
  spent: number;
}

export default function DashboardOverview({ userId }: { userId: string }) {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [orders, wishlist] = await Promise.all([
        supabase.from("orders").select("order_status, total").eq("user_id", userId),
        supabase.from("wishlists").select("id", { count: "exact", head: true }).eq("user_id", userId),
      ]);
      if (!active) return;
      const rows = orders.data ?? [];
      setStats({
        total: rows.length,
        pending: rows.filter((o: any) => !["delivered", "cancelled"].includes(o.order_status)).length,
        delivered: rows.filter((o: any) => o.order_status === "delivered").length,
        wishlist: wishlist.count ?? 0,
        spent: rows
          .filter((o: any) => o.order_status !== "cancelled")
          .reduce((sum: number, o: any) => sum + Number(o.total || 0), 0),
      });
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  if (!stats) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  const cards = [
    { label: "মোট অর্ডার", value: stats.total, icon: Package, tone: "bg-primary/10 text-primary" },
    { label: "চলমান অর্ডার", value: stats.pending, icon: Truck, tone: "bg-warning/10 text-warning" },
    { label: "ডেলিভারি হয়েছে", value: stats.delivered, icon: CheckCircle2, tone: "bg-success/10 text-success" },
    { label: "উইশলিস্ট", value: stats.wishlist, icon: Heart, tone: "bg-secondary/10 text-secondary" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="bg-card rounded-xl border border-border p-4 shadow-card">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-2 ${c.tone}`}>
              <c.icon className="w-4.5 h-4.5" />
            </div>
            <p className="text-2xl font-display font-bold text-foreground">{c.value}</p>
            <p className="text-xs text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="bg-gradient-primary rounded-xl p-5 text-primary-foreground shadow-elevated">
        <div className="flex items-center gap-2 text-sm opacity-90">
          <Wallet className="w-4 h-4" /> মোট খরচ
        </div>
        <p className="text-3xl font-display font-bold mt-1">৳{stats.spent.toLocaleString("en-US")}</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <Link
          to="/products"
          className="bg-card rounded-xl border border-border p-4 shadow-card hover:border-primary transition-colors"
        >
          <p className="font-medium text-foreground">নতুন কিছু কিনুন</p>
          <p className="text-xs text-muted-foreground mt-0.5">সব প্রোডাক্ট দেখুন</p>
        </Link>
        <Link
          to="/track-order"
          className="bg-card rounded-xl border border-border p-4 shadow-card hover:border-primary transition-colors"
        >
          <p className="font-medium text-foreground">অর্ডার ট্র্যাক করুন</p>
          <p className="text-xs text-muted-foreground mt-0.5">ট্র্যাকিং আইডি দিয়ে খুঁজুন</p>
        </Link>
      </div>
    </div>
  );
}
