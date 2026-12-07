import { useEffect } from "react";
import HeroBanner from "@/components/home/HeroBanner";
import CategoryGrid from "@/components/home/CategoryGrid";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import { Link, useSearchParams } from "react-router-dom";
import { useNewArrivals } from "@/hooks/useProducts";
import { useWishlist } from "@/hooks/useWishlist";
import ProductCard from "@/components/product/ProductCard";
import AllProductsSection from "@/components/home/AllProductsSection";
import FlashSaleCountdown from "@/components/home/FlashSaleCountdown";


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
      <HeroBanner />
      <CategoryGrid />

      {/* Flash Sale Banner */}
      <div className="container py-4">
        <div className="bg-gradient-primary rounded-xl p-5 sm:p-8 text-primary-foreground text-center">
          <h2 className="text-xl sm:text-3xl font-display font-extrabold mb-2">⚡ Flash Sale Live!</h2>
          <p className="text-sm sm:text-base opacity-90 mb-3">আজকের অফার শেষ হতে বাকি:</p>
          <FlashSaleCountdown />
          <Link
            to="/products"
            className="inline-block px-5 py-2.5 rounded-lg bg-accent text-accent-foreground font-bold text-sm hover:opacity-90 transition-opacity"
          >
            View All Deals
          </Link>
        </div>
      </div>

      <FeaturedProducts />

      {/* New Arrivals */}
      <section className="container py-8">
        <h2 className="text-xl sm:text-2xl font-display font-bold text-foreground mb-5">
          🆕 New Arrivals
        </h2>
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-card rounded-xl border border-border p-2 space-y-2 animate-pulse">
                <div className="aspect-square rounded-lg bg-muted" />
                <div className="h-3 bg-muted rounded w-3/4" />
                <div className="h-3 bg-muted rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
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

      {/* All Products */}
      <AllProductsSection />


      {/* Trust badges */}
      <section className="container py-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { icon: "🚚", title: "Fast Delivery", desc: "All over Bangladesh" },
            { icon: "🔒", title: "Secure Payment", desc: "bKash, Nagad & COD" },
            { icon: "↩️", title: "Easy Returns", desc: "7-day return policy" },
            { icon: "💬", title: "24/7 Support", desc: "Always here to help" },
          ].map((badge) => (
            <div key={badge.title} className="flex items-center gap-3 p-4 rounded-xl bg-card border border-border shadow-card">
              <span className="text-2xl">{badge.icon}</span>
              <div>
                <h3 className="font-semibold text-sm text-foreground">{badge.title}</h3>
                <p className="text-xs text-muted-foreground">{badge.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Dropshipping Features */}
      <section className="container py-8 sm:py-10">
        <div className="text-center mb-6">
          <h2 className="text-lg sm:text-2xl font-display font-bold text-foreground mb-2">
            🚀 ড্রপশিপিং ও রিসেলিং প্ল্যাটফর্ম
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground max-w-2xl mx-auto">
            কোন পূঁজি বা ইনভেস্টমেন্ট ছাড়াই ঘরে বসে হাজারো প্রোডাক্ট নিয়ে বিজনেস শুরু করুন
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {[
            { icon: "💸", title: "ইনস্ট্যান্ট পেমেন্ট", desc: "ডেলিভারির সাথে সাথে বিকাশ/নগদে টাকা পান" },
            { icon: "✅", title: "ভেরিফাইড প্রোডাক্ট", desc: "সকল প্রোডাক্ট কোয়ালিটি চেক করা" },
            { icon: "📦", title: "ক্যাশ অন ডেলিভারি", desc: "সারাদেশে COD সুবিধা" },
            { icon: "📸", title: "ছবি দিয়ে সার্চ", desc: "ছবি আপলোড করে প্রোডাক্ট খুঁজুন" },
            { icon: "📞", title: "কল সেন্টার সাপোর্ট", desc: "যেকোনো সমস্যায় সরাসরি কল করুন" },
            { icon: "🏷️", title: "আপনার ব্র্যান্ডে ডেলিভারি", desc: "আপনার শপের নামে ইনভয়েস ও প্যাকেজিং" },
          ].map((f) => (
            <div key={f.title} className="p-3 sm:p-4 rounded-xl bg-card border border-border text-center shadow-card">
              <span className="text-2xl sm:text-3xl block mb-2">{f.icon}</span>
              <h3 className="font-semibold text-xs sm:text-sm text-foreground mb-1">{f.title}</h3>
              <p className="text-[11px] sm:text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="container py-8 sm:py-10">
        <h2 className="text-lg sm:text-2xl font-display font-bold text-foreground text-center mb-6">
          📋 কিভাবে বিজনেস শুরু করবেন?
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          {[
            { step: "১", text: "ফ্রি তে রেজিস্ট্রেশন করুন আপনার শপের নাম দিয়ে" },
            { step: "২", text: "প্রোডাক্টের ছবি ও ডেসক্রিপশন ডাউনলোড করুন" },
            { step: "৩", text: "২০০-৩০০ টাকা প্রফিট রেখে সেল করুন" },
            { step: "৪", text: "অর্ডার প্লেস করুন কাস্টমারের নাম ঠিকানা দিয়ে" },
            { step: "৫", text: "আমরা আপনার শপের নামে ডেলিভারি করব" },
            { step: "৬", text: "ডেলিভারি হলেই প্রফিট পেয়ে যাবেন!" },
          ].map((s) => (
            <div key={s.step} className="flex items-start gap-3 p-3 sm:p-4 rounded-xl bg-card border border-border shadow-card">
              <span className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
                {s.step}
              </span>
              <p className="text-sm text-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Reseller CTA */}
      <section className="container py-8 sm:py-10">
        <div className="bg-gradient-primary rounded-xl p-5 sm:p-10 text-center text-primary-foreground">
          <h2 className="text-lg sm:text-3xl font-display font-extrabold mb-2">
            🎯 আজই রিসেলার হিসেবে যোগ দিন!
          </h2>
          <p className="text-xs sm:text-base opacity-90 mb-4 max-w-xl mx-auto">
            সম্পূর্ণ ফ্রি রেজিস্ট্রেশন। কোন ইনভেস্টমেন্ট নেই, কোন রিস্ক নেই।
          </p>
          <Link
            to="/become-reseller"
            className="inline-block px-5 py-2.5 sm:px-6 sm:py-3 rounded-lg bg-accent text-accent-foreground font-bold text-sm hover:opacity-90 transition-opacity"
          >
            ফ্রি রেজিস্ট্রেশন করুন →
          </Link>
        </div>
      </section>
    </div>
  );
};

export default Index;
