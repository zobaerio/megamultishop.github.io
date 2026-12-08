import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  getExistingPushSubscription,
  getVapidPublicKey,
  isPushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push";

/**
 * Step 15 — "নোটিফিকেশন চালু করুন" toggle (My Account → নোটিফিকেশন).
 *
 * Honesty rules:
 *   - Renders NOTHING actionable until a VAPID public key is configured
 *     in site_settings (the subscribe UI stays hidden before that).
 *   - Permission is requested only inside the toggle's click handler —
 *     never on mount, never on page load.
 *   - In-app notifications keep working regardless; this only adds the
 *     browser/device push channel on top.
 */
export default function PushToggle({ userId }: { userId: string }) {
  const [state, setState] = useState<"loading" | "hidden" | "ready">("loading");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!isPushSupported()) {
        setState("hidden");
        return;
      }
      const key = await getVapidPublicKey();
      if (!key) {
        setState("hidden");
        return;
      }
      const existing = await getExistingPushSubscription();
      setSubscribed(!!existing);
      setState("ready");
    })();
  }, []);

  if (state === "loading") {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> লোড হচ্ছে…
      </div>
    );
  }

  if (state === "hidden") {
    return (
      <p className="py-4 text-sm text-muted-foreground">
        এই ব্রাউজারে পুশ নোটিফিকেশন এখনো চালু হয়নি। আপনার অর্ডারের সব আপডেট
        আগের মতোই এই অ্যাকাউন্টের ইন-অ্যাপ নোটিফিকেশনে পাবেন।
      </p>
    );
  }

  const onToggle = async (next: boolean) => {
    setBusy(true);
    try {
      if (next) {
        await subscribeToPush(userId);
        setSubscribed(true);
        toast.success("পুশ নোটিফিকেশন চালু হয়েছে");
      } else {
        await unsubscribeFromPush();
        setSubscribed(false);
        toast.success("পুশ নোটিফিকেশন বন্ধ হয়েছে");
      }
    } catch (e: any) {
      if (e?.name === "NotAllowedError" || Notification.permission === "denied") {
        toast.error(
          "ব্রাউজার অনুমতি দেয়নি — সাইট সেটিংস থেকে নোটিফিকেশন Allow করে আবার চেষ্টা করুন"
        );
      } else if (e?.message === "not_configured") {
        toast.error("পুশ নোটিফিকেশন এখনো কনফিগার করা হয়নি");
        setState("hidden");
      } else {
        toast.error(`কাজ হয়নি: ${e?.message || "অজানা সমস্যা"}`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-primary/10 p-2 text-primary">
          {subscribed ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-foreground">ব্রাউজার পুশ নোটিফিকেশন</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            চালু করলে অর্ডারের আপডেট ও অফারের খবর এই ডিভাইসে সরাসরি পুশ
            নোটিফিকেশন হিসেবে আসবে — অ্যাপ খোলা না থাকলেও। বন্ধ করলেও
            ইন-অ্যাপ নোটিফিকেশন আগের মতোই পাবেন।
          </p>
        </div>
        <Switch
          checked={subscribed}
          onCheckedChange={onToggle}
          disabled={busy}
          aria-label="পুশ নোটিফিকেশন চালু করুন"
        />
      </div>
      {busy && (
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> প্রসেস হচ্ছে…
        </p>
      )}
      {Notification.permission === "denied" && !subscribed && (
        <p className="mt-3 text-xs text-destructive">
          এই ব্রাউজারে নোটিফিকেশন ব্লক করা আছে — চালু করতে ব্রাউজারের সাইট
          সেটিংস থেকে Allow করুন।
        </p>
      )}
    </div>
  );
}
