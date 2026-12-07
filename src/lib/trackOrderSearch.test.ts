import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  MIN_SEARCH_CHARS,
  SUGGESTION_LIMIT,
  DEBOUNCE_MS,
  shouldQuery,
  isTrackingPattern,
  mapSuggestions,
  createDebouncer,
} from "./trackOrderSearch";

describe("TrackOrder autocomplete – min character rule", () => {
  it("blocks queries shorter than the minimum", () => {
    expect(MIN_SEARCH_CHARS).toBe(3);
    expect(shouldQuery("")).toBe(false);
    expect(shouldQuery("a")).toBe(false);
    expect(shouldQuery("ab")).toBe(false);
    expect(shouldQuery("  ab  ")).toBe(false);
  });

  it("allows queries with 3+ chars after trim", () => {
    expect(shouldQuery("abc")).toBe(true);
    expect(shouldQuery("  panjabi ")).toBe(true);
    expect(shouldQuery("MMS")).toBe(true);
  });
});

describe("TrackOrder autocomplete – tracking pattern detection", () => {
  it("detects MMS- prefix case-insensitively", () => {
    expect(isTrackingPattern("MMS-ABC123")).toBe(true);
    expect(isTrackingPattern("mms-xyz")).toBe(true);
    expect(isTrackingPattern("  mms-abc ")).toBe(true);
  });

  it("rejects plain product names", () => {
    expect(isTrackingPattern("panjabi")).toBe(false);
    expect(isTrackingPattern("shirt")).toBe(false);
  });
});

describe("TrackOrder autocomplete – suggestion limit", () => {
  const orders = Array.from({ length: 10 }, (_, i) => ({
    tracking_id: `MMS-${i}`,
    full_name: `User ${i}`,
    total: 100 + i,
  }));
  const products = Array.from({ length: 10 }, (_, i) => ({
    name: `Product ${i}`,
    slug: `product-${i}`,
  }));

  it("caps both order and product results at SUGGESTION_LIMIT (5)", () => {
    expect(SUGGESTION_LIMIT).toBe(5);
    const out = mapSuggestions(orders, products, { includeProducts: true });
    const orderCount = out.filter((s) => s.type === "order").length;
    const productCount = out.filter((s) => s.type === "product").length;
    expect(orderCount).toBe(5);
    expect(productCount).toBe(5);
    expect(out.length).toBe(10);
  });

  it("omits product suggestions when includeProducts is false", () => {
    const out = mapSuggestions(orders, products, { includeProducts: false });
    expect(out.every((s) => s.type === "order")).toBe(true);
    expect(out.length).toBe(5);
  });

  it("respects a custom limit override", () => {
    const out = mapSuggestions(orders, products, { includeProducts: true, limit: 2 });
    expect(out.filter((s) => s.type === "order")).toHaveLength(2);
    expect(out.filter((s) => s.type === "product")).toHaveLength(2);
  });

  it("formats order rows with name and total", () => {
    const out = mapSuggestions(
      [{ tracking_id: "MMS-1", full_name: "Faah", total: 1360 }],
      [],
      { includeProducts: false },
    );
    expect(out[0]).toMatchObject({
      type: "order",
      label: "MMS-1",
      sub: "Faah • ৳1360",
      value: "MMS-1",
    });
  });
});

describe("TrackOrder autocomplete – debounce", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("only fires the last scheduled call after DEBOUNCE_MS", () => {
    expect(DEBOUNCE_MS).toBe(250);
    const d = createDebouncer();
    const fn = vi.fn();

    d.schedule(() => fn("a"));
    vi.advanceTimersByTime(100);
    d.schedule(() => fn("ab"));
    vi.advanceTimersByTime(100);
    d.schedule(() => fn("abc"));

    // not yet — full delay has not elapsed since the last schedule
    vi.advanceTimersByTime(DEBOUNCE_MS - 1);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("abc");
  });

  it("cancel() prevents the callback from firing", () => {
    const d = createDebouncer();
    const fn = vi.fn();
    d.schedule(fn);
    vi.advanceTimersByTime(100);
    d.cancel();
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
  });
});
