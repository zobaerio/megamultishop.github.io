import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { DEBOUNCE_MS, createDebouncer, shouldQuery, mapSuggestions } from "./trackOrderSearch";

describe("TrackOrder autocomplete – performance assertions", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("debounce window stays within the 1–2s user-tolerance budget", () => {
    // We require debounce to be well under 1s so total perceived latency
    // (debounce + network round-trip) fits inside a 1–2s budget.
    expect(DEBOUNCE_MS).toBeLessThanOrEqual(300);
    expect(DEBOUNCE_MS).toBeGreaterThan(0);
  });

  it("rapid keystrokes collapse into a single fired call", () => {
    const d = createDebouncer();
    const fn = vi.fn();
    for (let i = 0; i < 20; i++) {
      d.schedule(() => fn(i));
      vi.advanceTimersByTime(20); // typing every 20ms
    }
    vi.advanceTimersByTime(DEBOUNCE_MS);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenLastCalledWith(19);
  });

  it("simulated end-to-end response time (debounce + mock network) < 2000ms", async () => {
    vi.useRealTimers();
    const start = performance.now();

    // Simulate debounce wait
    await new Promise((r) => setTimeout(r, DEBOUNCE_MS));

    // Simulate a fast supabase round-trip (<= 800ms is our SLO)
    const fakeNetwork = new Promise<{ data: any[] }>((r) =>
      setTimeout(() => r({ data: [{ tracking_id: "MMS-1", full_name: "A", total: 10 }] }), 200),
    );
    const res = await fakeNetwork;
    const out = mapSuggestions(res.data, [], { includeProducts: false });

    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(2000);
    expect(out).toHaveLength(1);
  });

  it("shouldQuery is O(1) — 10k calls finish in well under 50ms", () => {
    vi.useRealTimers();
    const start = performance.now();
    for (let i = 0; i < 10_000; i++) shouldQuery("panjabi");
    expect(performance.now() - start).toBeLessThan(50);
  });
});
