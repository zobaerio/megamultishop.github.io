import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import BackButton from "@/components/ui/BackButton";

const benefits = [
  { icon: "💰", title: "জিরো ইনভেস্টমেন্ট", desc: "কোন পূঁজি লাগবে না, সম্পূর্ণ ফ্রি তে শুরু করুন" },
  { icon: "📦", title: "১০,০০০+ প্রোডাক্ট", desc: "অসংখ্য ক্যাটেগরির ভেরিফাইড প্রোডাক্ট" },
  { icon: "💸", title: "ইনস্ট্যান্ট পেমেন্ট", desc: "ডেলিভারির সাথে সাথে বিকাশ/নগদে টাকা পান" },
  { icon: "🏷️", title: "আপনার ব্র্যান্ডে ডেলিভারি", desc: "আপনার শপের নামে ইনভয়েস ও প্যাকেজিং" },
  { icon: "📊", title: "রিয়েল-টাইম ড্যাশবোর্ড", desc: "সেলস, কমিশন ও উইথড্র ট্র্যাক করুন" },
  { icon: "📞", title: "ডেডিকেটেড সাপোর্ট", desc: "যেকোনো সমস্যায় কল সেন্টার সাপোর্ট" },
];

const faqs = [
  {
    q: "রিসেলার হতে কি কোন খরচ লাগে?",
    a: "না, সম্পূর্ণ ফ্রি তে রেজিস্ট্রেশন করতে পারবেন। কোন প্রকার ফি বা চার্জ নেই।",
  },
  {
    q: "কমিশন কিভাবে পাবো?",
    a: "আপনার রেফারেল লিংক দিয়ে কেউ অর্ডার করলে ১০% কমিশন আপনার অ্যাকাউন্টে জমা হবে। ডেলিভারি কনফার্ম হলেই টাকা উইথড্র করতে পারবেন।",
  },
  {
    q: "টাকা কিভাবে উইথড্র করব?",
    a: "বিকাশ, নগদ অথবা ব্যাংক অ্যাকাউন্টে যেকোনো সময় উইথড্র রিকুয়েস্ট দিতে পারবেন। ২৪ ঘণ্টার মধ্যে পেমেন্ট প্রসেস হবে।",
  },
  {
    q: "প্রোডাক্ট কিভাবে সেল করব?",
    a: "প্রোডাক্টের ছবি ও ডেসক্রিপশন ডাউনলোড করে আপনার Facebook পেজ, গ্রুপ বা ওয়েবসাইটে পোস্ট করুন। অর্ডার পেলে আমাদের প্ল্যাটফর্মে প্লেস করুন।",
  },
  {
    q: "ডেলিভারি কে করবে?",
    a: "আমরাই ডেলিভারি করব আপনার শপের নামে। আপনাকে স্টক রাখতে বা শিপিং নিয়ে চিন্তা করতে হবে না।",
  },
  {
    q: "রিটার্ন বা ক্যান্সেল হলে কি হবে?",
    a: "রিটার্ন বা ক্যান্সেল হলে কমিশন কাটা যাবে। তবে আমাদের রিটার্ন রেট অত্যন্ত কম কারণ সকল প্রোডাক্ট কোয়ালিটি চেক করা।",
  },
];

export default function ResellerRegister() {
  const { user, refreshRoles } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleRegister = async () => {
    if (!user) {
      toast.error("Please login first");
      return;
    }
    setLoading(true);
    
    // 1. Insert registration record (safe to retry: an existing record is kept as-is)
    const { error } = await supabase.from("reseller_registrations").insert({ user_id: user.id, status: "approved" });
    if (error && !(error.message.includes("duplicate") || error.code === "23505")) {
      toast.error(error.message);
      setLoading(false);
      return;
    }
    
    // 2. Auto-assign reseller role
    const { error: roleError } = await supabase.from("user_roles").insert({ user_id: user.id, role: "reseller" });
    if (roleError && !roleError.message.includes("duplicate") && roleError.code !== "23505") {
      toast.error(roleError.message);
      setLoading(false);
      return;
    }
    
    // 3. Refresh roles in context and redirect to dashboard
    await refreshRoles();
    toast.success("🎉 রেজিস্ট্রেশন সফল! আপনার ড্যাশবোর্ডে যাচ্ছে...");
    setSubmitted(true);
    setLoading(false);
    navigate("/reseller");
  };

  if (!user) {
    return (
      <div className="container py-16 text-center">
        <h1 className="text-2xl font-display font-bold mb-4">রিসেলার হিসেবে যোগ দিন</h1>
        <p className="text-muted-foreground mb-4">রিসেলার হতে প্রথমে লগইন করুন।</p>
        <Link to="/login" className="text-primary hover:underline">লগইন করুন</Link>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="container py-16 text-center">
        <h1 className="text-2xl font-display font-bold mb-4">🎉 রেজিস্ট্রেশন সম্পন্ন!</h1>
        <p className="text-muted-foreground">আপনার আবেদন রিভিউ করা হচ্ছে। অনুমোদিত হলে জানানো হবে।</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="container pt-6">
        <BackButton />
      </div>
      {/* Hero / Registration Card */}
      <section className="container py-8 sm:py-16">
        <div className="max-w-md mx-auto bg-card rounded-xl border border-border p-6 sm:p-8 shadow-card text-center">
          <h1 className="text-xl sm:text-2xl font-display font-bold text-foreground mb-2">
            🎯 রিসেলার হিসেবে যোগ দিন
          </h1>
          <p className="text-sm text-muted-foreground mb-6">
            রেফারেল লিংকের মাধ্যমে প্রতিটি অর্ডারে ১০% কমিশন পান!
          </p>
          <ul className="text-left text-sm space-y-2 mb-6">
            <li className="flex items-start gap-2"><span className="text-primary">✓</span> আপনার ইউনিক রেফারেল লিংক পাবেন</li>
            <li className="flex items-start gap-2"><span className="text-primary">✓</span> প্রতিটি রেফার্ড অর্ডারে ১০% কমিশন</li>
            <li className="flex items-start gap-2"><span className="text-primary">✓</span> রিয়েল-টাইমে আয় ট্র্যাক করুন</li>
            <li className="flex items-start gap-2"><span className="text-primary">✓</span> বিকাশ/নগদে যেকোনো সময় উইথড্র</li>
          </ul>
          <button
            onClick={handleRegister}
            disabled={loading}
            className="w-full px-6 py-3 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {loading ? "সাবমিট হচ্ছে..." : "ফ্রি রেজিস্ট্রেশন করুন"}
          </button>
        </div>
      </section>

      {/* Benefits Grid */}
      <section className="container py-8 sm:py-10">
        <h2 className="text-lg sm:text-2xl font-display font-bold text-foreground text-center mb-6">
          🚀 ড্রপশিপিং এর সুবিধাসমূহ
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {benefits.map((b) => (
            <div key={b.title} className="p-4 rounded-xl bg-card border border-border text-center shadow-card">
              <span className="text-2xl sm:text-3xl block mb-2">{b.icon}</span>
              <h3 className="font-semibold text-xs sm:text-sm text-foreground mb-1">{b.title}</h3>
              <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="container py-8 sm:py-10">
        <h2 className="text-lg sm:text-2xl font-display font-bold text-foreground text-center mb-6">
          📋 কিভাবে কাজ করে?
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 max-w-3xl mx-auto">
          {[
            { step: "১", text: "ফ্রি তে রেজিস্ট্রেশন করুন" },
            { step: "২", text: "প্রোডাক্ট শেয়ার করুন সোশ্যাল মিডিয়ায়" },
            { step: "৩", text: "২০০-৩০০ টাকা প্রফিট রেখে সেল করুন" },
            { step: "৪", text: "অর্ডার প্লেস করুন আমাদের প্ল্যাটফর্মে" },
            { step: "৫", text: "আমরা ডেলিভারি করব আপনার শপের নামে" },
            { step: "৬", text: "ডেলিভারি হলেই প্রফিট পেয়ে যাবেন!" },
          ].map((s) => (
            <div key={s.step} className="flex items-start gap-3 p-4 rounded-xl bg-card border border-border shadow-card">
              <span className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
                {s.step}
              </span>
              <p className="text-sm text-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="container py-8 sm:py-10 max-w-2xl mx-auto">
        <h2 className="text-lg sm:text-2xl font-display font-bold text-foreground text-center mb-6">
          ❓ সচরাচর জিজ্ঞাসা (FAQ)
        </h2>
        <Accordion type="single" collapsible className="space-y-2">
          {faqs.map((faq, i) => (
            <AccordionItem key={i} value={`faq-${i}`} className="bg-card border border-border rounded-xl px-4 overflow-hidden">
              <AccordionTrigger className="text-sm font-medium text-foreground hover:no-underline">
                {faq.q}
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* Bottom CTA */}
      <section className="container py-8 sm:py-10">
        <div className="bg-gradient-primary rounded-xl p-6 sm:p-10 text-center text-primary-foreground">
          <h2 className="text-lg sm:text-2xl font-display font-extrabold mb-2">
            আর দেরি না করে আজই শুরু করুন!
          </h2>
          <p className="text-xs sm:text-sm opacity-90 mb-4">
            সম্পূর্ণ ফ্রি। কোন রিস্ক নেই।
          </p>
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="inline-block px-6 py-3 rounded-lg bg-accent text-accent-foreground font-bold text-sm hover:opacity-90 transition-opacity"
          >
            উপরে গিয়ে রেজিস্ট্রেশন করুন ↑
          </button>
        </div>
      </section>
    </div>
  );
}
