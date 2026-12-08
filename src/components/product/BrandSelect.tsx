import { useBrands } from "@/lib/brands";

interface BrandSelectProps {
  /** Currently selected brand id ("" / null = no brand). */
  value: string | null;
  /**
   * Called with the brand id AND its name, so forms can write both
   * products.brand_id and the legacy products.brand text column.
   */
  onChange: (brandId: string | null, brandName: string | null) => void;
  label?: string;
  className?: string;
}

/**
 * Shared brand dropdown for product forms (admin ProductsTab and the
 * reseller product form). Lists ALL brands, including inactive ones —
 * an already-assigned brand must stay visible/selectable in a form even
 * after it is deactivated. Renders nothing but the empty option while
 * the brands table is unavailable (pre-migration), so forms keep working.
 */
export default function BrandSelect({
  value,
  onChange,
  label = "ব্র্যান্ড (Brand)",
  className,
}: BrandSelectProps) {
  const { data: brands = [] } = useBrands(false);

  return (
    <div className={className}>
      <label className="block text-xs font-medium text-muted-foreground mb-1">{label}</label>
      <select
        value={value || ""}
        onChange={(e) => {
          const id = e.target.value || null;
          const brand = id ? brands.find((b) => b.id === id) : undefined;
          onChange(id, brand ? brand.name : null);
        }}
        className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
      >
        <option value="">— কোনো ব্র্যান্ড নেই —</option>
        {brands.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
            {b.isActive ? "" : " (নিষ্ক্রিয়)"}
          </option>
        ))}
        {/* Keep an assigned brand visible even if it is not in the list
            (e.g. list failed to load) so saving the form can't drop it. */}
        {value && !brands.some((b) => b.id === value) && (
          <option value={value}>বর্তমান ব্র্যান্ড</option>
        )}
      </select>
    </div>
  );
}
