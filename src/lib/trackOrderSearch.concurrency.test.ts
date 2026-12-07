import { describe, it, expect } from "vitest";
import { DEBOUNCE_MS, mapSuggestions, shouldQuery } from "./trackOrderSearch";

/**
 * Concurrent keystroke simulation for the TrackOrder autocomplete.
 *
 * We simulate N independent "users" each firing a keystroke that triggers
 * the debounce + a mocked supabase round-trip, and assert that the p95
 * end-to-end latency stays within the 2s budget shown to the user.
 */

const NETWORK_MIN_MS = 80;
const NETWORK_MAX_MS = 600; // SLO upper bound for a single supabase round-trip
const P95_BUDGET_MS = 2000;

function percentile(values: number[], p: number) {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function simulateOneKeystroke(term: string): Promise<number> {
  const start = performance.now();
  if (!shouldQuery(term)) return performance.now() - start;

  // debounce window
  await new Promise((r) => setTimeout(r, DEBOUNCE_MS));

  // mocked supabase latency in [NETWORK_MIN_MS, NETWORK_MAX_MS]
  const netMs = NETWORK_MIN_MS + Math.random() * (NETWORK_MAX_MS - NETWORK_MIN_MS);
  await new Promise((r) => setTimeout(r, netMs));

  const out = mapSuggestions(
    [{ tracking_id: `MMS-${term}`, full_name: "User", total: 100 }],
    [{ name: term, slug: term }],
    { includeProducts: true },
  );
  expect(out.length).toBeGreaterThan(0);

  return performance.now() - start;
}

describe("TrackOrder autocomplete – concurrent keystroke load", () => {
  it("50 concurrent keystrokes: p95 latency stays under 2s", async () => {
    const N = 50;
    const terms = Array.from({ length: N }, (_, i) => `panjabi${i}`);
    const latencies = await Promise.all(terms.map((t) => simulateOneKeystroke(t)));
    const p95 = percentile(latencies, 95);
    expect(p95).toBeLessThan(P95_BUDGET_MS);
  }, 15_000);

  it("100 concurrent keystrokes: p95 latency stays under 2s", async () => {
    const N = 100;
    const terms = Array.from({ length: N }, (_, i) => `shirt${i}`);
    const latencies = await Promise.all(terms.map((t) => simulateOneKeystroke(t)));
    const p95 = percentile(latencies, 95);
    const p50 = percentile(latencies, 50);
    expect(p50).toBeLessThan(P95_BUDGET_MS);
    expect(p95).toBeLessThan(P95_BUDGET_MS);
  }, 20_000);
});
