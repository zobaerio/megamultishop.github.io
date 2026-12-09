import { useEffect } from "react";
import SEO from "@/components/seo/SEO";
import HeroBanner from "@/components/home/HeroBanner";
import CategoryGrid from "@/components/home/CategoryGrid";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import { Link, useSearchParams } from "react-router-dom";
import { useNewArrivals } from "@/hooks/useProducts";
import { PRODUCT_COUNT_LABEL } from "@/lib/siteStats";
import { useWishlist } from "@/hooks/useWishlist";
import ProductCard from "@/components/product/ProductCard";
import AllProductsSection from "@/components/home/AllProductsSection";
import FlashSaleCountdown from "@/components/home/FlashSaleCountdown";
import DiscoverySections, { RecentlyViewedRail } from "@/components/home/DiscoverySections";
import BundlesSection from "@/components/home/BundlesSection";
import NewsletterSignup from "@/components/home/NewsletterSignup";
import {
  Truck,
  ShieldCheck,
  RotateCcw,
  Headset,
  Zap,
  Sparkles,
  BadgePercent,
  Image as ImageIcon,
  Phone,
  Tag,
  ArrowRight,
  Store,
} from "lucide-react";

const MARQUEE_ITEMS = [
  "ক্যাশ অন ডেলিভারি সারাদেশে",
  `${PRODUCT_COUNT_LABEL} প্রোডাক্ট এক জায়গায়`,
  "ঢাকায় ডেলিভারি মাত্র ৳১০০",
  "৭ দিনের সহজ রিটার্ন",
  "প্রতিদিন নতুন অফার",
  "রিসেলারদের জন্য ফ্রি রেজিস্ট্রেশন",
];

const Index = () => {
  const { products: newArrivals, loading } = useNewArrivals(6);
  const wishlist = useWishlist();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref) localStorage.setItem("mms_ref", ref);
  }, [searchParams]);

  return (
    <div className="min-h-screen">
      {/* Step 14: home meta. The WebSite/SearchAction + Organization
          schemas live statically in index.html as one @graph (SEO U3),
          so they are not re-emitted here. */}
      <SEO
        title="Mega Multi Shop - Bangladesh's Premier Online Marketplace"
        description="Shop thousands of products at best prices in Bangladesh. Electronics, Fashion, Beauty & more with fast delivery and Cash on Delivery."
        path="/"
      />
      <HeroBanner />

      {/* Promo marquee */}
      <div className="overflow-hidden border-b border-border bg-card py-2.5" aria-hidden>
        <div className="flex w-max animate-marquee gap-8">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, i) => (
            <span key={i} className="flex shrink-0 items-center gap-2 text-xs font-bold text-primary sm:text-sm">
              <Zap className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {item}
            </span>
          ))}
        </div>
      </div>

      <CategoryGrid />

      <RecentlyViewedRail />

      {/* Flash Sale Banner */}
      <div className="container py-4">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-hero p-6 text-center text-white shadow-elevated sm:p-8">
          <div className="absolute inset-0 bg-dots opacity-40" aria-hidden />
          <div className="relative">
            <h2 className="mb-2 font-display text-xl font-extrabold sm:text-3xl">
              ⚡ Flash Sale Live!
            </h2>
            <p className="mb-4 text-sm text-white/85 sm:text-base">আজকের অফার শেষ হতে বাকি:</p>
            <FlashSaleCountdown />
            <Link
              to="/products"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-primary shadow-elevated transition-transform hover:scale-105"
            >
              View All Deals <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <FeaturedProducts />

      {/* New Arrivals */}
      <section className="container py-8">
        <div className="mb-5 flex items-end justify-between gap-3">
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              Fresh In
            </p>
            <h2 className="font-display text-xl font-extrabold text-foreground sm:text-2xl">
              নতুন আসা প্রোডাক্ট
            </h2>
          </div>
          <Link to="/products" className="hidden shrink-0 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold shadow-card transition-all hover:border-primary hover:text-primary sm:inline-flex">
            সব দেখুন <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-2xl border border-border bg-card p-2">
                <div className="aspect-square rounded-xl bg-muted" />
                <div className="mt-2 h-3 w-3/4 rounded bg-muted" />
                <div className="mt-2 h-3 w-1/2 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : newArrivals.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card px-6 py-10 text-center">
            <Store className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
            <p className="font-display text-base font-bold text-foreground">নতুন প্রোডাক্ট আসছে শীঘ্রই</p>
            <p className="mt-1 text-sm text-muted-foreground">
              আমাদের ক্যাটাগরিগুলো ঘুরে দেখুন — {PRODUCT_COUNT_LABEL} প্রোডাক্ট শীঘ্রই যুক্ত হচ্ছে।
            </p>
            <Link to="/products" className="mt-4 inline-block rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-bold text-white shadow-hover">
              ক্যাটাগরি দেখুন
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {newArrivals.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlist.isInWishlist(product.id)}
                onToggleWishlist={() => wishlist.toggleWishlist(product.id)}
              />
            ))}
          </div>
        )}
      </section>

      <DiscoverySections />

      {/* Bundle offers (step 11 — renders nothing when none are active) */}
      <BundlesSection />

      {/* All Products */}
      <AllProductsSection />


      {/* Trust badges */}
      <section className="container py-8">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {[
            { icon: Truck, title: "Fast Delivery", desc: "All over Bangladesh" },
            { icon: ShieldCheck, title: "Secure Payment", desc: "bKash, Nagad & COD" },
            { icon: RotateCcw, title: "Easy Returns", desc: "7-day return policy" },
            { icon: Headset, title: "24/7 Support", desc: "Always here to help" },
          ].map((badge) => (
            <div key={badge.title} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-hover">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-white shadow-hover">
                <badge.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-foreground">{badge.title}</h3>
                <p className="text-xs text-muted-foreground">{badge.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Dropshipping Features */}
      <section className="container py-8 sm:py-10">
        <div className="mb-6 text-center">
          <p className="mb-1 text-xs font-bold uppercase tracking-wider text-primary">Reseller Platform</p>
          <h2 className="font-display text-lg font-extrabold text-foreground sm:text-2xl">
            ড্রপশিপিং ও রিসেলিং প্ল্যাটফর্ম
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-xs text-muted-foreground sm:text-sm">
            কোন পূঁজি বা ইনভেস্টমেন্ট ছাড়াই ঘরে বসে হাজারো প্রোডাক্ট নিয়ে বিজনেস শুরু করুন
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {[
            { icon: BadgePercent, title: "ইনস্ট্যান্ট পেমেন্ট", desc: "ডেলিভারির সাথে সাথে বিকাশ/নগদে টাকা পান" },
            { icon: ShieldCheck, title: "ভেরিফাইড প্রোডাক্ট", desc: "সকল প্রোডাক্ট কোয়ালিটি চেক করা" },
            { icon: Truck, title: "ক্যাশ অন ডেলিভারি", desc: "সারাদেশে COD সুবিধা" },
            { icon: ImageIcon, title: "ছবি দিয়ে সার্চ", desc: "ছবি আপলোড করে প্রোডাক্ট খুঁজুন" },
            { icon: Phone, title: "কল সেন্টার সাপোর্ট", desc: "যেকোনো সমস্যায় সরাসরি কল করুন" },
            { icon: Tag, title: "আপনার ব্র্যান্ডে ডেলিভারি", desc: "আপনার শপের নামে ইনভয়েস ও প্যাকেজিং" },
          ].map((f) => (
            <div key={f.title} className="rounded-2xl border border-border bg-card p-3 text-center shadow-card transition-all hover:-translate-y-0.5 hover:shadow-hover sm:p-4">
              <span className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary sm:h-12 sm:w-12">
                <f.icon className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>
              <h3 className="mb-1 text-xs font-bold text-foreground sm:text-sm">{f.title}</h3>
              <p className="text-[11px] leading-relaxed text-muted-foreground sm:text-xs">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="container py-8 sm:py-10">
        <h2 className="mb-6 text-center font-display text-lg font-extrabold text-foreground sm:text-2xl">
          কিভাবে বিজনেস শুরু করবেন?
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 sm:gap-4">
          {[
            { step: "১", text: "ফ্রি তে রেজিস্ট্রেশন করুন আপনার শপের নাম দিয়ে" },
            { step: "২", text: "প্রোডাক্টের ছবি ও ডেসক্রিপশন ডাউনলোড করুন" },
            { step: "৩", text: "২০০-৩০০ টাকা প্রফিট রেখে সেল করুন" },
            { step: "৪", text: "অর্ডার প্লেস করুন কাস্টমারের নাম ঠিকানা দিয়ে" },
            { step: "৫", text: "আমরা আপনার শপের নামে ডেলিভারি করব" },
            { step: "৬", text: "ডেলিভারি হলেই প্রফিট পেয়ে যাবেন!" },
          ].map((s) => (
            <div key={s.step} className="flex items-start gap-3 rounded-2xl border border-border bg-card p-3 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-hover sm:p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-primary font-bold text-sm text-white shadow-hover">
                {s.step}
              </span>
              <p className="text-sm text-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Newsletter */}
      <NewsletterSignup />

      {/* Reseller CTA */}
      <section className="container py-8 sm:py-10">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-hero p-6 text-center text-white shadow-elevated sm:p-10">
          <div className="absolute inset-0 bg-dots opacity-40" aria-hidden />
          <div className="relative">
            <h2 className="mb-2 font-display text-lg font-extrabold sm:text-3xl">
              আজই রিসেলার হিসেবে যোগ দিন!
            </h2>
            <p className="mx-auto mb-5 max-w-xl text-xs text-white/85 sm:text-base">
              সম্পূর্ণ ফ্রি রেজিস্ট্রেশন। কোন ইনভেস্টমেন্ট নেই, কোন রিস্ক নেই।
            </p>
            <Link
              to="/become-reseller"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-6 py-3 text-sm font-bold text-primary shadow-elevated transition-transform hover:scale-105"
            >
              ফ্রি রেজিস্ট্রেশন করুন <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Index;
