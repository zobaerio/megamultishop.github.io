import { useState } from "react";
import { Link } from "react-router-dom";
import { BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Product } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { createSubscription, SUBSCRIPTION_INTERVALS } from "@/lib/enterprise";

/**
 * Step 16 subscriptions — REMINDER preferences only. This shop takes
 * COD/manual payments and holds no card on file, so nothing can (or
 * claims to) auto-charge or auto-order: on the chosen day the customer
 * simply gets an in-app notification and may reorder manually. The
 * copy below states that plainly before the customer opts in.
 */
export default function SubscriptionBox({
  product,
  quantity,
  selectedSize,
}: {
  product: Product;
  quantity: number;
  selectedSize?: string;
}) {
  const { user } = useAuth();
  const [interval, setInterval] = useState<number>(30);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubscribe = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await createSubscription({
      userId: user.id,
      productId: product.id,
      quantity,
      selectedSize,
      intervalDays: interval,
    });
    setSaving(false);
    if (error) {
      toast.error(
        error.includes("product_subscriptions")
          ? "সাবস্ক্রিপশন সেবা এখনো চালু হয়নি"
          : "সাবস্ক্রিপশন সেট করা যায়নি — আবার চেষ্টা করুন"
      );
      return;
    }
    setDone(true);
    toast.success(`রিমাইন্ডার সেট হয়েছে — প্রতি ${interval} দিনে নোটিফিকেশন পাবেন`);
  };

  return (
    <div className="mb-6 rounded-2xl border border-border bg-card p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-foreground">
        <BellRing className="h-4 w-4 text-primary" />
        নিয়মিত কিনুন — রিমাইন্ডার সাবস্ক্রিপশন
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        এই পণ্যটি নিয়মিত লাগলে রিমাইন্ডার সেট করুন। নির্ধারিত দিনে আমরা শুধু একটি
        নোটিফিকেশন পাঠাব — <strong className="text-foreground">কোনো অটো-চার্জ হবে না,
        কোনো অর্ডারও তৈরি হবে না</strong> (আমাদের কাছে আপনার কার্ড সংরক্ষিত নেই)।
        নোটিফিকেশন পেয়ে চাইলে নিজে অর্ডার করবেন।
      </p>
      {done ? (
        <p className="mt-3 rounded-lg bg-success/10 px-3 py-2 text-sm font-medium text-success">
          ✓ রিমাইন্ডার চালু আছে — <Link to="/my-account" className="underline">My Account</Link> থেকে
          যেকোনো সময় বন্ধ করতে পারবেন
        </p>
      ) : user ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            value={interval}
            onChange={(e) => setInterval(Number(e.target.value))}
            className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {SUBSCRIPTION_INTERVALS.map((d) => (
              <option key={d} value={d}>প্রতি {d} দিনে</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSubscribe}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
            রিমাইন্ডার সেট করুন
          </button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          রিমাইন্ডার সেট করতে <Link to="/login" className="font-medium text-primary underline">লগইন করুন</Link>
        </p>
      )}
    </div>
  );
}
