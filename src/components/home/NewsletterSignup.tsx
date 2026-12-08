import { useState } from "react";
import { Mail, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

/** Newsletter signup (roadmap step 3) — stores emails in newsletter_subscribers. */
export default function NewsletterSignup() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast.error("সঠিক ইমেইল ঠিকানা দিন");
      return;
    }
    setBusy(true);
    // newsletter_subscribers is newer than the generated DB types
    const { error } = await (supabase as any)
      .from("newsletter_subscribers")
      .insert({ email: value });
    setBusy(false);
    if (error && error.code !== "23505") {
      toast.error("দুঃখিত, আবার চেষ্টা করুন");
      return;
    }
    setDone(true);
    toast.success(error ? "আপনি আগেই সাবস্ক্রাইব করেছেন" : "সাবস্ক্রাইব সম্পন্ন হয়েছে!");
  };

  return (
    <section className="container py-8 sm:py-10">
      <div className="relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-soft p-6 text-center shadow-card sm:p-10">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-primary text-white shadow-hover">
          <Mail className="h-6 w-6" />
        </span>
        <h2 className="font-display text-lg font-extrabold text-foreground sm:text-2xl">
          অফার আর নতুন প্রোডাক্টের খবর সবার আগে পান
        </h2>
        <p className="mx-auto mt-2 max-w-md text-xs text-muted-foreground sm:text-sm">
          আপনার ইমেইল দিন — ফ্ল্যাশ সেল, ডিসকাউন্ট আর নতুন কালেকশনের খবর সরাসরি ইনবক্সে পৌঁছে যাবে। স্প্যাম পাঠাই না।
        </p>
        {done ? (
          <p className="mx-auto mt-5 max-w-md rounded-full bg-success/15 px-4 py-2.5 text-sm font-bold text-success">
            ✓ ধন্যবাদ! আপনি সাবস্ক্রাইব করেছেন।
          </p>
        ) : (
          <form onSubmit={submit} className="mx-auto mt-5 flex max-w-md items-center gap-2 rounded-2xl bg-card p-1.5 shadow-card">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="আপনার ইমেইল ঠিকানা"
              className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-foreground focus:outline-none"
              aria-label="Email address"
            />
            <button
              type="submit"
              disabled={busy}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-primary px-4 py-2.5 text-sm font-bold text-white shadow-hover transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {busy ? "..." : "সাবস্ক্রাইব"}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
