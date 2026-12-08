import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, PackageX, Boxes, History, RefreshCw, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

/** Roadmap step 5 — Inventory: low-stock alerts, manual adjustment, history. */
export const LOW_STOCK_THRESHOLD = 10;

const REASON_LABELS: Record<string, string> = {
  order: "অর্ডার",
  cancel: "অর্ডার বাতিল",
  return: "রিটার্ন",
  manual_adjust: "ম্যানুয়াল সমন্বয়",
};

type LowStockProduct = { id: string; name: string; category: string; stock: number };
type Movement = {
  id: string;
  product_id: string;
  change: number;
  reason: string;
  order_id: string | null;
  note: string | null;
  created_at: string;
  products?: { name: string } | null;
};

export default function InventoryTab() {
  const [lowStock, setLowStock] = useState<LowStockProduct[]>([]);
  const [outCount, setOutCount] = useState(0);
  const [totalUnits, setTotalUnits] = useState(0);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [deltas, setDeltas] = useState<Record<string, string>>({});
  const [adjusting, setAdjusting] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    // Low-stock list (stock <= threshold), worst first.
    const { data: low } = await (supabase as any)
      .from("products")
      .select("id,name,category,stock")
      .lte("stock", LOW_STOCK_THRESHOLD)
      .order("stock", { ascending: true })
      .limit(100);
    if (low) {
      setLowStock(low);
      setOutCount(low.filter((p: LowStockProduct) => p.stock <= 0).length);
    }
    // Total units across the catalogue (light columns, paged like the shop).
    let total = 0;
    let page = 0;
    const PAGE = 1000;
    for (;;) {
      const { data } = await supabase
        .from("products")
        .select("stock")
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (!data || data.length === 0) break;
      total += data.reduce((s, r) => s + (Number(r.stock) || 0), 0);
      if (data.length < PAGE) break;
      page += 1;
    }
    setTotalUnits(total);
    // Latest stock movements with product names.
    const { data: movs } = await (supabase as any)
      .from("stock_movements")
      .select("*, products(name)")
      .order("created_at", { ascending: false })
      .limit(50);
    if (movs) setMovements(movs);
    setLoading(false);
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const adjust = async (product: LowStockProduct, delta: number, note?: string) => {
    if (!delta || Number.isNaN(delta)) {
      toast.error("সঠিক পরিমাণ দিন");
      return;
    }
    setAdjusting(product.id);
    const { data, error } = await (supabase as any).rpc("adjust_stock", {
      p_product_id: product.id,
      p_delta: delta,
      p_reason: "manual_adjust",
      p_note: note || null,
    });
    setAdjusting(null);
    if (error) {
      toast.error(error.message || "স্টক আপডেট হয়নি");
      return;
    }
    toast.success(`"${product.name}" — নতুন স্টক: ${data}`);
    setDeltas((d) => ({ ...d, [product.id]: "" }));
    fetchAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-display font-bold text-foreground">Inventory</h2>
        <button
          onClick={fetchAll}
          className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <PackageX className="h-4 w-4 text-destructive" /> স্টক শেষ
          </div>
          <p className="mt-1 text-xl font-bold text-foreground sm:text-2xl">{outCount}</p>
          <p className="text-[11px] text-muted-foreground">টি প্রোডাক্টে ০ স্টক</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <AlertTriangle className="h-4 w-4 text-amber-500" /> কম স্টক
          </div>
          <p className="mt-1 text-xl font-bold text-foreground sm:text-2xl">{lowStock.length}</p>
          <p className="text-[11px] text-muted-foreground">টি প্রোডাক্টে ≤ {LOW_STOCK_THRESHOLD} স্টক</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Boxes className="h-4 w-4 text-primary" /> মোট ইউনিট
          </div>
          <p className="mt-1 text-xl font-bold text-foreground sm:text-2xl">{totalUnits.toLocaleString("en-IN")}</p>
          <p className="text-[11px] text-muted-foreground">সব প্রোডাক্ট মিলিয়ে স্টকে আছে</p>
        </div>
      </div>

      {/* Low-stock alerts */}
      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-4 py-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Low-stock alerts (≤ {LOW_STOCK_THRESHOLD})
          </h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            অর্ডার হলে স্টক অটোমেটিক কমে — এখান থেকে স্টক বাড়াতে পারবেন।
          </p>
        </div>
        {loading ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">লোড হচ্ছে...</p>
        ) : lowStock.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            সব প্রোডাক্টেই যথেষ্ট স্টক আছে। 🎉
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {lowStock.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{p.name}</p>
                  <p className="text-[11px] text-muted-foreground">{p.category}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                    p.stock <= 0
                      ? "bg-destructive/15 text-destructive"
                      : "bg-amber-500/15 text-amber-600"
                  }`}
                >
                  স্টক: {p.stock}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => adjust(p, 50, "Restock +50")}
                    disabled={adjusting === p.id}
                    className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-bold text-primary-foreground disabled:opacity-50"
                  >
                    +50
                  </button>
                  <button
                    onClick={() => adjust(p, 10, "Restock +10")}
                    disabled={adjusting === p.id}
                    className="rounded-lg bg-primary/15 px-2.5 py-1.5 text-xs font-bold text-primary disabled:opacity-50"
                  >
                    +10
                  </button>
                  <input
                    type="number"
                    value={deltas[p.id] ?? ""}
                    onChange={(e) => setDeltas((d) => ({ ...d, [p.id]: e.target.value }))}
                    placeholder="+/- সংখ্যা"
                    className="w-24 rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground"
                    aria-label={`Adjust stock for ${p.name}`}
                  />
                  <button
                    onClick={() => adjust(p, Number(deltas[p.id]), "Manual adjust")}
                    disabled={adjusting === p.id}
                    className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-bold text-foreground disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" /> Apply
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Stock history */}
      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-4 py-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <History className="h-4 w-4 text-primary" /> Stock history
          </h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            সর্বশেষ ৫০টি স্টক পরিবর্তন — অর্ডার, বাতিল, রিটার্ন ও ম্যানুয়াল সমন্বয়।
          </p>
        </div>
        {loading ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">লোড হচ্ছে...</p>
        ) : movements.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            এখনো কোনো স্টক পরিবর্তন হয়নি — নতুন অর্ডার এলেই এখানে হিস্ট্রি জমা হবে।
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {movements.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <span
                  className={`w-12 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-bold ${
                    m.change > 0 ? "bg-emerald-500/15 text-emerald-600" : "bg-destructive/10 text-destructive"
                  }`}
                >
                  {m.change > 0 ? `+${m.change}` : m.change}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-foreground">{m.products?.name ?? "Product"}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {REASON_LABELS[m.reason] ?? m.reason}
                    {m.note ? ` — ${m.note}` : ""}
                    {m.order_id ? ` · অর্ডার ${m.order_id.slice(0, 8)}…` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {new Date(m.created_at).toLocaleString("bn-BD", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
