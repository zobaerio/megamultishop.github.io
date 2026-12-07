import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Store, Save } from "lucide-react";

export default function ShopNameEditor({ userId }: { userId: string }) {
  const [shopName, setShopName] = useState("");
  const [original, setOriginal] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("shop_name")
        .eq("user_id", userId)
        .single();
      const name = (data as any)?.shop_name || "";
      setShopName(name);
      setOriginal(name);
    })();
  }, [userId]);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ shop_name: shopName.trim() })
      .eq("user_id", userId);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Shop name saved!");
    setOriginal(shopName.trim());
  };

  return (
    <div className="bg-card rounded-lg border border-border p-5">
      <h2 className="font-display font-bold text-foreground mb-3 flex items-center gap-2">
        <Store className="w-5 h-5 text-primary" /> আমার শপের নাম
      </h2>
      <div className="flex gap-2">
        <input
          value={shopName}
          onChange={(e) => setShopName(e.target.value)}
          placeholder="যেমন: রহিমের ফ্যাশন হাউজ"
          maxLength={60}
          className="flex-1 px-3 py-2 rounded-lg border border-input bg-background text-sm"
        />
        <button
          onClick={save}
          disabled={saving || shopName.trim() === original}
          className="flex items-center gap-1 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
        >
          <Save className="w-4 h-4" /> Save
        </button>
      </div>
      <p className="text-xs text-muted-foreground mt-2">
        আপনার শপের নাম প্রোফাইল এবং প্রোডাক্ট পেজে দেখানো হবে।
      </p>
    </div>
  );
}
