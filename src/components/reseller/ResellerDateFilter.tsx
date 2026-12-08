import { CalendarDays } from "lucide-react";
import {
  DATE_PRESETS,
  rangeLabel,
  toLocalDateInput,
  type DatePreset,
  type DateRangeSelection,
} from "@/lib/resellerDateRange";

interface Props {
  value: DateRangeSelection;
  onChange: (next: DateRangeSelection) => void;
}

/**
 * P3 date filter for the reseller dashboard. Presets: Today / 7 days /
 * 30 days / This month / This year / All time, plus a custom date range.
 * The parent applies the resolved range to stats, charts, best sellers,
 * the sales table and the export — this component only picks the range.
 */
export default function ResellerDateFilter({ value, onChange }: Props) {
  const pickPreset = (preset: DatePreset) => {
    if (preset === "custom") {
      const today = toLocalDateInput(new Date());
      onChange({ preset: "custom", from: value.from || today, to: value.to || today });
    } else {
      onChange({ preset, from: "", to: "" });
    }
  };

  return (
    <div className="bg-card rounded-lg border border-border p-4 md:p-5">
      <h2 className="font-display font-bold text-foreground mb-3 flex items-center gap-2 text-base">
        <CalendarDays className="w-5 h-5 text-primary" /> পরিসংখ্যানের সময়সীমা
        <span className="text-xs font-normal text-muted-foreground">({rangeLabel(value)})</span>
      </h2>
      <div className="flex flex-wrap gap-2">
        {DATE_PRESETS.map((p) => (
          <button
            key={p.key}
            onClick={() => pickPreset(p.key)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              value.preset === p.key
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
            value.preset === "custom"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          কাস্টম
        </button>
      </div>
      {value.preset === "custom" && (
        <div className="flex flex-col sm:flex-row gap-2 mt-3">
          <label className="flex-1 flex items-center gap-2 text-sm text-muted-foreground">
            <span className="flex-shrink-0">থেকে</span>
            <input
              type="date"
              value={value.from}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
              className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm"
            />
          </label>
          <label className="flex-1 flex items-center gap-2 text-sm text-muted-foreground">
            <span className="flex-shrink-0">পর্যন্ত</span>
            <input
              type="date"
              value={value.to}
              onChange={(e) => onChange({ ...value, to: e.target.value })}
              className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm"
            />
          </label>
        </div>
      )}
      <p className="text-xs text-muted-foreground mt-3">
        এই সময়সীমা নিচের পরিসংখ্যান, চার্ট, টপ প্রোডাক্ট, বিক্রির তালিকা ও রিপোর্ট এক্সপোর্টে প্রযোজ্য হবে। ব্যালেন্সের
        কার্ডগুলো সব সময়ের মোট হিসাব দেখায়।
      </p>
    </div>
  );
}
