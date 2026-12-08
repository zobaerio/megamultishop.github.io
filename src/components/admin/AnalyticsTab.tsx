import { useEffect, useMemo, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  BarChart3, CalendarDays, Download, Printer, TrendingUp, ShoppingCart,
  DollarSign, Percent, Ticket, Users, Banknote, Smartphone, Package, AlertTriangle,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  DATE_PRESETS, rangeLabel, toLocalDateInput,
  type DatePreset, type DateRangeSelection,
} from "@/lib/resellerDateRange";
import { ORDER_STATUS_COLORS } from "@/lib/orderStatus";
import {
  computeAnalytics, fetchLowStock, analyticsToCSV, printAnalyticsReport, categoryLabel,
  type AnalyticsData, type LowStockProduct,
} from "@/lib/adminAnalytics";
import { downloadCSV } from "@/lib/resellerStatement";

/**
 * Roadmap step 8 — admin analytics & reports.
 * All figures come from live orders / order_items / products rows for
 * the selected range (see src/lib/adminAnalytics.ts for the exact
 * definitions). Cancelled / returned / refunded orders are excluded
 * from every money figure; the status breakdown covers all orders.
 */

const STATUS_LABELS_BN: Record<string, string> = {
  pending: "পেন্ডিং",
  confirmed: "কনফার্মড",
  processing: "প্রসেসিং",
  packed: "প্যাকড",
  shipped: "শিপড",
  out_for_delivery: "ডেলিভারির পথে",
  delivered: "ডেলিভারড",
  completed: "সম্পন্ন",
  cancelled: "বাতিল",
  returned: "ফেরত",
  refunded: "রিফান্ড",
};

const fmt = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

function StatCard({
  icon: Icon, label, value, sub, color,
}: {
  icon: any; label: string; value: string; sub?: string; color: string;
}) {
  return (
    <div className="bg-card rounded-lg border border-border p-4 sm:p-5 shadow-card min-w-0">
      <Icon className={`w-5 h-5 sm:w-6 sm:h-6 ${color} mb-2`} />
      <p className="text-lg sm:text-2xl font-bold text-foreground break-words">{value}</p>
      <p className="text-xs sm:text-sm text-muted-foreground">{label}</p>
      {sub && <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

function SectionTitle({ icon: Icon, children }: { icon: any; children: React.ReactNode }) {
  return (
    <h3 className="font-display font-bold text-foreground flex items-center gap-2 text-sm sm:text-base">
      <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-primary" /> {children}
    </h3>
  );
}

export default function AnalyticsTab() {
  const [sel, setSel] = useState<DateRangeSelection>({ preset: "30d", from: "", to: "" });
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [topSort, setTopSort] = useState<"revenue" | "quantity">("revenue");
  const [lowStock, setLowStock] = useState<LowStockProduct[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    computeAnalytics(sel)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e?.message || "ডেটা লোড করা যায়নি");
          toast.error("অ্যানালিটিক্স লোড করা যায়নি");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sel]);

  useEffect(() => {
    fetchLowStock()
      .then(setLowStock)
      .catch(() => setLowStock([]));
  }, []);

  const pickPreset = (preset: DatePreset) => {
    if (preset === "custom") {
      const today = toLocalDateInput(new Date());
      setSel({ preset: "custom", from: sel.from || today, to: sel.to || today });
    } else {
      setSel({ preset, from: "", to: "" });
    }
  };

  const topProducts = useMemo(
    () => (data ? (topSort === "revenue" ? data.topByRevenue : data.topByQuantity) : []),
    [data, topSort]
  );

  const exportCSV = () => {
    if (!data) return;
    downloadCSV(`analytics-${sel.preset}-${toLocalDateInput(new Date())}.csv`, analyticsToCSV(data, rangeLabel(sel)));
    toast.success("CSV ডাউনলোড হয়েছে");
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header + range filter */}
      <div className="bg-card rounded-lg border border-border p-4 sm:p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="mr-auto min-w-0">
            <h2 className="font-display font-bold text-foreground flex items-center gap-2 text-base sm:text-lg">
              <BarChart3 className="w-5 h-5 text-primary" /> অ্যানালিটিক্স ও রিপোর্ট
            </h2>
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
              <CalendarDays className="w-3.5 h-3.5" /> সময়সীমা: {rangeLabel(sel)}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={exportCSV}
              disabled={!data || loading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
            >
              <Download className="w-4 h-4" /> CSV
            </button>
            <button
              onClick={() => data && printAnalyticsReport(data, rangeLabel(sel))}
              disabled={!data || loading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted disabled:opacity-50"
            >
              <Printer className="w-4 h-4" /> প্রিন্ট / PDF
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => pickPreset(p.key)}
              className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                sel.preset === p.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {p.label}
            </button>
          ))}
          <button
            onClick={() => pickPreset("custom")}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              sel.preset === "custom"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            কাস্টম
          </button>
        </div>
        {sel.preset === "custom" && (
          <div className="flex flex-col sm:flex-row gap-2 mt-3">
            <label className="flex-1 flex items-center gap-2 text-sm text-muted-foreground">
              <span className="flex-shrink-0">থেকে</span>
              <input
                type="date"
                value={sel.from}
                onChange={(e) => setSel({ ...sel, from: e.target.value })}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm"
              />
            </label>
            <label className="flex-1 flex items-center gap-2 text-sm text-muted-foreground">
              <span className="flex-shrink-0">পর্যন্ত</span>
              <input
                type="date"
                value={sel.to}
                onChange={(e) => setSel({ ...sel, to: e.target.value })}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm"
              />
            </label>
          </div>
        )}
      </div>

      {loading && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-lg" />
        </div>
      )}

      {!loading && error && (
        <div className="bg-card rounded-lg border border-destructive/40 p-5 text-center">
          <p className="text-destructive font-medium">ডেটা লোড করা যায়নি</p>
          <p className="text-xs text-muted-foreground mt-1 break-words">{error}</p>
        </div>
      )}

      {!loading && !error && data && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <StatCard icon={DollarSign} label="মোট আয়" value={fmt(data.revenue)} sub={`${data.eligibleOrders}টি অর্ডার থেকে`} color="text-primary" />
            <StatCard icon={ShoppingCart} label="মোট অর্ডার" value={String(data.totalOrders)} sub="সব স্ট্যাটাস মিলিয়ে" color="text-success" />
            <StatCard icon={TrendingUp} label="গড় অর্ডার মূল্য (AOV)" value={fmt(data.aov)} color="text-accent" />
            <StatCard
              icon={Percent}
              label="আনুমানিক মার্জিন"
              value={data.margin == null ? "—" : fmt(data.margin)}
              sub={
                data.margin == null
                  ? "ক্রয়মূল্য জানা পণ্য বিক্রি হয়নি"
                  : `ক্রয়মূল্য জানা আছে ${data.marginCoveragePct.toFixed(0)}% পণ্য-আয়ের`
              }
              color="text-primary"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <StatCard icon={Banknote} label="ক্যাশ অন ডেলিভারি (COD)" value={fmt(data.codRevenue)} sub={`${data.codCount}টি অর্ডার`} color="text-success" />
            <StatCard icon={Smartphone} label="প্রিপেইড (বিকাশ/নগদ/ব্যাংক)" value={fmt(data.prepaidRevenue)} sub={`${data.prepaidCount}টি অর্ডার`} color="text-primary" />
            <StatCard icon={Users} label="রিসেলার বিক্রি" value={fmt(data.resellerRevenue)} sub={`${data.resellerCount}টি অর্ডার · মোট আয়ের ${data.resellerSharePct.toFixed(1)}%`} color="text-accent" />
            <StatCard icon={Ticket} label="কুপন ছাড়" value={fmt(data.couponDiscount)} sub={`${data.couponOrders}টি অর্ডারে কুপন ব্যবহৃত`} color="text-primary" />
          </div>

          {data.totalOrders === 0 ? (
            <div className="bg-card rounded-lg border border-border p-8 text-center">
              <Package className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
              <p className="text-sm text-muted-foreground">এই সময়ে কোনো অর্ডার নেই</p>
            </div>
          ) : (
            <>
              {/* Trend chart */}
              <div className="bg-card rounded-lg border border-border p-4 sm:p-5 min-w-0">
                <SectionTitle icon={TrendingUp}>
                  {data.trendMonthly ? "মাসিক বিক্রির ধারা (৳)" : "দৈনিক বিক্রির ধারা (৳)"}
                </SectionTitle>
                {data.trend.length > 0 ? (
                  <div className="mt-3">
                    <ResponsiveContainer width="100%" height={280}>
                      <BarChart data={data.trend}>
                        <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                        <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                        <Tooltip
                          formatter={(value: number, name: string) =>
                            name === "revenue" ? [`৳${Number(value).toLocaleString()}`, "আয়"] : [`${value}টি`, "অর্ডার"]
                          }
                        />
                        <Bar yAxisId="left" dataKey="revenue" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                        <Bar yAxisId="right" dataKey="orders" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground mt-3">এই সময়ে কোনো বিক্রি হয়নি</p>
                )}
              </div>

              {/* Status breakdown */}
              <div className="bg-card rounded-lg border border-border p-4 sm:p-5">
                <SectionTitle icon={ShoppingCart}>স্ট্যাটাস অনুযায়ী অর্ডার</SectionTitle>
                <div className="flex flex-wrap gap-2 mt-3">
                  {data.statusCounts.map((s) => (
                    <span
                      key={s.status}
                      className={`px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium ${ORDER_STATUS_COLORS[s.status] || "bg-muted text-muted-foreground"}`}
                    >
                      {STATUS_LABELS_BN[s.status] || s.status}: {s.count}
                    </span>
                  ))}
                </div>
              </div>

              {/* Top products + categories */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-card rounded-lg border border-border p-4 sm:p-5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="mr-auto">
                      <SectionTitle icon={Package}>শীর্ষ ১০ পণ্য</SectionTitle>
                    </div>
                    <div className="flex gap-1">
                      {(["revenue", "quantity"] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => setTopSort(m)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                            topSort === m
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {m === "revenue" ? "আয় অনুযায়ী" : "পরিমাণ অনুযায়ী"}
                        </button>
                      ))}
                    </div>
                  </div>
                  {topProducts.length > 0 ? (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-muted-foreground border-b border-border">
                            <th className="py-2 pr-2 font-medium">পণ্য</th>
                            <th className="py-2 px-2 font-medium text-right">পরিমাণ</th>
                            <th className="py-2 pl-2 font-medium text-right">আয়</th>
                          </tr>
                        </thead>
                        <tbody>
                          {topProducts.map((p) => (
                            <tr key={p.key} className="border-b border-border/50 last:border-0">
                              <td className="py-2 pr-2 min-w-0">
                                <span className="block truncate max-w-[220px] sm:max-w-[320px]" title={p.name}>{p.name}</span>
                              </td>
                              <td className="py-2 px-2 text-right whitespace-nowrap">{p.quantity}</td>
                              <td className="py-2 pl-2 text-right whitespace-nowrap font-medium">{fmt(p.revenue)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground mt-3">এই সময়ে কোনো পণ্য বিক্রি হয়নি</p>
                  )}
                </div>

                <div className="bg-card rounded-lg border border-border p-4 sm:p-5 min-w-0">
                  <SectionTitle icon={BarChart3}>শীর্ষ ক্যাটাগরি (আয় অনুযায়ী)</SectionTitle>
                  {data.categories.length > 0 ? (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-muted-foreground border-b border-border">
                            <th className="py-2 pr-2 font-medium">ক্যাটাগরি</th>
                            <th className="py-2 px-2 font-medium text-right">পরিমাণ</th>
                            <th className="py-2 pl-2 font-medium text-right">আয়</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.categories.map((c) => (
                            <tr key={c.slug} className="border-b border-border/50 last:border-0">
                              <td className="py-2 pr-2">{c.label}</td>
                              <td className="py-2 px-2 text-right whitespace-nowrap">{c.quantity}</td>
                              <td className="py-2 pl-2 text-right whitespace-nowrap font-medium">{fmt(c.revenue)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground mt-3">এই সময়ে কোনো বিক্রি হয়নি</p>
                  )}
                </div>
              </div>

              {/* Coupons */}
              <div className="bg-card rounded-lg border border-border p-4 sm:p-5 min-w-0">
                <SectionTitle icon={Ticket}>কুপন পারফরম্যান্স</SectionTitle>
                {data.coupons.length > 0 ? (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-muted-foreground border-b border-border">
                          <th className="py-2 pr-2 font-medium">কুপন কোড</th>
                          <th className="py-2 px-2 font-medium text-right">ব্যবহার</th>
                          <th className="py-2 px-2 font-medium text-right">মোট ছাড়</th>
                          <th className="py-2 pl-2 font-medium text-right">গড় ছাড়</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.coupons.map((c) => (
                          <tr key={c.code} className="border-b border-border/50 last:border-0">
                            <td className="py-2 pr-2 font-mono font-medium">{c.code}</td>
                            <td className="py-2 px-2 text-right">{c.uses}</td>
                            <td className="py-2 px-2 text-right">{fmt(c.discount)}</td>
                            <td className="py-2 pl-2 text-right">{fmt(c.uses > 0 ? c.discount / c.uses : 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground mt-3">এই সময়ে কোনো কুপন ব্যবহৃত হয়নি</p>
                )}
              </div>
            </>
          )}

          <p className="text-[11px] text-muted-foreground">
            হিসাবের নিয়ম: বাতিল, ফেরত ও রিফান্ড করা অর্ডার আয়, গড় অর্ডার মূল্য, চার্ট, পণ্য, ক্যাটাগরি, কুপন ও
            মার্জিন হিসাবে ধরা হয়নি — স্ট্যাটাস তালিকা ও মোট অর্ডার সংখ্যায় সব অর্ডারই আছে। মার্জিন আনুমানিক:
            শুধু যেসব পণ্যের ক্রয়মূল্য (base price) জানা আছে সেগুলোর উপর ভিত্তি করে।
          </p>
        </>
      )}

      {/* Low stock — current snapshot, independent of the range */}
      <div className="bg-card rounded-lg border border-border p-4 sm:p-5 min-w-0">
        <SectionTitle icon={AlertTriangle}>লো-স্টক পণ্য (বর্তমান, স্টক ≤ ১০)</SectionTitle>
        {lowStock.length > 0 ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground border-b border-border">
                  <th className="py-2 pr-2 font-medium">পণ্য</th>
                  <th className="py-2 px-2 font-medium">ক্যাটাগরি</th>
                  <th className="py-2 pl-2 font-medium text-right">স্টক</th>
                </tr>
              </thead>
              <tbody>
                {lowStock.map((p) => (
                  <tr key={p.id} className="border-b border-border/50 last:border-0">
                    <td className="py-2 pr-2 min-w-0">
                      <span className="block truncate max-w-[220px] sm:max-w-[400px]" title={p.name}>{p.name}</span>
                    </td>
                    <td className="py-2 px-2 text-muted-foreground whitespace-nowrap">{categoryLabel(p.category)}</td>
                    <td className="py-2 pl-2 text-right">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold ${
                          p.stock <= 0 ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-warning"
                        }`}
                      >
                        {p.stock}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground mt-3">কোনো পণ্য লো-স্টকে নেই</p>
        )}
        <p className="text-[11px] text-muted-foreground mt-2">
          বিস্তারিত স্টক সমন্বয় ও ইতিহাসের জন্য Inventory ট্যাব দেখুন। এই তালিকা সময়সীমার উপর নির্ভর করে না।
        </p>
      </div>
    </div>
  );
}
