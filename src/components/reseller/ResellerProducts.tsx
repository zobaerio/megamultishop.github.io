import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Trash2, Edit, Package, Upload, X } from "lucide-react";
import BrandSelect from "@/components/product/BrandSelect";

interface MyProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
  stock: number;
  description: string | null;
  images: string[];
  category: string;
  brand: string | null;
  brand_id: string | null;
}

const CATEGORIES = ["fashion", "electronics", "home-living", "beauty", "sports", "books", "groceries", "toys-games"];

export default function ResellerProducts({ userId }: { userId: string }) {
  const [products, setProducts] = useState<MyProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    price: "",
    stock: "1",
    description: "",
    image: "",
    category: "fashion",
    copies: "1",
    brand_id: "",
  });
  const [brandName, setBrandName] = useState<string | null>(null);

  const fetchMine = async () => {
    setLoading(true);
    const { data } = await (supabase as any)
      .from("products")
      .select("id, name, slug, price, stock, description, images, category, brand, brand_id")
      .eq("reseller_id", userId)
      .order("created_at", { ascending: false });
    setProducts((data as any) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchMine();
  }, [userId]);

  const reset = () => {
    setForm({ name: "", price: "", stock: "1", description: "", image: "", category: "fashion", copies: "1", brand_id: "" });
    setBrandName(null);
    setEditingId(null);
    setShowForm(false);
  };

  const handleImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image must be under 2MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, image: reader.result as string }));
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.price) {
      toast.error("Name and price are required");
      return;
    }
    const baseSlug = form.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const basePayload: any = {
      name: form.name.trim(),
      price: Number(form.price),
      stock: Number(form.stock) || 0,
      description: form.description,
      category: form.category,
      images: form.image ? [form.image] : [],
      reseller_id: userId,
      // Step 9: keep the legacy brand text column in sync with the selector.
      brand: form.brand_id ? brandName : null,
    };
    // Step 9: structured brand link — included only when a brand is
    // involved, and written via an untyped call, so saving keeps
    // working before the brands migration is applied.
    const editingProduct = editingId ? products.find((p) => p.id === editingId) : undefined;
    if (form.brand_id || editingProduct?.brand_id) {
      basePayload.brand_id = form.brand_id || null;
    }

    if (editingId) {
      const { error } = await supabase.from("products").update(basePayload).eq("id", editingId);
      if (error) return toast.error(error.message);
      toast.success("Product updated");
    } else {
      const copies = Math.min(5, Math.max(1, Number(form.copies) || 1));
      const rows = Array.from({ length: copies }, (_, i) => ({
        ...basePayload,
        slug: `${baseSlug}-${Date.now().toString(36)}-${i + 1}`,
      }));
      const { error } = await supabase.from("products").insert(rows);
      if (error) return toast.error(error.message);
      toast.success(copies > 1 ? `${copies} copies published!` : "Product added — now live in store!");
    }
    reset();
    fetchMine();
  };

  const handleEdit = (p: MyProduct) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      price: String(p.price),
      stock: String(p.stock),
      description: p.description || "",
      image: p.images?.[0] || "",
      category: p.category,
      copies: "1",
      brand_id: p.brand_id || "",
    });
    setBrandName(p.brand || null);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this product?")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    fetchMine();
  };

  return (
    <div className="bg-card rounded-lg border border-border p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-bold text-foreground flex items-center gap-2">
          <Package className="w-5 h-5 text-primary" /> আমার প্রোডাক্ট ({products.length})
        </h2>
        <button
          onClick={() => (showForm ? reset() : setShowForm(true))}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? "Cancel" : "Add Product"}
        </button>
      </div>

      {showForm && (
        <div className="mb-4 p-4 bg-muted rounded-lg space-y-3">
          <input
            placeholder="পণ্যের নাম"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              placeholder="দাম (৳)"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              className="px-3 py-2 rounded-lg border border-input bg-background text-sm"
            />
            <input
              type="number"
              placeholder="স্টক"
              value={form.stock}
              onChange={(e) => setForm({ ...form, stock: e.target.value })}
              className="px-3 py-2 rounded-lg border border-input bg-background text-sm"
            />
          </div>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <BrandSelect
            value={form.brand_id || null}
            onChange={(id, name) => {
              setForm({ ...form, brand_id: id || "" });
              setBrandName(name);
            }}
          />
          {!editingId && (
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">কয়টি কপি যোগ করবেন? (একই প্রোডাক্ট)</label>
              <select
                value={form.copies}
                onChange={(e) => setForm({ ...form, copies: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n} কপি{n > 1 ? " (auto duplicate)" : ""}</option>
                ))}
              </select>
            </div>
          )}
          <textarea
            placeholder="বিবরণ"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
            rows={3}
          />
          <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-input bg-background text-sm cursor-pointer">
            <Upload className="w-4 h-4" />
            {form.image ? "Image selected ✓" : "Upload image (max 2MB)"}
            <input type="file" accept="image/*" onChange={handleImage} className="hidden" />
          </label>
          {form.image && <img src={form.image} alt="preview" className="w-24 h-24 object-cover rounded" />}
          <button onClick={handleSave} className="w-full px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
            {editingId ? "Update Product" : "Publish Product"}
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground text-center py-6">Loading...</p>
      ) : products.length === 0 ? (
        <div className="text-center py-8">
          <Package className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
          <p className="text-sm text-muted-foreground">এখনও কোনো প্রোডাক্ট যোগ করেননি</p>
          <p className="text-xs text-muted-foreground mt-1">"Add Product" বাটনে ক্লিক করে আপনার প্রথম পণ্য যোগ করুন</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {products.map((p) => (
            <div key={p.id} className="flex gap-3 p-3 rounded-lg bg-muted/50 border border-border">
              <img
                src={p.images?.[0] || "/placeholder.svg"}
                alt={p.name}
                className="w-16 h-16 object-cover rounded flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-foreground text-sm truncate">{p.name}</p>
                <p className="text-xs text-muted-foreground">৳{p.price} • Stock: {p.stock}</p>
                <div className="flex gap-1 mt-1.5">
                  <button onClick={() => handleEdit(p)} className="p-1 rounded hover:bg-background">
                    <Edit className="w-3.5 h-3.5 text-primary" />
                  </button>
                  <button onClick={() => handleDelete(p.id)} className="p-1 rounded hover:bg-background">
                    <Trash2 className="w-3.5 h-3.5 text-destructive" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
