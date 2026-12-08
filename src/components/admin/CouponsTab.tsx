import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

type Coupon = {
  id: string; code: string; discount_type: "fixed" | "percent"; value: number;
  min_order: number; is_active: boolean; expires_at: string | null;
  // P9: reseller-created coupons carry an owner + usage counters.
  // Admin coupons have reseller_id = null and render exactly as before.
  reseller_id: string | null;
  used_count: number | null;
  max_uses: number | null;
};

const db = supabase as any;

export default function CouponsTab() {
  const [list, setList] = useState<Coupon[]>([]);
  const [owners, setOwners] = useState<Map<string, string>>(new Map());
  const [code, setCode] = useState("");
  const [type, setType] = useState<"fixed" | "percent">("fixed");
  const [value, setValue] = useState("");
  const [minOrder, setMinOrder] = useState("");
  const [expires, setExpires] = useState("");

  const load = async () => {
    const { data } = await db.from("coupons").select("*").order("created_at", { ascending: false });
    const coupons = (data || []) as Coupon[];
    setList(coupons);
    // Resolve reseller-coupon owners to a shop/name label (profiles
    // first, registration as fallback, short id last).
    const ids = Array.from(new Set(coupons.map((c) => c.reseller_id).filter(Boolean))) as string[];
    if (ids.length > 0) {
      const [{ data: profs }, { data: regs }] = await Promise.all([
        db.from("profiles").select("user_id, shop_name, full_name").in("user_id", ids),
        db.from("reseller_registrations").select("user_id, shop_name, full_name").in("user_id", ids),
      ]);
      const m = new Map<string, string>();
      (regs || []).forEach((r: any) => m.set(r.user_id, r.shop_name || r.full_name || ""));
      (profs || []).forEach((p: any) => { if (p.shop_name || p.full_name) m.set(p.user_id, p.shop_name || p.full_name); });
      ids.forEach((id) => { if (!m.get(id)) m.set(id, id.slice(0, 8)); });
      setOwners(m);
    }
  };
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = Number(value);
    if (!code.trim() || !(v > 0)) return toast.error("কোড ও ছাড়ের পরিমাণ দিন");
    if (type === "percent" && v > 100) return toast.error("শতাংশ ১০০-এর বেশি হতে পারবে না");
    const { error } = await db.from("coupons").insert({
      code: code.trim().toUpperCase(), discount_type: type, value: v,
      min_order: Number(minOrder) || 0, expires_at: expires ? new Date(expires).toISOString() : null,
    });
    if (error) return toast.error(error.message.includes("duplicate") ? "এই কোড আগেই আছে" : error.message);
    toast.success("কুপন তৈরি হয়েছে");
    setCode(""); setValue(""); setMinOrder(""); setExpires("");
    load();
  };

  const toggle = async (c: Coupon) => {
    await db.from("coupons").update({ is_active: !c.is_active }).eq("id", c.id);
    load();
  };
  const remove = async (c: Coupon) => {
    if (!confirm(`${c.code} মুছে ফেলবেন?`)) return;
    await db.from("coupons").delete().eq("id", c.id);
    load();
  };

  const input = "px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm";

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="bg-card border border-border rounded-xl p-4 grid gap-3 sm:grid-cols-6">
        <input className={`${input} sm:col-span-2 uppercase`} placeholder="কোড (যেমন EID20)" value={code} onChange={(e) => setCode(e.target.value)} maxLength={30} />
        <select className={input} value={type} onChange={(e) => setType(e.target.value as any)}>
          <option value="fixed">৳ টাকা ছাড়</option>
          <option value="percent">% ছাড়</option>
        </select>
        <input className={input} type="number" placeholder="পরিমাণ" value={value} onChange={(e) => setValue(e.target.value)} />
        <input className={input} type="number" placeholder="সর্বনিম্ন অর্ডার ৳" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
        <input className={input} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} title="মেয়াদ (ঐচ্ছিক)" />
        <button className="sm:col-span-6 py-2 rounded-lg bg-gradient-primary text-primary-foreground font-bold text-sm">কুপন তৈরি করুন</button>
      </form>

      <div className="space-y-2">
        {list.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">এখনো কোনো কুপন নেই</p>}
        {list.map((c) => (
          <div key={c.id} className="flex items-center gap-3 bg-card border border-border rounded-lg p-3">
            <div className="flex-1 min-w-0">
              <p className="font-bold text-foreground flex flex-wrap items-center gap-2">
                {c.code}
                {c.reseller_id && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary">
                    রিসেলার কুপন · {owners.get(c.reseller_id) || c.reseller_id.slice(0, 8)}
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {c.discount_type === "percent" ? `${c.value}% ছাড়` : `৳${c.value} ছাড়`}
                {c.min_order > 0 && ` · সর্বনিম্ন ৳${c.min_order}`}
                {c.expires_at && ` · মেয়াদ ${new Date(c.expires_at).toLocaleDateString("bn-BD")}`}
                {c.reseller_id && ` · ব্যবহার ${c.used_count ?? 0}${c.max_uses ? ` / ${c.max_uses}` : ""}`}
              </p>
            </div>
            <button onClick={() => toggle(c)} className={`px-3 py-1 rounded-full text-xs font-semibold ${c.is_active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
              {c.is_active ? "চালু" : "বন্ধ"}
            </button>
            <button onClick={() => remove(c)} className="p-2 text-destructive"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
