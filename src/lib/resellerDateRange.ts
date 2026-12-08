// Date-range helpers for the Reseller Dashboard (P3).
// All filtering is client-side over data that already exists:
// referral orders (orders.referral_code), order_items, reseller_commissions.
// No data is invented — a range with no rows simply yields empty results.

export type DatePreset = "today" | "7d" | "30d" | "month" | "year" | "all" | "custom";

export interface DateRangeSelection {
  preset: DatePreset;
  /** YYYY-MM-DD, only used when preset === "custom" */
  from: string;
  /** YYYY-MM-DD, only used when preset === "custom" */
  to: string;
}

export interface ResolvedRange {
  /** inclusive lower bound, null = no lower bound */
  from: Date | null;
  /** inclusive upper bound, null = no upper bound */
  to: Date | null;
}

export const DATE_PRESETS: { key: DatePreset; label: string }[] = [
  { key: "today", label: "আজ" },
  { key: "7d", label: "৭ দিন" },
  { key: "30d", label: "৩০ দিন" },
  { key: "month", label: "এই মাস" },
  { key: "year", label: "এই বছর" },
  { key: "all", label: "সব সময়" },
];

export function startOfDay(d: Date): Date {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

export function endOfDay(d: Date): Date {
  const c = new Date(d);
  c.setHours(23, 59, 59, 999);
  return c;
}

/** Local YYYY-MM-DD (no UTC shift — toISOString would move the day for +06). */
export function toLocalDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function resolveRange(sel: DateRangeSelection): ResolvedRange {
  const now = new Date();
  switch (sel.preset) {
    case "today":
      return { from: startOfDay(now), to: endOfDay(now) };
    case "7d": {
      const from = startOfDay(now);
      from.setDate(from.getDate() - 6);
      return { from, to: endOfDay(now) };
    }
    case "30d": {
      const from = startOfDay(now);
      from.setDate(from.getDate() - 29);
      return { from, to: endOfDay(now) };
    }
    case "month":
      return { from: startOfDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: endOfDay(now) };
    case "year":
      return { from: startOfDay(new Date(now.getFullYear(), 0, 1)), to: endOfDay(now) };
    case "custom": {
      const from = sel.from ? startOfDay(new Date(`${sel.from}T00:00:00`)) : null;
      const to = sel.to ? endOfDay(new Date(`${sel.to}T00:00:00`)) : null;
      if (from && to && from > to) {
        // User picked an inverted range — swap the two days.
        return {
          from: startOfDay(new Date(`${sel.to}T00:00:00`)),
          to: endOfDay(new Date(`${sel.from}T00:00:00`)),
        };
      }
      return { from, to };
    }
    case "all":
    default:
      return { from: null, to: null };
  }
}

export function inRange(dateStr: string | null | undefined, range: ResolvedRange): boolean {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return false;
  if (range.from && d < range.from) return false;
  if (range.to && d > range.to) return false;
  return true;
}

export function rangeLabel(sel: DateRangeSelection): string {
  if (sel.preset === "custom") {
    if (sel.from && sel.to) return `${sel.from} → ${sel.to}`;
    if (sel.from) return `${sel.from} থেকে`;
    if (sel.to) return `${sel.to} পর্যন্ত`;
    return "সব সময়";
  }
  return DATE_PRESETS.find((p) => p.key === sel.preset)?.label ?? "সব সময়";
}
