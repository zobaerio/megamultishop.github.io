import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Link2,
  Loader2,
  RefreshCw,
  Save,
  Search,
} from "lucide-react";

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

interface AnalyzeResult {
  sourceUrl: string;
  canonicalUrl: string;
  platform: {
    name: string;
    domain: string;
    known: boolean;
    buttonText: string;
    affiliateEnabled: boolean;
  };
  looksLikeProduct: boolean;
  importMethod: "metadata" | "manual";
  importStatus: "success" | "partial" | "manual_required";
  notice: string | null;
  duplicate: { id: string; name: string; slug: string } | null;
  product: {
    name: string;
    description: string;
    images: string[];
    price: number | null;
    currency: string | null;
    brand: string | null;
    category: string | null;
    sku: string | null;
    stock: number | null;
    seller: string | null;
    externalProductId: string | null;
    variations?: Array<{ name: string; options: string[] }>;
  };
}

interface FormState {
  name: string;
  description: string;
  images: string;
  externalPrice: string;
  currency: string;
  rate: string;
  markup: string;
  price: string;
  stock: string;
  category: string;
  brand: string;
  sku: string;
  buttonText: string;
  affiliateUrl: string;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 80) || "product";

const bdt = (extPrice: number | null, currency: string | null, rate: number, markup: number) => {
  if (extPrice === null) return "";
  const base = currency && currency !== "BDT" ? extPrice * rate : extPrice;
  return String(Math.round(base * (1 + markup / 100)));
};

export default function UniversalImportDialog({ onImported }: { onImported?: () => void }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState<"analyze" | "save" | null>(null);
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [manualMode, setManualMode] = useState(false);

  const set = (k: keyof FormState, v: string) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  const buildForm = (r: AnalyzeResult, rate = 120, markup = 20): FormState => {
    const p = r.product;
    return {
      name: p.name || "",
      description: p.description || "",
      images: (p.images || []).join("\n"),
      externalPrice: p.price !== null ? String(p.price) : "",
      currency: p.currency || "USD",
      rate: String(rate),
      markup: String(markup),
      price: bdt(p.price, p.currency, rate, markup),
      stock: p.stock !== null ? String(p.stock) : "10",
      category: CATEGORIES.includes((p.category || "").toLowerCase())
        ? (p.category || "").toLowerCase()
        : "fashion",
      brand: p.brand || "",
      sku: p.sku || "",
      buttonText: r.platform.buttonText || "View Product",
      affiliateUrl: "",
    };
  };

  const analyze = async () => {
    if (!url.trim()) {
      toast.error("প্রোডাক্ট লিংক দিন");
      return;
    }
    setLoading("analyze");
    try {
      const { data, error } = await supabase.functions.invoke("analyze-product-url", {
        body: { url: url.trim() },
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
      const r = data as AnalyzeResult;
      setResult(r);
      setForm(buildForm(r));
      setManualMode(r.importStatus === "manual_required");
      if (r.duplicate) toast.warning(`ডুপ্লিকেট: "${r.duplicate.name}" আগেই আছে`);
      else if (r.importStatus === "success") toast.success(`${r.platform.name} থেকে তথ্য পাওয়া গেছে`);
      else if (r.importStatus === "partial") toast.info("কিছু তথ্য পাওয়া গেছে — বাকিটা পূরণ করুন");
      else toast.error("অটো ইমপোর্ট হয়নি — ম্যানুয়ালি তথ্য দিন");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Analyze failed");
    } finally {
      setLoading(null);
    }
  };

  const recalc = (rate: string, markup: string) => {
    setForm((f) => {
      if (!f) return f;
      const ext = f.externalPrice ? Number(f.externalPrice) : null;
      return {
        ...f,
        rate,
        markup,
        price: bdt(ext, f.currency, Number(rate) || 120, Number(markup) || 0) || f.price,
      };
    });
  };

  const save = async () => {
    if (!result || !form) return;
    if (!form.name.trim()) return toast.error("প্রোডাক্টের নাম দিন");
    const price = Number(form.price);
    if (!price || price <= 0) return toast.error("সঠিক দাম (৳) দিন");

    const images = form.images
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

    setLoading("save");
    try {
      const row = {
        name: form.name.trim().slice(0, 200),
        slug: `${slugify(form.name)}-${Date.now().toString(36)}`,
        price,
        stock: Number(form.stock) || 0,
        category: form.category,
        description: form.description.slice(0, 4000) || null,
        images,
        product_type: "external",
        source_platform: result.platform.name,
        source_domain: result.platform.domain,
        source_url: result.sourceUrl,
        canonical_url: result.canonicalUrl,
        external_product_id: result.product.externalProductId,
        external_seller: result.product.seller,
        external_price: form.externalPrice ? Number(form.externalPrice) : null,
        external_currency: form.currency || null,
        affiliate_url: form.affiliateUrl.trim() || null,
        button_text: form.buttonText.trim() || result.platform.buttonText,
        brand: form.brand.trim() || null,
        sku: form.sku.trim() || null,
        import_method: manualMode ? "manual" : result.importMethod,
        import_status: "success",
        imported_at: new Date().toISOString(),
        last_synced_at: new Date().toISOString(),
      };

      const { error } = await supabase.from("products").insert(row as never);
      if (error) throw error;
      toast.success("প্রোডাক্ট ইমপোর্ট হয়েছে ও লাইভ হয়েছে!");
      setUrl("");
      setResult(null);
      setForm(null);
      onImported?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setLoading(null);
    }
  };

  const statusChip = () => {
    if (!result) return null;
    const map = {
      success: { icon: CheckCircle2, cls: "bg-primary/10 text-primary", label: "Auto import ready" },
      partial: { icon: AlertTriangle, cls: "bg-accent/20 text-accent-foreground", label: "Partial data" },
      manual_required: { icon: AlertTriangle, cls: "bg-destructive/10 text-destructive", label: "Manual entry" },
    } as const;
    const s = map[result.importStatus];
    const Icon = s.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium ${s.cls}`}>
        <Icon className="w-3 h-3" /> {s.label}
      </span>
    );
  };

  const field = (
    label: string,
    key: keyof FormState,
    opts: { type?: string; textarea?: boolean; placeholder?: string } = {},
  ) => (
    <label className="block">
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      {opts.textarea ? (
        <textarea
          value={form?.[key] ?? ""}
          onChange={(e) => set(key, e.target.value)}
          rows={3}
          placeholder={opts.placeholder}
          className="mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
        />
      ) : (
        <input
          type={opts.type || "text"}
          value={form?.[key] ?? ""}
          onChange={(e) => set(key, e.target.value)}
          placeholder={opts.placeholder}
          className="mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
        />
      )}
    </label>
  );

  return (
    <div className="bg-card rounded-lg border border-border p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-display font-bold text-foreground flex items-center gap-2 text-sm sm:text-base">
          <Globe className="w-5 h-5 text-primary" /> Universal Product Import
        </h2>
        {statusChip()}
      </div>
      <p className="text-xs text-muted-foreground">
        যেকোনো মার্কেটপ্লেসের প্রোডাক্ট লিংক পেস্ট করুন (Daraz, Amazon, AliExpress, eBay, Etsy,
        Walmart, বা যেকোনো অনলাইন শপ) — প্ল্যাটফর্ম অটো ডিটেক্ট হবে।
      </p>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-input bg-background flex-1">
          <Link2 className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && analyze()}
            placeholder="https://www.daraz.com.bd/products/... বা যেকোনো প্রোডাক্ট লিংক"
            className="flex-1 bg-transparent text-sm outline-none min-w-0"
          />
        </div>
        <button
          onClick={analyze}
          disabled={loading !== null}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
        >
          {loading === "analyze" ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Search className="w-4 h-4" />
          )}
          Analyze
        </button>
      </div>

      {result && (
        <div className="space-y-3">
          <div className="p-3 rounded-lg bg-muted/60 border border-border space-y-1">
            <p className="text-xs text-foreground font-medium">
              {result.platform.name}{" "}
              <span className="text-muted-foreground font-normal">({result.platform.domain})</span>
            </p>
            <p className="text-[11px] text-muted-foreground break-all">{result.canonicalUrl}</p>
            <p className="text-[11px] text-muted-foreground">
              Import method: {manualMode ? "manual" : result.importMethod}
              {!result.looksLikeProduct && " • এই লিংকটি প্রোডাক্ট পেজ নাও হতে পারে"}
            </p>
            {result.notice && <p className="text-[11px] text-destructive">{result.notice}</p>}
            {result.duplicate && (
              <p className="text-[11px] text-accent-foreground">
                ইতিমধ্যে আছে: {result.duplicate.name}
              </p>
            )}
          </div>

          {form?.images && (
            <div className="flex gap-2 overflow-x-auto">
              {form.images
                .split(/[\n,]/)
                .map((s) => s.trim())
                .filter(Boolean)
                .slice(0, 6)
                .map((src) => (
                  <img
                    key={src}
                    src={src}
                    alt={form.name}
                    loading="lazy"
                    className="w-16 h-16 object-cover rounded border border-border flex-shrink-0"
                  />
                ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-foreground">তথ্য এডিট করুন</p>
            <button
              onClick={() => setManualMode((m) => !m)}
              className="text-[11px] px-2 py-1 rounded border border-border text-muted-foreground"
            >
              {manualMode ? "Auto data" : "Manual fallback"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {field("প্রোডাক্টের নাম", "name")}
            <label className="block">
              <span className="text-[11px] font-medium text-muted-foreground">ক্যাটাগরি</span>
              <select
                value={form?.category ?? "fashion"}
                onChange={(e) => set("category", e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            {field("External দাম", "externalPrice", { type: "number" })}
            {field("Currency", "currency")}
            <label className="block">
              <span className="text-[11px] font-medium text-muted-foreground">USD → ৳ রেট</span>
              <input
                type="number"
                value={form?.rate ?? ""}
                onChange={(e) => recalc(e.target.value, form?.markup ?? "0")}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-muted-foreground">মার্কআপ %</span>
              <input
                type="number"
                value={form?.markup ?? ""}
                onChange={(e) => recalc(form?.rate ?? "120", e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
              />
            </label>
            {field("বিক্রয় দাম (৳)", "price", { type: "number" })}
            {field("স্টক", "stock", { type: "number" })}
            {field("ব্র্যান্ড", "brand")}
            {field("SKU", "sku")}
            {field("Button text", "buttonText", { placeholder: "Buy on Daraz" })}
            {field("Affiliate URL (optional)", "affiliateUrl", { placeholder: "https://..." })}
          </div>
          {field("বিবরণ", "description", { textarea: true })}
          {field("ছবির লিংক (প্রতি লাইনে একটি)", "images", { textarea: true })}

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={analyze}
              disabled={loading !== null}
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-border bg-muted text-foreground text-sm font-medium disabled:opacity-60"
            >
              {loading === "analyze" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              Retry
            </button>
            <button
              onClick={save}
              disabled={loading !== null}
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
            >
              {loading === "save" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Product
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
