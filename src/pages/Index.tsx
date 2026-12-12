import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import SEO from "@/components/seo/SEO";
import HeroBanner from "@/components/home/HeroBanner";
import TrustStrip from "@/components/home/TrustStrip";
import CategoryGrid from "@/components/home/CategoryGrid";
import { PopularRail, DealsRail, RecentlyViewedRail } from "@/components/home/DiscoverySections";
import PromoBanners from "@/components/home/PromoBanners";
import BundlesSection from "@/components/home/BundlesSection";
import NewsletterSignup from "@/components/home/NewsletterSignup";

/**
 * Homepage (2026-12-12 premium redesign): hero → trust strip →
 * circular categories → popular products → promo banners → deals →
 * recently viewed (when present) → bundles (when active) →
 * newsletter. Curated and airy; every section uses real catalogue data.
 */
const Index = () => {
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
      <TrustStrip />
      <CategoryGrid />
      <PopularRail />
      <PromoBanners />
      <DealsRail />
      <RecentlyViewedRail />
      {/* Bundle offers (step 11 — renders nothing when none are active) */}
      <BundlesSection />
      <NewsletterSignup />
    </div>
  );
};

export default Index;
