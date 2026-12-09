import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, Truck, ShieldCheck, BadgePercent, ArrowRight, Sparkles, Package } from "lucide-react";
import heroBanner from "@/assets/hero-banner.jpg";
import { categories } from "@/data/categories";
import { PRODUCT_COUNT_LABEL } from "@/lib/siteStats";

const HERO_CHIPS = categories.slice(0, 8);

export default function HeroBanner() {
  const [q, setQ] = useState("");
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = q.trim();
    if (query) navigate(`/products?search=${encodeURIComponent(query)}`);
  };

  return (
    <section className="relative overflow-hidden bg-gradient-hero">
      {/* Decorative layers */}
      <div className="absolute inset-0 bg-dots opacity-40" aria-hidden />
      <div className="absolute -top-24 -right-24 h-96 w-96 rounded-full bg-accent/30 blur-3xl" aria-hidden />
      <div className="absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-secondary/40 blur-3xl" aria-hidden />

      <div className="relative container py-6 sm:py-14 lg:py-16">
        <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-8">
          {/* Copy */}
          <div className="animate-fade-in-up">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white ring-1 ring-white/30 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" />
              বাংলাদেশের নিজস্ব মার্কেটপ্লেস
            </span>
            <h1 className="mt-3 text-[1.7rem] font-extrabold leading-[1.2] text-white sm:mt-4 sm:text-5xl sm:leading-[1.15] lg:text-[3.4rem]">
              সবকিছু এক জায়গায়,
              <br />
              <span className="text-amber-300">সেরা দামে।</span>
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
              {PRODUCT_COUNT_LABEL} প্রোডাক্ট — মেয়েদের ও ছেলেদের পোশাক, উইন্টার কালেকশন, ব্যাগ, হোম
              ডেকোরসহ সবকিছু। ক্যাশ অন ডেলিভারি, সারাদেশে দ্রুত ডেলিভারি।
            </p>

            {/* Hero search */}
            <form onSubmit={handleSearch} className="mt-4 flex max-w-xl items-center rounded-2xl bg-white p-1.5 shadow-elevated sm:mt-6">
              <Search className="ml-2 h-5 w-5 shrink-0 text-muted-foreground" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="কী খুঁজছেন? যেমন: হুডি, শাড়ি, ব্যাগ..."
                className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-gradient-primary px-4 py-2.5 text-sm font-bold text-white shadow-hover transition-opacity hover:opacity-90 sm:px-5"
              >
                খুঁজুন
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-3 sm:mt-5">
              <Link
                to="/products"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-3 text-sm font-bold text-primary shadow-elevated transition-transform hover:-translate-y-0.5"
              >
                এখনই শপ করুন
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/become-reseller"
                className="inline-flex items-center gap-1.5 rounded-xl bg-black/20 px-5 py-3 text-sm font-bold text-white ring-1 ring-white/40 backdrop-blur transition-colors hover:bg-black/30"
              >
                রিসেলার হোন — ফ্রি
              </Link>
            </div>

            {/* Trust stats */}
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-white sm:mt-7">
              {[
                { icon: Package, label: `${PRODUCT_COUNT_LABEL} প্রোডাক্ট` },
                { icon: Truck, label: "সারাদেশে ডেলিভারি" },
                { icon: ShieldCheck, label: "ক্যাশ অন ডেলিভারি" },
              ].map((s) => (
                <span key={s.label} className="flex items-center gap-1.5 text-xs font-semibold sm:text-sm">
                  <s.icon className="h-4 w-4 text-amber-300" />
                  {s.label}
                </span>
              ))}
            </div>
          </div>

          {/* Visual */}
          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="relative overflow-hidden rounded-[2rem] border-4 border-white/40 shadow-elevated">
              <img
                src={heroBanner}
                alt="Mega Multi Shop — সেরা অফার"
                className="h-52 w-full object-cover sm:h-80 lg:h-[26rem]"
                loading="eager"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3">
                <div className="text-white">
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">Mega Deals</p>
                  <p className="font-display text-lg font-extrabold leading-tight sm:text-2xl">
                    Up to 60% Off
                  </p>
                </div>
                <Link
                  to="/products"
                  className="shrink-0 rounded-full bg-white px-4 py-2 text-xs font-bold text-primary shadow-elevated transition-transform hover:scale-105"
                >
                  সব ডিল দেখুন →
                </Link>
              </div>
            </div>

            {/* Floating badges */}
            <div className="absolute left-3 top-3 flex animate-float items-center gap-2 rounded-2xl bg-white px-3 py-2 shadow-elevated sm:-left-6 sm:top-6">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-primary text-white">
                <BadgePercent className="h-4 w-4" />
              </span>
              <span className="text-xs font-bold leading-tight text-foreground">
                প্রতিদিন নতুন অফার
                <span className="block font-medium text-muted-foreground">সেরা দামে কিনুন</span>
              </span>
            </div>
            <div className="absolute bottom-3 right-3 flex animate-float-slow items-center gap-2 rounded-2xl bg-white px-3 py-2 shadow-elevated sm:-bottom-4 sm:right-4">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500 text-white">
                <Truck className="h-4 w-4" />
              </span>
              <span className="text-xs font-bold leading-tight text-foreground">
                ২–৫ দিনে ডেলিভারি
                <span className="block font-medium text-muted-foreground">ঢাকা ৳১০০ • বাইরে ৳১৫০</span>
              </span>
            </div>
          </div>
        </div>

        {/* Quick category chips */}
        <div className="mt-6 flex gap-2 overflow-x-auto pb-1 scrollbar-hide sm:mt-10 lg:mt-12">
          {HERO_CHIPS.map((cat) => (
            <Link
              key={cat.id}
              to={`/products?category=${cat.slug}`}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-white/25 backdrop-blur transition-colors hover:bg-white hover:text-primary sm:text-sm"
            >
              <span>{cat.icon}</span>
              {cat.name}
            </Link>
          ))}
          <Link
            to="/products"
            className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-primary shadow-elevated transition-transform hover:scale-105 sm:text-sm"
          >
            সব ক্যাটাগরি →
          </Link>
        </div>
      </div>
    </section>
  );
}
