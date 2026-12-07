import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { toast } from "sonner";
import { Download, Link2, Loader2, PackagePlus } from "lucide-react";

const CATEGORIES = [
  "fashion",
  "electronics",
  "home-living",
  "beauty",
  "sports",
  "books",
  "groceries",
  "toys-games",
];

interface Preview {
  name: string;
  price: number;
  priceBdt: number;
  description: string;
  images: string[];
  source: string;
  sourceUrl: string;
}

export default function ImportProductDialog({ onImported }: { onImported?: () => void }) {
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState("fashion");
  const [markup, setMarkup] = useState("20");
  const [rate, setRate] = useState("120");
  const [loading, setLoading] = useState<"preview" | "save" | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);

  const call = async (save: boolean) => {
    if (!url.trim()) {
      toast.error("প্রোডাক্ট লিংক দিন");
      return;
    }
    setLoading(save ? "save" : "preview");
    try {
      const { data, error } = await supabase.functions.invoke("import-product", {
        body: {
          url: url.trim(),
          category,
          markupPercent: Number(markup) || 0,
          bdtRate: Number(rate) || 120,
          save,
        },
      });
      if (error) {
        const details =
          error instanceof FunctionsHttpError ? await error.context.text() : error.message;
        let msg = details;
        try {
          msg = JSON.parse(details)?.error || details;
        } catch {
          /* keep raw */
        }
        toast.error(msg);
        return;
      }
      setPreview(data.product);
      if (save) {
        toast.success("প্রোডাক্ট ইমপোর্ট হয়েছে ও লাইভ হয়েছে!");
        setUrl("");
        onImported?.();
      } else {
        toast.success("প্রিভিউ তৈরি হয়েছে — দেখে নিয়ে সেভ করুন");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="bg-card rounded-lg border border-border p-4 sm:p-5 space-y-3">
      <h2 className="font-display font-bold text-foreground flex items-center gap-2 text-sm sm:text-base">
        <PackagePlus className="w-5 h-5 text-primary" /> Amazon / AliExpress থেকে ইমপোর্ট
      </h2>
      <p className="text-xs text-muted-foreground">
        প্রোডাক্টের লিংক পেস্ট করুন — নাম, দাম, ছবি ও বিবরণ অটো চলে আসবে।
      </p>

      <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-input bg-background">
        <Link2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.amazon.com/dp/... বা https://www.aliexpress.com/item/..."
          className="flex-1 bg-transparent text-sm outline-none min-w-0"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-lg border border-input bg-background text-sm"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="number"
          value={markup}
          onChange={(e) => setMarkup(e.target.value)}
          placeholder="মার্কআপ %"
          className="px-3 py-2 rounded-lg border border-input bg-background text-sm"
        />
        <input
          type="number"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          placeholder="USD → ৳ রেট"
          className="px-3 py-2 rounded-lg border border-input bg-background text-sm"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => call(false)}
          disabled={loading !== null}
          className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-border bg-muted text-foreground text-sm font-medium disabled:opacity-60"
        >
          {loading === "preview" ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          প্রিভিউ
        </button>
        <button
          onClick={() => call(true)}
          disabled={loading !== null}
          className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
        >
          {loading === "save" ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          ইমপোর্ট করুন
        </button>
      </div>

      {preview && (
        <div className="p-3 rounded-lg bg-muted/60 border border-border space-y-2">
          <div className="flex gap-3">
            {preview.images?.[0] && (
              <img
                src={preview.images[0]}
                alt={preview.name}
                loading="lazy"
                className="w-20 h-20 object-cover rounded flex-shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground line-clamp-2">{preview.name}</p>
              <p className="text-xs text-muted-foreground mt-1">
                ৳{preview.priceBdt} {preview.price ? `(≈ $${preview.price})` : ""} •{" "}
                {preview.source}
              </p>
              <p className="text-xs text-muted-foreground">{preview.images?.length || 0} images</p>
            </div>
          </div>
          {preview.description && (
            <p className="text-xs text-muted-foreground line-clamp-3">{preview.description}</p>
          )}
        </div>
      )}
    </div>
  );
}
