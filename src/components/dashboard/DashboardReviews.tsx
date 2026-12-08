import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Star, MessageSquare } from "lucide-react";

export default function DashboardReviews({ userId }: { userId: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [purchasedIds, setPurchasedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      const [reviews, orders] = await Promise.all([
        supabase
          .from("reviews")
          .select("*, products(name, slug)")
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        // Verified purchase (step 6): only a delivered/completed order
        // counts — a pending/cancelled order must never show the badge.
        supabase.from("orders").select("id").eq("user_id", userId).in("order_status", ["delivered", "completed"]),
      ]);

      const orderIds = (orders.data ?? []).map((o: any) => o.id);
      if (orderIds.length) {
        const { data: items } = await supabase
          .from("order_items")
          .select("product_id")
          .in("order_id", orderIds);
        setPurchasedIds(new Set((items ?? []).map((i: any) => i.product_id).filter(Boolean)));
      }
      setRows(reviews.data ?? []);
      setLoading(false);
    })();
  }, [userId]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="bg-card rounded-xl border border-border p-10 text-center shadow-card">
        <MessageSquare className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
        <p className="font-medium text-foreground">আপনি এখনো কোনো রিভিউ দেননি</p>
        <Link to="/products" className="text-sm text-primary mt-2 inline-block">
          প্রোডাক্ট দেখুন
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.id} className="bg-card rounded-xl border border-border p-4 shadow-card space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {r.products?.slug ? (
                <Link to={`/product/${r.products.slug}`} className="font-medium text-foreground text-sm hover:text-primary truncate block">
                  {r.products?.name || "প্রোডাক্ট"}
                </Link>
              ) : (
                <p className="font-medium text-foreground text-sm">প্রোডাক্ট</p>
              )}
              <div className="flex items-center gap-1 mt-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-3.5 h-3.5 ${n <= r.rating ? "fill-warning text-warning" : "text-muted-foreground"}`}
                  />
                ))}
                <span className="text-xs text-muted-foreground ml-1">
                  {new Date(r.created_at).toLocaleDateString("en-GB")}
                </span>
              </div>
            </div>
            {purchasedIds.has(r.product_id) && (
              <span className="px-2 py-0.5 rounded-full bg-success/10 text-success text-[11px] font-medium flex-shrink-0">
                ভেরিফায়েড পারচেজ
              </span>
            )}
          </div>
          {r.comment && <p className="text-sm text-muted-foreground">{r.comment}</p>}
        </div>
      ))}
    </div>
  );
}
