import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BellRing, Loader2, Pause, Play, ShoppingCart, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { mapDbProduct } from "@/hooks/useProducts";
import { useCart } from "@/context/CartContext";
import {
  fetchMySubscriptions,
  processMySubscriptionReminders,
  setSubscriptionStatus,
  type ProductSubscription,
} from "@/lib/enterprise";

const STATUS_LABELS: Record<ProductSubscription["status"], string> = {
  active: "চালু",
  paused: "বিরতি",
  cancelled: "বাতিল",
};

/**
 * Step 16: the customer's reminder subscriptions. Reminder-only by
 * design — nothing here can charge or order on its own; "এখনই অর্ডার
 * করুন" just pre-fills the cart and lets the customer check out
 * manually, like any normal order.
 */
export default function SubscriptionsTab({ userId }: { userId: string }) {
  const [subs, setSubs] = useState<ProductSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { addToCart } = useCart();
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    // Fire anything due first, so the dates shown are current.
    await processMySubscriptionReminders();
    setSubs(await fetchMySubscriptions(userId));
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (sub: ProductSubscription, status: "active" | "paused" | "cancelled") => {
    setBusyId(sub.id);
    const { error } = await setSubscriptionStatus(sub.id, status, sub.intervalDays);
    setBusyId(null);
    if (error) return toast.error("স্ট্যাটাস বদলানো যায়নি — আবার চেষ্টা করুন");
    toast.success(status === "cancelled" ? "সাবস্ক্রিপশন বাতিল হয়েছে" : "স্ট্যাটাস আপডেট হয়েছে");
    load();
  };

  const reorderNow = async (sub: ProductSubscription) => {
    const { data } = await (supabase as any)
      .from("products")
      .select("*")
      .eq("id", sub.productId)
      .maybeSingle();
    if (!data) return toast.error("পণ্যটি আর পাওয়া যাচ্ছে না");
    const product = mapDbProduct(data);
    if (product.stock <= 0) return toast.error("পণ্যটি এখন স্টকে নেই");
    addToCart(product, Math.min(sub.quantity, product.stock), sub.selectedSize || undefined);
    toast.success("কার্টে যোগ হয়েছে — চেকআউট করে অর্ডার সম্পন্ন করুন");
    navigate("/checkout");
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…
      </div>
    );
  }

  return (
    <div>
      <h3 className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
        <BellRing className="h-5 w-5 text-primary" /> আমার সাবস্ক্রিপশন
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        এগুলো শুধু রিমাইন্ডার — নির্ধারিত দিনে নোটিফিকেশন পাবেন। কোনো অটো-চার্জ বা
        অটো-অর্ডার হয় না; অর্ডার করতে হলে নিজে চেকআউট করতে হবে।
      </p>

      {subs.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          কোনো সাবস্ক্রিপশন নেই। পণ্যের পেজ থেকে "রিমাইন্ডার সাবস্ক্রিপশন" সেট করতে পারবেন।
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {subs.map((sub) => (
            <div key={sub.id} className="flex gap-3 rounded-lg border border-border bg-card p-3">
              {sub.productImage ? (
                <img src={sub.productImage} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <BellRing className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                {sub.productSlug ? (
                  <Link to={`/product/${sub.productSlug}`} className="block truncate text-sm font-medium text-foreground hover:text-primary">
                    {sub.productName || "পণ্য"}
                  </Link>
                ) : (
                  <span className="block truncate text-sm font-medium text-foreground">{sub.productName || "পণ্য"}</span>
                )}
                <p className="mt-0.5 text-xs text-muted-foreground">
                  প্রতি {sub.intervalDays} দিনে • পরিমাণ {sub.quantity}
                  {sub.selectedSize ? ` • সাইজ ${sub.selectedSize}` : ""}
                  {sub.status === "active" && ` • পরের রিমাইন্ডার: ${sub.nextReminderDate}`}
                </p>
                <p className="mt-0.5 text-xs">
                  স্ট্যাটাস:{" "}
                  <span className={sub.status === "active" ? "font-semibold text-success" : "font-semibold text-muted-foreground"}>
                    {STATUS_LABELS[sub.status]}
                  </span>
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {sub.status !== "cancelled" && (
                    <button
                      type="button"
                      onClick={() => reorderNow(sub)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" /> এখনই অর্ডার করুন
                    </button>
                  )}
                  {sub.status === "active" && (
                    <button
                      type="button"
                      disabled={busyId === sub.id}
                      onClick={() => changeStatus(sub, "paused")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-primary disabled:opacity-50"
                    >
                      <Pause className="h-3.5 w-3.5" /> বিরতি
                    </button>
                  )}
                  {sub.status === "paused" && (
                    <button
                      type="button"
                      disabled={busyId === sub.id}
                      onClick={() => changeStatus(sub, "active")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-primary disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" /> আবার চালু
                    </button>
                  )}
                  {sub.status !== "cancelled" && (
                    <button
                      type="button"
                      disabled={busyId === sub.id}
                      onClick={() => changeStatus(sub, "cancelled")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-destructive hover:border-destructive disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" /> বাতিল
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
