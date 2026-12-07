import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { List, type RowComponentProps } from "react-window";
import { Search, X, PackageSearch, ArrowUpDown } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import { categories } from "@/data/categories";
import { useAllProducts } from "@/hooks/useProducts";
import { useWishlist } from "@/hooks/useWishlist";
import BackButton from "@/components/ui/BackButton";
import SEO from "@/components/seo/SEO";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { Product } from "@/types";

function ProductSkeleton() {
  return (
    <div className="bg-card rounded-xl border border-border p-2 space-y-2 animate-pulse">
      <div className="aspect-square rounded-lg bg-muted" />
      <div className="h-3 bg-muted rounded w-3/4" />
      <div className="h-3 bg-muted rounded w-1/2" />
      <div className="h-4 bg-muted rounded w-1/3" />
    </div>
  );
}

const GAP = 12; // matches Tailwind gap-3

function getColumnsForWidth(w: number) {
  if (w >= 1024) return 4; // lg
  if (w >= 640) return 3; // sm
  return 3; // mobile: 3 per row
}

type RowProps = {
  items: Product[];
  columns: number;
  cellWidth: number;
  isWishlisted: (id: string) => boolean;
  onToggleWishlist: (id: string) => void;
};

function ProductRow({ index, style, items, columns, cellWidth, isWishlisted, onToggleWishlist }: RowComponentProps<RowProps>) {
  const start = index * columns;
  const rowItems = items.slice(start, start + columns);
  return (
    <div style={style} className="flex" >
      <div className="flex gap-3 px-0" style={{ paddingBottom: GAP }}>
        {rowItems.map((p) => (
          <div key={p.id} style={{ width: cellWidth }}>
            <ProductCard
              product={p}
              isWishlisted={isWishlisted(p.id)}
              onToggleWishlist={() => onToggleWishlist(p.id)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("search") || "";
  const category = searchParams.get("category") || "";
  const { products, loading } = useAllProducts();
  const wishlist = useWishlist();

  // Local input mirrors URL; debounced into `debouncedSearch` for filtering
  const [searchInput, setSearchInput] = useState(search);
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [isTyping, setIsTyping] = useState(false);
  type SortKey = "newest" | "price-asc" | "price-desc" | "discount" | "popular";
  const [sort, setSort] = useState<SortKey>("newest");
  const sortOptions: { value: SortKey; label: string }[] = [
    { value: "newest", label: "Newest first" },
    { value: "price-asc", label: "Price: Low to High" },
    { value: "price-desc", label: "Price: High to Low" },
    { value: "discount", label: "Biggest Discount" },
    { value: "popular", label: "Most Popular" },
  ];

  // Sync when URL changes externally (e.g. nav from header)
  useEffect(() => {
    setSearchInput(search);
    setDebouncedSearch(search);
  }, [search]);

  // Debounce input -> debouncedSearch + URL sync
  useEffect(() => {
    if (searchInput === debouncedSearch) return;
    setIsTyping(true);
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      const next = new URLSearchParams(searchParams);
      if (searchInput.trim()) next.set("search", searchInput.trim());
      else next.delete("search");
      setSearchParams(next, { replace: true });
      setIsTyping(false);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const PAGE_SIZE = 5000; // show all products (react-window virtualizes rows for perf)
  const initialShow = (() => {
    const raw = parseInt(searchParams.get("show") || "", 10);
    return Number.isFinite(raw) && raw > 0 ? Math.min(raw, 5000) : PAGE_SIZE;
  })();
  const [visibleCount, setVisibleCount] = useState(initialShow);
  const didInitRef = useRef(false);

  const filteredProducts = useMemo(() => {
    let result = products;
    const q = debouncedSearch.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)
      );
    }
    if (category) {
      // A top-level category also matches products filed under its sub-categories
      const cat = categories.find((c) => c.slug === category);
      const slugs = cat?.subcategories?.length
        ? [category, ...cat.subcategories.map((s) => s.slug)]
        : [category];
      result = result.filter((p) => slugs.includes(p.category));
    }
    const priceOf = (p: Product) => p.discountPrice ?? p.price;
    const discountPct = (p: Product) =>
      p.discountPrice ? (p.price - p.discountPrice) / p.price : 0;
    const sorted = [...result];
    switch (sort) {
      case "price-asc":
        sorted.sort((a, b) => priceOf(a) - priceOf(b));
        break;
      case "price-desc":
        sorted.sort((a, b) => priceOf(b) - priceOf(a));
        break;
      case "discount":
        sorted.sort((a, b) => discountPct(b) - discountPct(a));
        break;
      case "popular":
        sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
        break;
      default:
        sorted.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
    }
    return sorted;
  }, [products, debouncedSearch, category, sort]);

  // Reset paging when filters/search change (skip first run so URL `show` is honored)
  useEffect(() => {
    if (!didInitRef.current) {
      didInitRef.current = true;
      return;
    }
    setVisibleCount(PAGE_SIZE);
  }, [debouncedSearch, category]);

  // Persist visibleCount to URL (?show=) so back/refresh restores position
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (visibleCount > PAGE_SIZE) {
      next.set("show", String(visibleCount));
    } else {
      next.delete("show");
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleCount]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );
  const hasMore = visibleCount < filteredProducts.length;

  // Infinite scroll sentinel
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!hasMore || !sentinelRef.current) return;
    const el = sentinelRef.current;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((c) => Math.min(c + PAGE_SIZE, filteredProducts.length));
        }
      },
      { rootMargin: "600px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, filteredProducts.length]);

  // Track grid container width for responsive virtualization
  const gridWrapperRef = useRef<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState(0);

  useEffect(() => {
    if (!gridWrapperRef.current) return;
    const el = gridWrapperRef.current;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setGridWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, filteredProducts.length]);

  const columns = gridWidth > 0 ? getColumnsForWidth(gridWidth) : 2;
  const cellWidth = gridWidth > 0 ? (gridWidth - GAP * (columns - 1)) / columns : 0;
  // Card aspect: square image + ~150px text/price block + 16px padding
  const rowHeight = cellWidth > 0 ? Math.round(cellWidth + 150) + GAP : 360;
  const rowCount = Math.ceil(visibleProducts.length / columns);

  const title = search
    ? `Search: "${search}"`
    : category
    ? categories.find((c) => c.slug === category)?.name || category
    : "All Products";

  const seoTitle = search
    ? `Search results for "${search}"`
    : category
    ? `${categories.find((c) => c.slug === category)?.name || category} — Shop online`
    : "All Products — Shop online in Bangladesh";
  const seoDesc = search
    ? `Search results for "${search}" at Mega Multi Shop. Browse ${filteredProducts.length} matching products with Cash on Delivery across Bangladesh.`
    : category
    ? `Shop ${categories.find((c) => c.slug === category)?.name || category} online at best prices in Bangladesh. ${filteredProducts.length} products with fast delivery and Cash on Delivery.`
    : "Shop thousands of products at best prices in Bangladesh. Electronics, Fashion, Beauty & more with fast delivery and Cash on Delivery.";
  const seoPath = search
    ? `/products?search=${encodeURIComponent(search)}`
    : category
    ? `/products?category=${category}`
    : "/products";

  return (
    <div className="container py-6">
      <SEO
        title={seoTitle}
        description={seoDesc}
        path={seoPath}
        noindex={!!search}
      />
      <BackButton />
      <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/" className="hover:text-primary">Home</Link>
        <span>/</span>
        <span className="text-foreground">{title}</span>
      </div>

      {/* Page header */}
      <div className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-hero px-5 py-6 text-white shadow-elevated sm:px-7">
        <div className="absolute inset-0 bg-dots opacity-40" aria-hidden />
        <div className="relative">
          <h1 className="font-display text-xl font-extrabold sm:text-2xl">{title}</h1>
          <p className="mt-1 text-xs text-white/85 sm:text-sm">
            {loading
              ? "প্রোডাক্ট লোড হচ্ছে..."
              : `${filteredProducts.length.toLocaleString("en-IN")}টি প্রোডাক্ট • সেরা দামে, ক্যাশ অন ডেলিভারি`}
          </p>
        </div>
      </div>

      {/* Mobile: compact category chips instead of a tall sidebar */}
      <div className="lg:hidden -mx-4 px-4 mb-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Link
            to="/products"
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${
              !category
                ? "bg-primary text-primary-foreground border-transparent"
                : "bg-card text-foreground border-border"
            }`}
          >
            All Products
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/products?category=${cat.slug}`}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${
                category === cat.slug
                  ? "bg-primary text-primary-foreground border-transparent"
                  : "bg-card text-foreground border-border"
              }`}
            >
              <span className="mr-1">{cat.icon}</span>
              {cat.name}
            </Link>
          ))}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        <aside className="hidden lg:block lg:w-56 flex-shrink-0">

          <div className="rounded-2xl border border-border bg-card p-4 shadow-card sticky top-36">
            <h3 className="font-display font-bold text-foreground mb-3">Categories</h3>
            <ul className="space-y-1">
              <li>
                <Link
                  to="/products"
                  className={`block px-3 py-2 rounded text-sm transition-colors ${
                    !category ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                  }`}
                >
                  All Products
                </Link>
              </li>
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Collapsible>
                    <div className="space-y-1">
                      <Link
                        to={`/products?category=${cat.slug}`}
                        className={`block px-3 py-2 rounded text-sm transition-colors ${
                          category === cat.slug ? "bg-primary text-primary-foreground" : "hover:bg-muted"
                        }`}
                      >
                        {cat.icon} {cat.name}
                      </Link>
                      {cat.subcategories && cat.subcategories.length > 0 && (
                        <CollapsibleTrigger className="w-full text-left">
                          <div className="ml-2 px-3 py-1 rounded text-xs text-muted-foreground hover:text-foreground transition-colors">
                            + Show subcategories
                          </div>
                        </CollapsibleTrigger>
                      )}
                      {cat.subcategories && (
                        <CollapsibleContent>
                          <div className="ml-6 space-y-1">
                            {cat.subcategories.map((subcat) => (
                              <Link
                                key={subcat.id}
                                to={`/products?category=${subcat.slug}`}
                                className={`block px-3 py-2 rounded text-xs transition-colors ${
                                  category === subcat.slug ? "bg-primary/80 text-primary-foreground" : "hover:bg-muted text-muted-foreground"
                                }`}
                              >
                                {subcat.name}
                              </Link>
                            ))}
                          </div>
                        </CollapsibleContent>
                      )}
                    </div>
                  </Collapsible>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <div className="flex-1 min-w-0">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-muted-foreground sm:text-sm">
              {loading ? "Loading..." : isTyping ? "Searching..." : `${filteredProducts.length} products found`}
            </span>
            <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground sm:text-sm">
              <ArrowUpDown className="h-4 w-4 text-primary" />
              Sort by
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="rounded-full border-2 border-primary/25 bg-card px-3 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none sm:text-sm"
              >
                {sortOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* In-page search (especially handy on mobile) */}
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Search products in this list..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-9 py-2.5 text-sm rounded-lg border-2 border-primary/20 bg-background text-foreground focus:outline-none focus:border-primary transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-muted text-muted-foreground"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {loading || (isTyping && filteredProducts.length === 0) ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <ProductSkeleton key={i} />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-card px-4 py-16 text-center shadow-card">
              <PackageSearch className="w-12 h-12 mx-auto mb-3 text-muted-foreground/60" />
              <p className="text-base sm:text-lg font-medium text-foreground">No products found</p>
              <p className="text-sm text-muted-foreground mt-1">
                {debouncedSearch ? `No matches for "${debouncedSearch}"` : "Try a different category or search."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                {debouncedSearch && (
                  <button
                    onClick={() => setSearchInput("")}
                    className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-muted transition-colors"
                  >
                    Clear search
                  </button>
                )}
                <Link to="/products" className="px-4 py-2 text-sm rounded-lg bg-gradient-primary text-primary-foreground">
                  View all products
                </Link>
              </div>
            </div>
          ) : (
            <div>
              <div ref={gridWrapperRef}>
                {cellWidth > 0 && (
                  <List
                    rowComponent={ProductRow}
                    rowCount={rowCount}
                    rowHeight={rowHeight}
                    defaultHeight={Math.min(rowCount * rowHeight, 900)}
                    overscanCount={2}
                    rowProps={{
                      items: visibleProducts,
                      columns,
                      cellWidth,
                      isWishlisted: (id: string) => wishlist.isInWishlist(id),
                      onToggleWishlist: (id: string) => wishlist.toggleWishlist(id),
                    }}
                    style={{ height: Math.min(rowCount * rowHeight, 900), width: "100%" }}
                  />
                )}
              </div>

              {hasMore ? (
                <>
                  <div ref={sentinelRef} aria-hidden className="h-1" />
                  <div className="flex justify-center mt-4">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((c) => Math.min(c + PAGE_SIZE, filteredProducts.length))
                      }
                      className="px-4 py-2 text-sm rounded-lg border border-border hover:bg-muted transition-colors"
                    >
                      Load more ({filteredProducts.length - visibleCount} left)
                    </button>
                  </div>
                </>
              ) : filteredProducts.length > PAGE_SIZE ? (
                <div className="text-center text-xs text-muted-foreground mt-4">
                  Showing all {filteredProducts.length} products
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
