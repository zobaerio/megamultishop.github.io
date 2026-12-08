import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";
import { BarChart3, TrendingUp, Package } from "lucide-react";

interface SalesDetail {
  order_id: string;
  order_date: string;
  total: number;
}

interface Props {
  salesDetails: SalesDetail[];
  commissions: any[];
  /** e.g. "৩০ দিন" / "2026-12-01 → 2026-12-08" — shown under the headings */
  rangeLabel?: string;
}

function bucketLabel(d: Date, monthly: boolean): string {
  return monthly
    ? d.toLocaleDateString("bn-BD", { month: "short", year: "numeric" })
    : d.toLocaleDateString("bn-BD", { day: "numeric", month: "short" });
}

const EmptyChart = ({ text }: { text: string }) => (
  <div className="h-[280px] flex flex-col items-center justify-center text-center px-4">
    <Package className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
    <p className="text-sm text-muted-foreground">{text}</p>
    <p className="text-xs text-muted-foreground mt-1">রেফারেল লিংক শেয়ার করে আয় শুরু করুন!</p>
  </div>
);

export default function ResellerCharts({ salesDetails, commissions, rangeLabel }: Props) {
  // Bucket sales by day for short spans, by month for long spans (> 62 days),
  // so "This year" / "All time" stays readable instead of hundreds of bars.
  const spanDays = (() => {
    const times = salesDetails
      .map((s) => (s.order_date ? new Date(s.order_date).getTime() : NaN))
      .filter((t) => !Number.isNaN(t));
    if (times.length < 2) return 0;
    return (Math.max(...times) - Math.min(...times)) / 86400000;
  })();
  const monthly = spanDays > 62;

  const dailyData = (() => {
    const map = new Map<string, { total: number; orders: Set<string> }>();
    salesDetails.forEach((s) => {
      const key = s.order_date ? bucketLabel(new Date(s.order_date), monthly) : "N/A";
      const cur = map.get(key) || { total: 0, orders: new Set<string>() };
      cur.total += s.total;
      if (s.order_id) cur.orders.add(s.order_id);
      map.set(key, cur);
    });
    return Array.from(map.entries()).map(([date, v]) => ({ date, total: v.total, orders: v.orders.size }));
  })();

  const commissionData = commissions
    .slice()
    .reverse()
    .map((c) => ({
      date: new Date(c.created_at).toLocaleDateString("bn-BD", { day: "numeric", month: "short" }),
      amount: Number(c.commission_amount),
    }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-card rounded-lg border border-border p-5 min-w-0">
        <h2 className="font-display font-bold text-foreground flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-primary" /> {monthly ? "মাসিক বিক্রি (৳)" : "দৈনিক বিক্রি (৳)"}
        </h2>
        {rangeLabel && <p className="text-xs text-muted-foreground mt-1 mb-3">সময়সীমা: {rangeLabel}</p>}
        {dailyData.length > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={dailyData}>
              <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
              <Tooltip
                formatter={(value: number, name: string) =>
                  name === "total" ? [`৳${value.toLocaleString()}`, "বিক্রি"] : [`${value}টি`, "অর্ডার"]
                }
              />
              <Bar yAxisId="left" dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              <Bar yAxisId="right" dataKey="orders" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <EmptyChart text="এই সময়ে কোনো বিক্রি হয়নি" />
        )}
      </div>

      <div className="bg-card rounded-lg border border-border p-5 min-w-0">
        <h2 className="font-display font-bold text-foreground flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-success" /> কমিশন ট্রেন্ড (৳)
        </h2>
        {rangeLabel && <p className="text-xs text-muted-foreground mt-1 mb-3">সময়সীমা: {rangeLabel}</p>}
        {commissionData.length > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={commissionData}>
              <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value: number) => [`৳${value.toLocaleString()}`, "কমিশন"]} />
              <Line type="monotone" dataKey="amount" stroke="hsl(var(--success))" strokeWidth={2} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <EmptyChart text="এই সময়ে কোনো কমিশন আসেনি" />
        )}
      </div>
    </div>
  );
}
