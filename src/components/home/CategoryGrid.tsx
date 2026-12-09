import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, LayoutGrid } from "lucide-react";
import { categories } from "@/data/categories";
import { useAllProducts } from "@/hooks/useProducts";
import { PRODUCT_COUNT_FLOOR } from "@/lib/siteStats";

const TILE_STYLES = [
  "from-orange-500 to-rose-500",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-red-500 to-orange-500",
  "from-orange-400 to-amber-600",
  "from-pink-500 to-rose-500",
  "from-orange-600 to-red-500",
  "from-amber-400 to-orange-500",
  "from-rose-400 to-orange-500",
  "from-orange-500 to-amber-500",
  "from-red-400 to-rose-600",
  "from-orange-400 to-red-500",
  "from-amber-500 to-rose-500",
];

export default function CategoryGrid() {
  // Live counts from the real catalogue (falls back to the static counts
  // until products load) — never show a number the shop doesn't have.
  const { products } = useAllProducts();
  const liveReady = products.length > 0;
  const countFor = (slug: string, subs?: { slug: string }[]) => {
    if (!liveReady) return undefined;
    const slugs = new Set([slug, ...(subs || []).map((s) => s.slug)]);
    return products.reduce((n, p) => (slugs.has(p.category) ? n + 1 : n), 0);
  };
  const totalLive = liveReady ? products.length : undefined;
  // Real product photos per category slug (up to 3 candidates each) — used
  // to make each card a photo-led tile. Derived only from products already
  // loaded above. If a candidate photo fails to load, the next one is tried
  // (see failedImgs) so a dead image never leaves a broken tile.
  const [failedImgs, setFailedImgs] = useState<ReadonlySet<string>>(new Set());
  const imagesBySlug = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const p of products) {
      const img = p.images?.[0];
      if (!img) continue;
      const arr = m.get(p.category) || [];
      if (arr.length < 3 && !arr.includes(img)) {
        arr.push(img);
        m.set(p.category, arr);
      }
    }
    return m;
  }, [products]);
  const imageFor = (slug: string, subs?: { slug: string }[]) => {
    for (const s of [slug, ...(subs || []).map((x) => x.slug)]) {
      for (const img of imagesBySlug.get(s) || []) {
        if (!failedImgs.has(img)) return img;
      }
    }
    return undefined;
  };
  // Fallback while loading: the shared conservative floor from siteStats
  // (never the 9,625 ShopBase catalogue size — the shop doesn't hold those).
  const totalStatic = PRODUCT_COUNT_FLOOR;

  return (
    <section className="container py-8 sm:py-10">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <LayoutGrid className="h-3.5 w-3.5" />
            Shop by Category
          </p>
          <h2 className="font-display text-xl font-extrabold text-foreground sm:text-2xl">
            আপনার পছন্দের ক্যাটাগরি
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            ১৩টি ক্যাটাগরি • ১০৭টি সাব-ক্যাটাগরি • {(totalLive ?? totalStatic).toLocaleString("bn-BD")}টি প্রোডাক্ট
          </p>
        </div>
        <Link
          to="/products"
          className="hidden shrink-0 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-card transition-all hover:border-primary hover:text-primary sm:inline-flex"
        >
          সব দেখুন
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {categories.map((cat, i) => {
          const img = imageFor(cat.slug, cat.subcategories);
          const countText = (
            <>
              {(countFor(cat.slug, cat.subcategories) ?? cat.productCount).toLocaleString("bn-BD")}টি প্রোডাক্ট
              {cat.subcategories?.length ? ` • ${cat.subcategories.length.toLocaleString("bn-BD")}টি সাব-ক্যাটাগরি` : ""}
            </>
          );
          return (
            <Link
              key={cat.id}
              to={`/products?category=${cat.slug}`}
              className="group relative overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-hover"
            >
              {img ? (
                <>
                  {/* Photo-led tile: real product photo with readable overlay */}
                  <div className="relative h-36 overflow-hidden sm:h-32">
                    <img
                      src={img}
                      alt={cat.name}
                      loading="lazy"
                      onError={() =>
                        setFailedImgs((prev) => {
                          const next = new Set(prev);
                          next.add(img);
                          return next;
                        })
                      }
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent"
                      aria-hidden
                    />
                    <span className="absolute left-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-base shadow backdrop-blur">
                      {cat.icon}
                    </span>
                    <h3 className="absolute bottom-2.5 left-3 right-3 font-display text-[15px] font-bold leading-snug text-white drop-shadow sm:text-base">
                      {cat.name}
                    </h3>
                  </div>
                  <div className="flex items-center justify-between gap-2 p-3 sm:p-4">
                    <p className="text-[13px] leading-snug text-muted-foreground">{countText}</p>
                    <span className="hidden shrink-0 items-center gap-1 text-xs font-bold text-primary opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100 sm:inline-flex">
                      শপ করুন <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </>
              ) : (
                /* No product photo yet (e.g. empty group) — gradient tile fallback */
                <div className="relative p-4 sm:p-5">
                  <div
                    className={`absolute -right-6 -top-6 h-20 w-20 rounded-full bg-gradient-to-br ${TILE_STYLES[i % TILE_STYLES.length]} opacity-10 transition-opacity group-hover:opacity-20`}
                    aria-hidden
                  />
                  <span
                    className={`mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${TILE_STYLES[i % TILE_STYLES.length]} text-2xl text-white shadow-hover transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 sm:h-14 sm:w-14 sm:text-3xl`}
                  >
                    {cat.icon}
                  </span>
                  <h3 className="font-display text-[15px] font-bold leading-snug text-foreground transition-colors group-hover:text-primary sm:text-base">
                    {cat.name}
                  </h3>
                  <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{countText}</p>
                  <span className="mt-3 hidden items-center gap-1 text-xs font-bold text-primary opacity-0 transition-opacity group-hover:opacity-100 sm:inline-flex">
                    শপ করুন <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              )}
            </Link>
          );
        })}

        {/* "View all" tile fills the 14th slot on large screens */}
        <Link
          to="/products"
          className="group relative hidden flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-primary p-5 text-center text-white shadow-hover transition-all duration-300 hover:-translate-y-1 lg:flex"
        >
          <span className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 text-2xl backdrop-blur transition-transform group-hover:scale-110">
            🛍️
          </span>
          <span className="font-display text-base font-bold">সব প্রোডাক্ট দেখুন</span>
          <span className="mt-1 text-xs text-white/85">{(totalLive ?? totalStatic).toLocaleString("bn-BD")}টি প্রোডাক্ট এক জায়গায়</span>
          <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-primary">
            View All <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </div>

      <Link
        to="/products"
        className="mt-4 flex items-center justify-center gap-1 rounded-xl bg-gradient-primary px-4 py-3 text-sm font-bold text-white shadow-hover sm:hidden"
      >
        সব প্রোডাক্ট দেখুন <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}
