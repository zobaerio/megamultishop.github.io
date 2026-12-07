// Pure helpers for TrackOrder autocomplete — kept framework-free for easy testing.

export const MIN_SEARCH_CHARS = 3;
export const SUGGESTION_LIMIT = 5;
export const DEBOUNCE_MS = 250;

export type Suggestion = {
  type: "order" | "product";
  label: string;
  sub?: string;
  value: string;
  slug?: string;
};

export const isTrackingPattern = (s: string) => /^mms-/i.test(s.trim());

export const shouldQuery = (term: string) =>
  term.trim().length >= MIN_SEARCH_CHARS;

export function mapSuggestions(
  orderRows: Array<{ tracking_id: string; full_name: string; total: number | string }>,
  productRows: Array<{ name: string; slug: string }>,
  opts: { includeProducts: boolean; limit?: number } = { includeProducts: true },
): Suggestion[] {
  const limit = opts.limit ?? SUGGESTION_LIMIT;
  const out: Suggestion[] = [];
  for (const o of (orderRows || []).slice(0, limit)) {
    out.push({
      type: "order",
      label: o.tracking_id,
      sub: `${o.full_name} • ৳${o.total}`,
      value: o.tracking_id,
    });
  }
  if (opts.includeProducts) {
    for (const p of (productRows || []).slice(0, limit)) {
      out.push({ type: "product", label: p.name, value: p.slug, slug: p.slug });
    }
  }
  return out;
}

/**
 * Trailing-edge debouncer used by the autocomplete effect. Exposed so tests
 * can validate timing without rendering React.
 */
export function createDebouncer(delay = DEBOUNCE_MS) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    schedule(fn: () => void) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(fn, delay);
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
