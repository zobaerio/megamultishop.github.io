import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";
import { BarChart3, TrendingUp } from "lucide-react";

interface SalesDetail {
  order_date: string;
  total: number;
}

interface Props {
  salesDetails: SalesDetail[];
  commissions: any[];
}

export default function ResellerCharts({ salesDetails, commissions }: Props) {
  const dailyData = (() => {
    const dailyMap = new Map<string, number>();
    salesDetails.forEach((s) => {
      const date = s.order_date
        ? new Date(s.order_date).toLocaleDateString("bn-BD", { day: "numeric", month: "short" })
        : "N/A";
      dailyMap.set(date, (dailyMap.get(date) || 0) + s.total);
    });
    return Array.from(dailyMap.entries()).map(([date, total]) => ({ date, total }));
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
      <div className="bg-card rounded-lg border border-border p-5">
        <h2 className="font-display font-bold text-foreground mb-4 flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-primary" /> দৈনিক বিক্রি (৳)
        </h2>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={dailyData}>
            <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip formatter={(value: number) => [`৳${value.toLocaleString()}`, "বিক্রি"]} />
            <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-card rounded-lg border border-border p-5">
        <h2 className="font-display font-bold text-foreground mb-4 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-success" /> কমিশন ট্রেন্ড (৳)
        </h2>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={commissionData}>
            <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip formatter={(value: number) => [`৳${value.toLocaleString()}`, "কমিশন"]} />
            <Line type="monotone" dataKey="amount" stroke="hsl(var(--success))" strokeWidth={2} dot={{ r: 4 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
