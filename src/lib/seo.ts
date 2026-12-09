import { categories } from "@/data/categories";

/**
 * Step 14 (SEO pack): shared site constants + JSON-LD builders.
 * Every value emitted here comes from real page/product data — no
 * placeholder ratings, counts or names are ever invented.
 */

export const SITE_URL = "https://megamultishop.vercel.app";
export const SITE_NAME = "Mega Multi Shop";

export interface Crumb {
  name: string;
  /** App-relative path, e.g. "/products?category=solid-hoodie". */
  path: string;
}

/** schema.org BreadcrumbList from an ordered list of crumbs. */
export function breadcrumbJsonLd(crumbs: Crumb[]): Record<string, any> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.path}`,
    })),
  };
}

export interface CategoryTrailEntry {
  name: string;
  slug: string;
}

/**
 * Resolve a products.category slug to its breadcrumb trail inside the
 * static category tree: [group] for a top-level group slug,
 * [group, subcategory] for a subcategory slug, [] when unknown.
 */
export function findCategoryTrail(slug: string): CategoryTrailEntry[] {
  if (!slug) return [];
  for (const group of categories) {
    if (group.slug === slug) return [{ name: group.name, slug: group.slug }];
    const sub = group.subcategories?.find((s) => s.slug === slug);
    if (sub) {
      return [
        { name: group.name, slug: group.slug },
        { name: sub.name, slug: sub.slug },
      ];
    }
  }
  return [];
}

/** Display name for a category slug (group or subcategory), or null. */
export function categoryDisplayName(slug: string): string | null {
  const trail = findCategoryTrail(slug);
  return trail.length ? trail[trail.length - 1].name : null;
}
