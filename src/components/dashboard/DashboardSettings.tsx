import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Settings2 } from "lucide-react";

interface Prefs {
  emailNotifications: boolean;
  orderNotifications: boolean;
  promoNotifications: boolean;
  language: "bn" | "en";
}

const DEFAULTS: Prefs = {
  emailNotifications: true,
  orderNotifications: true,
  promoNotifications: false,
  language: "bn",
};

export default function DashboardSettings({ userId }: { userId: string }) {
  const storageKey = `mms-prefs-${userId}`;
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setPrefs({ ...DEFAULTS, ...JSON.parse(raw) });
    } catch {
      /* ignore */
    }
  }, [storageKey]);

  const save = (next: Prefs) => {
    setPrefs(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
    toast.success("সেটিংস সেভ হয়েছে");
  };

  const toggles: { key: keyof Prefs; label: string }[] = [
    { key: "emailNotifications", label: "ইমেইল নোটিফিকেশন" },
    { key: "orderNotifications", label: "অর্ডার নোটিফিকেশন" },
    { key: "promoNotifications", label: "প্রোমোশনাল অফার" },
  ];

  return (
    <div className="bg-card rounded-xl border border-border p-4 sm:p-5 shadow-card space-y-4">
      <h2 className="font-display font-bold text-foreground flex items-center gap-2">
        <Settings2 className="w-4 h-4 text-primary" /> সেটিংস
      </h2>

      <div className="space-y-2">
        {toggles.map((t) => (
          <label
            key={t.key}
            className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border"
          >
            <span className="text-sm text-foreground">{t.label}</span>
            <input
              type="checkbox"
              checked={Boolean(prefs[t.key])}
              onChange={(e) => save({ ...prefs, [t.key]: e.target.checked })}
              className="w-4 h-4 accent-primary"
            />
          </label>
        ))}
      </div>

      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">ভাষা</label>
        <select
          value={prefs.language}
          onChange={(e) => save({ ...prefs, language: e.target.value as Prefs["language"] })}
          className="w-full sm:w-48 px-3 py-2 rounded-lg border border-input bg-background text-sm"
        >
          <option value="bn">বাংলা</option>
          <option value="en">English</option>
        </select>
      </div>

      <p className="text-xs text-muted-foreground">মুদ্রা: ৳ BDT (ডিফল্ট)</p>
    </div>
  );
}
