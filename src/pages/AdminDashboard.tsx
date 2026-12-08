import { useEffect, useState, useCallback } from "react";
import { categories } from "@/data/categories";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Package, ShoppingCart, Users, DollarSign, LogOut, Image,
  UserCheck, Plus, Pencil, Trash2, X, Check, XCircle, Bell,
  ChevronLeft, Upload, Search, CheckSquare, Square,
  Loader2, Star, MessageSquare, ExternalLink, CreditCard, Ticket, Boxes
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import BackButton from "@/components/ui/BackButton";
import ImportProductDialog from "@/components/import/ImportProductDialog";
import UniversalImportDialog from "@/components/import/UniversalImportDialog";
import CouponsTab from "@/components/admin/CouponsTab";
import InventoryTab from "@/components/admin/InventoryTab";
import ResellerPayoutStats from "@/components/admin/ResellerPayoutStats";
import InvoiceButton from "@/components/orders/InvoiceButton";
import { ORDER_STATUSES, ORDER_STATUS_LABELS, ORDER_STATUS_COLORS } from "@/lib/orderStatus";

type Tab = "dashboard" | "products" | "inventory" | "orders" | "payments" | "coupons" | "banners" | "resellers" | "notifications" | "reviews";


export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user, isAdmin, loading, rolesLoaded, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");

  useEffect(() => {
    if (!loading && rolesLoaded && (!user || !isAdmin)) {
      navigate("/");
      toast.error("Admin access required");
    }
  }, [loading, rolesLoaded, user, isAdmin, navigate]);

  if (loading || !rolesLoaded)
    return (
      <div className="min-h-screen bg-background">
        <div className="p-6 space-y-4">
          <Skeleton className="h-10 w-48" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {Array.from({length: 3}).map((_, i) => <Skeleton key={i} className="h-28 rounded-lg" />)}
          </div>
        </div>
      </div>
    );
  if (!isAdmin) return null;

  const handleLogout = async () => {
    await signOut();
    navigate("/");
  };

  const tabs = [
    { id: "dashboard" as Tab, label: "Dashboard", icon: DollarSign },
    { id: "products" as Tab, label: "Products", icon: Package },
    { id: "inventory" as Tab, label: "Inventory", icon: Boxes },
    { id: "orders" as Tab, label: "Orders", icon: ShoppingCart },
    { id: "payments" as Tab, label: "Payments", icon: CreditCard },
    { id: "coupons" as Tab, label: "Coupons", icon: Ticket },

    { id: "banners" as Tab, label: "Banners", icon: Image },
    { id: "resellers" as Tab, label: "Resellers", icon: UserCheck },
    { id: "notifications" as Tab, label: "Notifications", icon: Bell },
    { id: "reviews" as Tab, label: "Reviews", icon: MessageSquare },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="min-w-0">
        <div className="px-3 sm:px-6 pt-3">
          <BackButton />
        </div>
        <header className="sticky top-0 z-30 bg-card border-b border-border">
          <div className="px-4 py-3 flex items-center gap-3">
            <div className="mr-auto">
              <h1 className="text-base font-display font-bold text-foreground">Admin Panel</h1>
              <p className="text-[11px] text-muted-foreground">Mega Multi Shop</p>
            </div>
            <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
          <nav className="flex items-center gap-1 overflow-x-auto px-3 pb-2">
            {tabs.map((tab) => (
              <div key={tab.id} className="flex items-center gap-1">
                <button
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                    activeTab === tab.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
                {tab.id === "payments" && <LivePaymentStat onClick={() => setActiveTab("payments")} />}
              </div>
            ))}
          </nav>
        </header>

        <div className="p-3 sm:p-6">
          {activeTab === "dashboard" && <DashboardTab />}
          {activeTab === "products" && <ProductsTab />}
          {activeTab === "inventory" && <InventoryTab />}
          {activeTab === "orders" && <OrdersTab />}
          {activeTab === "payments" && <PaymentsTab />}
          {activeTab === "coupons" && <CouponsTab />}

          {activeTab === "banners" && <BannersTab />}
          {activeTab === "resellers" && <ResellersTab />}
          {activeTab === "notifications" && <NotificationsTab />}
          {activeTab === "reviews" && <ReviewsTab />}
        </div>
      </div>
    </div>
  );
}

/* ── Live payment stat chip (auto-updating) ── */
function LivePaymentStat({ onClick }: { onClick: () => void }) {
  const [stat, setStat] = useState({ today: 0, total: 0, pending: 0, loading: true });

  const load = useCallback(async () => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const { data } = await supabase
      .from("orders")
      .select("total, payment_amount, payment_status, payment_verified_at, created_at")
      .neq("payment_method", "cod")
      .limit(2000);
    let today = 0, total = 0, pending = 0;
    (data || []).forEach((o: any) => {
      const amt = Number(o.payment_amount ?? o.total ?? 0);
      if (o.payment_status === "paid") {
        total += amt;
        const when = new Date(o.payment_verified_at || o.created_at);
        if (when >= startOfDay) today += amt;
      } else if (o.payment_status !== "failed") {
        pending += amt;
      }
    });
    setStat({ today, total, pending, loading: false });
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel("live-payment-stat")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => load())
      .subscribe();
    const timer = setInterval(load, 30000);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(timer);
    };
  }, [load]);

  const fmt = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

  return (
    <button
      onClick={onClick}
      title="আজকের ভেরিফাইড পেমেন্ট • মোট ভেরিফাইড • পেন্ডিং"
      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-muted/40 hover:border-primary transition-colors whitespace-nowrap"
    >
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-60 animate-ping" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
      </span>
      {stat.loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
      ) : (
        <span className="flex items-center gap-2 text-[11px] leading-tight">
          <span className="flex flex-col items-start">
            <span className="text-muted-foreground">আজ</span>
            <span className="font-bold text-success">{fmt(stat.today)}</span>
          </span>
          <span className="flex flex-col items-start">
            <span className="text-muted-foreground">মোট</span>
            <span className="font-bold text-primary">{fmt(stat.total)}</span>
          </span>
          <span className="flex flex-col items-start">
            <span className="text-muted-foreground">পেন্ডিং</span>
            <span className="font-bold text-warning">{fmt(stat.pending)}</span>
          </span>
        </span>
      )}
    </button>
  );
}

/* ── Skeleton helpers ── */
function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-28 rounded-lg" />
      ))}
    </div>
  );
}

function ListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-16 rounded-lg" />
      ))}
    </div>
  );
}

/* ── Dashboard ── */
function DashboardTab() {
  const [stats, setStats] = useState({ products: 0, orders: 0, revenue: 0, externalClicks: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [{ count: pc }, { count: oc }, { data: rev }, { count: ec }] = await Promise.all([
        supabase.from("products").select("*", { count: "exact", head: true }),
        supabase.from("orders").select("*", { count: "exact", head: true }),
        supabase.from("orders").select("total").eq("order_status", "delivered"),
        supabase.from("external_clicks").select("*", { count: "exact", head: true }),
      ]);
      const revenue = rev?.reduce((s: number, o: any) => s + Number(o.total), 0) || 0;
      setStats({ products: pc || 0, orders: oc || 0, revenue, externalClicks: ec || 0 });
      setLoading(false);
    })();
  }, []);

  if (loading) return <CardSkeleton />;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
      {[
        { label: "Products", value: stats.products, icon: Package, color: "text-primary" },
        { label: "Orders", value: stats.orders, icon: ShoppingCart, color: "text-success" },
        { label: "Revenue", value: `৳${stats.revenue.toLocaleString()}`, icon: DollarSign, color: "text-accent" },
        { label: "External Clicks", value: stats.externalClicks, icon: ExternalLink, color: "text-primary" },
      ].map((s) => (
        <div key={s.label} className="bg-card rounded-lg border border-border p-4 sm:p-5 shadow-card">
          <s.icon className={`w-5 h-5 sm:w-6 sm:h-6 ${s.color} mb-2`} />
          <p className="text-xl sm:text-2xl font-bold text-foreground">{s.value}</p>
          <p className="text-xs sm:text-sm text-muted-foreground">{s.label}</p>
        </div>
      ))}
    </div>
  );
}

/* ── Sample Products for Auto-Add ── */
const SAMPLE_PRODUCTS = [
  { name: "Wireless Bluetooth Earbuds Pro", cat: "electronics", price: 1200, dp: 899 },
  { name: "Smart Watch Ultra Fit", cat: "electronics", price: 3500, dp: 2799 },
  { name: "USB-C Fast Charger 65W", cat: "electronics", price: 800, dp: 599 },
  { name: "Portable Power Bank 20000mAh", cat: "electronics", price: 1500, dp: 1199 },
  { name: "Mechanical Gaming Keyboard RGB", cat: "electronics", price: 2500, dp: 1999 },
  { name: "Wireless Mouse Ergonomic", cat: "electronics", price: 650, dp: 499 },
  { name: "HD Webcam 1080p", cat: "electronics", price: 1800, dp: 1399 },
  { name: "Bluetooth Speaker Waterproof", cat: "electronics", price: 2200, dp: null },
  { name: "Premium Cotton T-Shirt", cat: "fashion", price: 450, dp: 350 },
  { name: "Slim Fit Denim Jeans", cat: "fashion", price: 1800, dp: 1399 },
  { name: "Casual Sneakers Comfort", cat: "fashion", price: 2500, dp: 1899 },
  { name: "Leather Belt Classic Brown", cat: "fashion", price: 600, dp: 450 },
  { name: "Aviator Sunglasses UV400", cat: "fashion", price: 800, dp: null },
  { name: "Running Shoes Breathable", cat: "fashion", price: 3200, dp: 2499 },
  { name: "Cotton Polo Shirt Premium", cat: "fashion", price: 750, dp: 599 },
  { name: "Bedsheet Set 100% Cotton", cat: "home-living", price: 1200, dp: 899 },
  { name: "Memory Foam Pillow Comfort", cat: "home-living", price: 900, dp: 699 },
  { name: "LED Table Lamp Modern", cat: "home-living", price: 1100, dp: 849 },
  { name: "Stainless Steel Water Bottle", cat: "home-living", price: 400, dp: 299 },
  { name: "Non-Stick Cookware Set 5pc", cat: "home-living", price: 3500, dp: 2799 },
  { name: "Kitchen Knife Set Premium", cat: "home-living", price: 1500, dp: null },
  { name: "Vacuum Cleaner Cordless", cat: "home-living", price: 8500, dp: 6999 },
  { name: "Face Wash Gentle Cleanser", cat: "beauty", price: 350, dp: 249 },
  { name: "Moisturizer SPF 30", cat: "beauty", price: 500, dp: 399 },
  { name: "Vitamin C Serum Glow", cat: "beauty", price: 800, dp: 599 },
  { name: "Hair Oil Argan Organic", cat: "beauty", price: 650, dp: null },
  { name: "Lipstick Matte Long Lasting", cat: "beauty", price: 400, dp: 299 },
  { name: "Makeup Brush Set 12pc", cat: "beauty", price: 1200, dp: 899 },
  { name: "Sunscreen Gel SPF 50", cat: "beauty", price: 450, dp: 349 },
  { name: "Yoga Mat Non-Slip Premium", cat: "sports", price: 900, dp: 699 },
  { name: "Resistance Bands Set 5pc", cat: "sports", price: 500, dp: 399 },
  { name: "Dumbbell Set Adjustable", cat: "sports", price: 3500, dp: 2799 },
  { name: "Football Official Size 5", cat: "sports", price: 1200, dp: null },
  { name: "Cricket Bat English Willow", cat: "sports", price: 5500, dp: 4499 },
  { name: "Swimming Goggles Anti-Fog", cat: "sports", price: 600, dp: 449 },
  { name: "Fitness Tracker Band Smart", cat: "sports", price: 2000, dp: 1599 },
  { name: "Bengali Novel Collection Box", cat: "books", price: 800, dp: 599 },
  { name: "English Grammar Guide Book", cat: "books", price: 350, dp: null },
  { name: "Self-Help Best Seller 2024", cat: "books", price: 500, dp: 399 },
  { name: "Programming Basics Python", cat: "books", price: 650, dp: 499 },
  { name: "Cooking Recipe Book Bengali", cat: "books", price: 400, dp: 299 },
  { name: "Basmati Rice Premium 5kg", cat: "groceries", price: 800, dp: 699 },
  { name: "Mustard Oil Pure 1L", cat: "groceries", price: 250, dp: null },
  { name: "Green Tea Organic 100 Bags", cat: "groceries", price: 450, dp: 349 },
  { name: "Honey Pure Raw 500g", cat: "groceries", price: 500, dp: 399 },
  { name: "Mixed Nuts Dry Fruits 500g", cat: "groceries", price: 1200, dp: 899 },
  { name: "Building Blocks 500pc Set", cat: "toys-games", price: 1500, dp: 1199 },
  { name: "RC Car Off-Road Monster", cat: "toys-games", price: 2500, dp: 1999 },
  { name: "Puzzle 1000 Pieces Art", cat: "toys-games", price: 800, dp: null },
  { name: "Science Experiment Kit Kids", cat: "toys-games", price: 1200, dp: 899 },
];

/* ── Products with Bulk Operations ── */
function ProductsTab() {
  const [products, setProducts] = useState<any[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 20;
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ name: "", slug: "", price: "", discount_price: "", stock: "", category: "", description: "", sizes: "", copies: "1" });
  const [imageFiles, setImageFiles] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoadingProducts(true);
    const { data } = await supabase.from("products").select("*").order("created_at", { ascending: false });
    if (data) setProducts(data);
    setLoadingProducts(false);
  }, []);

  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  // Realtime subscription for products
  useEffect(() => {
    const channel = supabase
      .channel('admin-products')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
        fetchProducts();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchProducts]);

  const resetForm = () => {
    setForm({ name: "", slug: "", price: "", discount_price: "", stock: "", category: "", description: "", sizes: "", copies: "1" });
    setImageFiles([]);
    setEditing(null);
    setShowForm(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    setUploading(true);
    const promises = Array.from(files).map((file) =>
      new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      })
    );
    Promise.all(promises).then((results) => {
      setImageFiles((prev) => [...prev, ...results]);
      setUploading(false);
    });
  };

  const removeImage = (index: number) => setImageFiles((prev) => prev.filter((_, i) => i !== index));

  const handleSave = async () => {
    const slug = form.slug || form.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    const sizesArray = form.sizes ? form.sizes.split(",").map(s => s.trim()).filter(Boolean) : [];
    const payload = {
      name: form.name, slug,
      price: Number(form.price) || 0,
      discount_price: form.discount_price ? Number(form.discount_price) : null,
      stock: Number(form.stock) || 0,
      category: form.category, description: form.description,
      images: imageFiles.length > 0 ? imageFiles : [],
      sizes: sizesArray,
    };
    if (editing) {
      const { error } = await supabase.from("products").update(payload).eq("id", editing.id);
      if (error) toast.error(error.message);
      else { toast.success("Product updated"); resetForm(); }
    } else {
      const copies = Math.min(5, Math.max(1, Number(form.copies) || 1));
      const ts = Date.now().toString(36);
      const rows = Array.from({ length: copies }, (_, i) => ({
        ...payload,
        slug: copies > 1 ? `${slug}-${ts}-${i + 1}` : slug,
      }));
      const { error } = await supabase.from("products").insert(rows);
      if (error) toast.error(error.message);
      else { toast.success(copies > 1 ? `${copies} copies created!` : "Product created"); resetForm(); }
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this product?")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) toast.error(error.message);
    else toast.success("Deleted");
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Delete ${selectedIds.size} products?`)) return;
    const ids = Array.from(selectedIds);
    const { error } = await supabase.from("products").delete().in("id", ids);
    if (error) toast.error(error.message);
    else { toast.success(`${ids.length} products deleted`); setSelectedIds(new Set()); }
  };

  const handleAutoAdd50 = async () => {
    if (!confirm("50টি প্রোডাক্ট অটোমেটিক অ্যাড হবে। Continue?")) return;
    setBulkLoading(true);
    try {
      const ts = Date.now().toString(36);
      const prepared = SAMPLE_PRODUCTS.map((item, i) => ({
        name: item.name,
        slug: item.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "") + "-" + ts + i,
        price: item.price, discount_price: item.dp,
        stock: Math.floor(Math.random() * 150) + 10,
        category: item.cat,
        description: `High quality ${item.name}. Best price guaranteed with fast delivery across Bangladesh.`,
        images: [],
        rating: Math.round((3.5 + Math.random() * 1.5) * 10) / 10,
        review_count: Math.floor(Math.random() * 300) + 5,
      }));
      const { error } = await supabase.from("products").insert(prepared);
      if (error) toast.error(error.message);
      else toast.success("50টি প্রোডাক্ট সফলভাবে অ্যাড হয়েছে!");
    } catch (err: any) {
      toast.error("Error: " + err.message);
    }
    setBulkLoading(false);
  };

  const startEdit = (p: any) => {
    setForm({
      name: p.name, slug: p.slug, price: String(p.price),
      discount_price: p.discount_price ? String(p.discount_price) : "",
      stock: String(p.stock), category: p.category, description: p.description || "",
      sizes: (p.sizes || []).join(", "),
      copies: "1",
    });
    setImageFiles(p.images || []);
    setEditing(p);
    setShowForm(true);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === paginatedProducts.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(paginatedProducts.map(p => p.id)));
  };

  const filtered = products.filter(p =>
    !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.category.toLowerCase().includes(search.toLowerCase())
  );

  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginatedProducts = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  useEffect(() => { setCurrentPage(1); }, [search]);

  return (
    <div>
      <div className="mb-4">
        <UniversalImportDialog onImported={fetchProducts} />
      </div>
      <div className="mb-4">
        <ImportProductDialog onImported={fetchProducts} />
      </div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        <h2 className="text-base sm:text-lg font-display font-bold text-foreground">Products ({products.length})</h2>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { resetForm(); setShowForm(true); }} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs sm:text-sm font-medium">
            <Plus className="w-4 h-4" /> Add
          </button>
          <button onClick={handleAutoAdd50} disabled={bulkLoading}
            className="flex items-center gap-1 px-3 py-2 rounded-lg bg-accent text-accent-foreground text-xs sm:text-sm font-medium disabled:opacity-50">
            {bulkLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            50 Product Add
          </button>
          {selectedIds.size > 0 && (
            <button onClick={handleBulkDelete} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-destructive text-destructive-foreground text-xs sm:text-sm font-medium">
              <Trash2 className="w-4 h-4" /> Delete ({selectedIds.size})
            </button>
          )}
        </div>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products..."
          className="w-full pl-9 pr-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-lg p-4 mb-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-foreground text-sm">{editing ? "Edit Product" : "New Product"}</h3>
            <button onClick={resetForm}><X className="w-5 h-5" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { key: "name", label: "Name", type: "text" },
              { key: "slug", label: "Slug", type: "text" },
              { key: "price", label: "Price (BDT)", type: "number" },
              { key: "discount_price", label: "Discount Price", type: "number" },
              { key: "stock", label: "Stock", type: "number" },
            ].map((f) => (
              <div key={f.key}>
                <label className="block text-xs font-medium text-muted-foreground mb-1">{f.label}</label>
                <input type={f.type} value={(form as any)[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
            ))}
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="">Select Category</option>
                {categories.map((cat) => (<option key={cat.id} value={cat.slug}>{cat.icon} {cat.name}</option>))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Description</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" rows={3} />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Sizes (comma separated, e.g. S, M, L, XL, XXL)</label>
            <input value={form.sizes} onChange={(e) => setForm({ ...form, sizes: e.target.value })}
              placeholder="S, M, L, XL, XXL"
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Images</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {imageFiles.map((img, i) => (
                <div key={i} className="relative w-16 h-16 rounded-lg border border-border overflow-hidden group">
                  <img src={img} alt="" className="w-full h-full object-cover" />
                  <button onClick={() => removeImage(i)} className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-destructive text-destructive-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              <label className="w-16 h-16 rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer hover:border-primary transition-colors">
                <Plus className="w-4 h-4 text-muted-foreground" />
                <span className="text-[9px] text-muted-foreground">{uploading ? "..." : "Add"}</span>
                <input type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
          </div>
          {!editing && (
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">কয়টি কপি যোগ করবেন? (একই প্রোডাক্ট)</label>
              <select value={form.copies} onChange={(e) => setForm({ ...form, copies: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n} কপি{n > 1 ? " (auto duplicate)" : ""}</option>
                ))}
              </select>
            </div>
          )}
          <button onClick={handleSave} className="px-5 py-2 rounded-lg bg-primary text-primary-foreground font-medium text-sm">
            {editing ? "Update" : "Create"}
          </button>
        </div>
      )}

      {loadingProducts ? <ListSkeleton count={8} /> : (
        <>
          <div className="block lg:hidden space-y-2">
            {paginatedProducts.length > 0 && (
              <button onClick={toggleAll} className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
                {selectedIds.size === paginatedProducts.length ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                Select All
              </button>
            )}
            {paginatedProducts.map((p) => (
              <div key={p.id} className="bg-card border border-border rounded-lg p-3 flex items-center gap-3">
                <button onClick={() => toggleSelect(p.id)} className="flex-shrink-0">
                  {selectedIds.has(p.id) ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4 text-muted-foreground" />}
                </button>
                {p.images?.[0] ? (
                  <img src={p.images[0]} alt={p.name} className="w-12 h-12 rounded object-cover flex-shrink-0" />
                ) : (
                  <div className="w-12 h-12 rounded bg-muted flex items-center justify-center flex-shrink-0">
                    <Package className="w-5 h-5 text-muted-foreground" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground text-sm truncate">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.category} • Stock: {p.stock}</p>
                  <p className="text-sm font-medium text-primary">
                    {p.discount_price ? (<><span className="line-through text-muted-foreground mr-1">৳{p.price}</span>৳{p.discount_price}</>) : `৳${p.price}`}
                  </p>
                </div>
                <div className="flex flex-col gap-1">
                  <button onClick={() => startEdit(p)} className="p-1.5 rounded bg-primary/10 text-primary"><Pencil className="w-3.5 h-3.5" /></button>
                  <button onClick={() => handleDelete(p.id)} className="p-1.5 rounded bg-destructive/10 text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden lg:block bg-card border border-border rounded-lg overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="p-3 w-10">
                    <button onClick={toggleAll}>
                      {selectedIds.size === paginatedProducts.length && paginatedProducts.length > 0 ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4 text-muted-foreground" />}
                    </button>
                  </th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Image</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Name</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Category</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Price</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Stock</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedProducts.map((p) => (
                  <tr key={p.id} className={`border-b border-border last:border-0 ${selectedIds.has(p.id) ? "bg-primary/5" : ""}`}>
                    <td className="p-3">
                      <button onClick={() => toggleSelect(p.id)}>
                        {selectedIds.has(p.id) ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4 text-muted-foreground" />}
                      </button>
                    </td>
                    <td className="p-3">
                      {p.images?.[0] ? (
                        <img src={p.images[0]} alt={p.name} className="w-10 h-10 rounded object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded bg-muted flex items-center justify-center">
                          <Package className="w-4 h-4 text-muted-foreground" />
                        </div>
                      )}
                    </td>
                    <td className="p-3 font-medium text-foreground">{p.name}</td>
                    <td className="p-3 text-muted-foreground">{p.category}</td>
                    <td className="p-3">
                      {p.discount_price ? (
                        <><span className="line-through text-muted-foreground mr-1">৳{p.price}</span><span className="text-primary font-medium">৳{p.discount_price}</span></>
                      ) : <span>৳{p.price}</span>}
                    </td>
                    <td className="p-3">{p.stock}</td>
                    <td className="p-3">
                      <div className="flex gap-1">
                        <button onClick={() => startEdit(p)} className="p-1.5 rounded bg-primary/10 text-primary hover:bg-primary/20"><Pencil className="w-4 h-4" /></button>
                        <button onClick={() => handleDelete(p.id)} className="p-1.5 rounded bg-destructive/10 text-destructive hover:bg-destructive/20"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {paginatedProducts.length === 0 && (
                  <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No products found</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 px-1">
              <p className="text-xs text-muted-foreground">Page {currentPage} of {totalPages} ({filtered.length} products)</p>
              <div className="flex items-center gap-1">
                <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                  className="px-3 py-1.5 rounded-lg border border-input text-sm font-medium disabled:opacity-40 hover:bg-muted transition-colors">Previous</button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let page: number;
                  if (totalPages <= 5) page = i + 1;
                  else if (currentPage <= 3) page = i + 1;
                  else if (currentPage >= totalPages - 2) page = totalPages - 4 + i;
                  else page = currentPage - 2 + i;
                  return (
                    <button key={page} onClick={() => setCurrentPage(page)}
                      className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${currentPage === page ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{page}</button>
                  );
                })}
                <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                  className="px-3 py-1.5 rounded-lg border border-input text-sm font-medium disabled:opacity-40 hover:bg-muted transition-colors">Next</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ── Orders ── */
function AdminNoteEditor({ order }: { order: any }) {
  const [note, setNote] = useState(order.admin_note || "");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setNote(order.admin_note || "");
  }, [order.id, order.admin_note]);
  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("orders")
      // admin_note is newer than the generated DB types
      .update({ admin_note: note || null } as any)
      .eq("id", order.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Note saved");
  };
  return (
    <div className="mt-3 border-t border-border pt-3">
      <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Admin Note (invoice-এ দেখা যাবে)</p>
      <div className="flex gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Customer requested evening delivery"
          className="min-w-0 flex-1 rounded border border-input bg-background px-2 py-1.5 text-xs"
        />
        <button
          onClick={save}
          disabled={saving}
          className="shrink-0 rounded bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground disabled:opacity-60"
        >
          {saving ? "..." : "Save"}
        </button>
      </div>
    </div>
  );
}

function OrdersTab() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const fetchOrders = useCallback(async () => {
    const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false });
    if (data) setOrders(data);
    setLoading(false);
  }, []);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  // Realtime subscription for orders
  useEffect(() => {
    const channel = supabase
      .channel('admin-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          toast.info(`🛒 নতুন অর্ডার এসেছে! ${(payload.new as any).full_name}`);
        }
        fetchOrders();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchOrders]);

  const updateStatus = async (id: string, field: string, value: string) => {
    const { error } = await supabase.from("orders").update({ [field]: value }).eq("id", id);
    if (error) toast.error(error.message);
    else {
      setOrders(orders.map((o) => (o.id === id ? { ...o, [field]: value } : o)));
      if (selectedOrder?.id === id) setSelectedOrder((prev: any) => ({ ...prev, [field]: value }));
      const o = orders.find((x) => x.id === id);
      const texts: Record<string, string> = {
        confirmed: "আপনার অর্ডারটি কনফার্ম হয়েছে ✅",
        processing: "আপনার অর্ডারটি প্রসেসিং চলছে 📦",
        packed: "আপনার অর্ডারটি প্যাক করা হয়েছে 📦 শীঘ্রই পাঠানো হবে।",
        shipped: "আপনার অর্ডারটি পাঠানো হয়েছে 🚚 শীঘ্রই পৌঁছে যাবে।",
        out_for_delivery: "আপনার অর্ডারটি ডেলিভারির জন্য বেরিয়েছে 🛵 আজই পৌঁছে যাবে।",
        delivered: "আপনার অর্ডারটি ডেলিভারি হয়েছে 🎉 কেনাকাটার জন্য ধন্যবাদ!",
        returned: "আপনার অর্ডারটি রিটার্ন হিসেবে গ্রহণ করা হয়েছে ↩️",
        refunded: "আপনার অর্ডারের টাকা ফেরত দেওয়া হয়েছে 💰",
      };
      if (field === "order_status" && o?.phone && texts[value]) {
        const digits = String(o.phone).replace(/\D/g, "");
        const intl = digits.startsWith("880") ? digits : `88${digits}`;
        const msg = `প্রিয় ${o.full_name},\n${texts[value]}\nট্র্যাকিং আইডি: ${o.tracking_id}\nট্র্যাক করুন: ${window.location.origin}/track-order\n— Mega Multi Shop`;
        toast.success("Updated — কাস্টমারকে জানান", {
          duration: 15000,
          action: { label: "WhatsApp", onClick: () => window.open(`https://wa.me/${intl}?text=${encodeURIComponent(msg)}`, "_blank") },
          cancel: { label: "SMS", onClick: () => { window.location.href = `sms:${digits}?body=${encodeURIComponent(msg)}`; } },
        });
      } else {
        toast.success("Updated");
      }
    }
  };

  const viewOrder = async (order: any) => {
    setSelectedOrder(order);
    setLoadingItems(true);
    const { data } = await supabase.from("order_items").select("*").eq("order_id", order.id);
    setOrderItems(data || []);
    setLoadingItems(false);
  };

  const statusColors: Record<string, string> = ORDER_STATUS_COLORS;

  const filtered = orders.filter((o) => {
    const q = search.toLowerCase();
    const matchesSearch = !q ||
      (o.tracking_id || "").toLowerCase().includes(q) ||
      o.full_name.toLowerCase().includes(q) ||
      o.phone.includes(q) ||
      o.id.toLowerCase().includes(q);
    const matchesStatus = !statusFilter || o.order_status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (loading) return <ListSkeleton count={6} />;

  if (selectedOrder) {
    const o = selectedOrder;
    return (
      <div>
        <button onClick={() => setSelectedOrder(null)} className="flex items-center gap-1 text-sm text-primary hover:underline mb-4">
          <ChevronLeft className="w-4 h-4" /> Back to Orders
        </button>
        <div className="mb-4">
          <InvoiceButton order={o} items={orderItems} label="Print Invoice" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <div className="bg-card border border-border rounded-lg p-4 space-y-3">
            <h3 className="font-display font-bold text-foreground text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" /> Customer Information
            </h3>
            <div className="space-y-2 text-sm">
              {[
                { label: "Name", value: o.full_name },
                { label: "Phone", value: o.phone },
                { label: "City", value: o.city },
              ].map(item => (
                <div key={item.label} className="flex justify-between">
                  <span className="text-muted-foreground">{item.label}</span>
                  <span className="font-medium text-foreground">{item.value}</span>
                </div>
              ))}
              <div className="flex justify-between items-start">
                <span className="text-muted-foreground">Address</span>
                <span className="font-medium text-foreground text-right max-w-[60%]">{o.address}</span>
              </div>
              {o.customer_notes && (
                <div className="flex justify-between items-start">
                  <span className="text-muted-foreground shrink-0">Customer Note</span>
                  <span className="font-medium text-foreground text-right max-w-[60%] break-words">{o.customer_notes}</span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg p-4 space-y-3">
            <h3 className="font-display font-bold text-foreground text-sm flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-primary" /> Order Information
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tracking ID</span>
                <span className="font-mono text-xs text-primary">{o.tracking_id || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Date</span>
                <span className="font-medium text-foreground">{new Date(o.created_at).toLocaleDateString("bn-BD", { year: "numeric", month: "short", day: "numeric" })}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Payment Method</span>
                <span className="font-medium text-foreground capitalize">{o.payment_method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Payment Status</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${o.payment_status === "paid" ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}>{o.payment_status}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Order Status</span>
                <select value={o.order_status} onChange={(e) => updateStatus(o.id, "order_status", e.target.value)}
                  className="px-2 py-1 rounded border border-input bg-background text-xs font-medium">
                  {ORDER_STATUSES.map((s) => (<option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>))}
                </select>
              </div>
              {o.referral_code && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Referral Code</span>
                  <span className="font-mono text-xs text-accent">{o.referral_code}</span>
                </div>
              )}
              <AdminNoteEditor order={o} />
            </div>
          </div>
        </div>

        <div className="bg-card border border-border rounded-lg p-4">
          <h3 className="font-display font-bold text-foreground text-sm flex items-center gap-2 mb-3">
            <Package className="w-4 h-4 text-primary" /> Order Items
          </h3>
          {loadingItems ? <ListSkeleton count={3} /> : orderItems.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No items found</p>
          ) : (
            <div className="space-y-2">
              {orderItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between border-b border-border last:border-0 py-2">
                  <div className="flex min-w-0 items-center gap-3">
                    {item.selected_image && (
                      <a href={item.selected_image} target="_blank" rel="noopener noreferrer" title="কাস্টমার এই ডিজাইনটাই বেছে নিয়েছে — বড় করে দেখুন">
                        <img src={item.selected_image} alt="Customer picked design" className="h-11 w-11 shrink-0 rounded border border-border object-cover" />
                      </a>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{item.product_name}</p>
                      <p className="text-xs text-muted-foreground">
                        Qty: {item.quantity}
                        {item.selected_image && <span className="text-primary"> • ছবির ডিজাইনটাই দিতে হবে</span>}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-foreground">৳{(item.price * item.quantity).toLocaleString()}</p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-border space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="text-foreground">৳{Number(o.subtotal).toLocaleString()}</span>
            </div>
            {Number(o.discount) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="text-success">-৳{Number(o.discount).toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Delivery Charge</span>
              <span className="text-foreground">৳{Number(o.delivery_charge).toLocaleString()}</span>
            </div>
            <div className="flex justify-between font-bold text-base pt-1 border-t border-border">
              <span className="text-foreground">Total</span>
              <span className="text-primary">৳{Number(o.total).toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-base sm:text-lg font-display font-bold text-foreground mb-4">Orders ({filtered.length})</h2>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by tracking ID, name, phone..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring">
          <option value="">All Status</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
          ))}
        </select>
      </div>

      <div className="block lg:hidden space-y-2">
        {filtered.map((o) => (
          <div key={o.id} className="bg-card border border-border rounded-lg p-3 space-y-2 cursor-pointer hover:border-primary/50 transition-colors" onClick={() => viewOrder(o)}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-primary">{o.tracking_id || "—"}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[o.order_status] || ""}`}>{o.order_status}</span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">{o.full_name}</p>
                <p className="text-xs text-muted-foreground">{o.phone}</p>
              </div>
              <p className="font-bold text-foreground">৳{o.total}</p>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <p className="text-center text-muted-foreground py-8">No orders found</p>}
      </div>

      <div className="hidden lg:block bg-card border border-border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left p-3 font-medium text-muted-foreground">Tracking ID</th>
              <th className="text-left p-3 font-medium text-muted-foreground">Customer</th>
              <th className="text-left p-3 font-medium text-muted-foreground">Phone</th>
              <th className="text-left p-3 font-medium text-muted-foreground">Total</th>
              <th className="text-left p-3 font-medium text-muted-foreground">Payment</th>
              <th className="text-left p-3 font-medium text-muted-foreground">Status</th>
              <th className="text-left p-3 font-medium text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((o) => (
              <tr key={o.id} className="border-b border-border last:border-0 hover:bg-muted/30 cursor-pointer" onClick={() => viewOrder(o)}>
                <td className="p-3 font-mono text-xs text-primary">{o.tracking_id || "—"}</td>
                <td className="p-3 font-medium text-foreground">{o.full_name}</td>
                <td className="p-3 text-muted-foreground">{o.phone}</td>
                <td className="p-3 font-medium">৳{o.total}</td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${o.payment_status === "paid" ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}>{o.payment_status}</span>
                </td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[o.order_status] || ""}`}>{o.order_status}</span>
                </td>
                <td className="p-3">
                  <select value={o.order_status}
                    onChange={(e) => { e.stopPropagation(); updateStatus(o.id, "order_status", e.target.value); }}
                    onClick={(e) => e.stopPropagation()}
                    className="px-2 py-1 rounded border border-input bg-background text-xs">
                    {ORDER_STATUSES.map((s) => (<option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>))}
                  </select>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No orders found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── Banners ── */
function BannersTab() {
  const [banners, setBanners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: "", image_url: "", link: "", sort_order: "0" });

  const fetchBanners = async () => {
    const { data } = await supabase.from("banners").select("*").order("sort_order");
    if (data) setBanners(data);
    setLoading(false);
  };

  useEffect(() => { fetchBanners(); }, []);

  const handleSave = async () => {
    const { error } = await supabase.from("banners").insert({
      title: form.title, image_url: form.image_url,
      link: form.link || null, sort_order: Number(form.sort_order) || 0,
    });
    if (error) toast.error(error.message);
    else { toast.success("Banner added"); setShowForm(false); setForm({ title: "", image_url: "", link: "", sort_order: "0" }); fetchBanners(); }
  };

  const toggleActive = async (id: string, current: boolean) => {
    await supabase.from("banners").update({ is_active: !current }).eq("id", id);
    fetchBanners();
  };

  const deleteBanner = async (id: string) => {
    if (!confirm("Delete?")) return;
    await supabase.from("banners").delete().eq("id", id);
    fetchBanners();
  };

  if (loading) return <ListSkeleton count={3} />;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base sm:text-lg font-display font-bold text-foreground">Banners</h2>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs sm:text-sm font-medium">
          <Plus className="w-4 h-4" /> Add
        </button>
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-lg p-4 mb-4 space-y-3">
          {[
            { key: "title", label: "Title" },
            { key: "image_url", label: "Image URL" },
            { key: "link", label: "Link (optional)" },
            { key: "sort_order", label: "Sort Order" },
          ].map((f) => (
            <div key={f.key}>
              <label className="block text-xs font-medium text-muted-foreground mb-1">{f.label}</label>
              <input value={(form as any)[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm" />
            </div>
          ))}
          <div className="flex gap-2">
            <button onClick={handleSave} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">Save</button>
            <button onClick={() => setShowForm(false)} className="px-4 py-2 rounded-lg border border-border text-sm">Cancel</button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {banners.map((b) => (
          <div key={b.id} className="bg-card border border-border rounded-lg p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3">
            <img src={b.image_url} alt={b.title} className="w-full sm:w-24 h-20 sm:h-16 object-cover rounded" onError={(e) => { (e.target as HTMLImageElement).src = "/placeholder.svg"; }} />
            <div className="flex-1">
              <p className="font-medium text-foreground text-sm">{b.title}</p>
              <p className="text-xs text-muted-foreground">{b.is_active ? "Active" : "Inactive"}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => toggleActive(b.id, b.is_active)} className={`px-3 py-1 rounded text-xs font-medium ${b.is_active ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}>
                {b.is_active ? "Active" : "Inactive"}
              </button>
              <button onClick={() => deleteBanner(b.id)} className="p-1.5 rounded bg-destructive/10 text-destructive hover:bg-destructive/20">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {banners.length === 0 && <p className="text-center text-muted-foreground py-8">No banners yet</p>}
      </div>
    </div>
  );
}

/* ── Resellers ── */
type ResellerSummary = {
  reseller_id: string;
  shop_name: string | null;
  full_name: string | null;
  total_sales: number;
  total_orders: number;
  total_commission: number;
  total_credits: number;
  total_paid: number;
  balance: number;
};

function ResellersTab() {
  const [registrations, setRegistrations] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [credits, setCredits] = useState<any[]>([]);
  const [summaries, setSummaries] = useState<ResellerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<"registrations" | "withdrawals" | "credits" | "sales">("sales");
  const [withdrawalFilter, setWithdrawalFilter] = useState<"all" | "pending" | "approved" | "paid" | "rejected">("all");
  const [withdrawalSearch, setWithdrawalSearch] = useState("");
  const [withdrawalLimit, setWithdrawalLimit] = useState(20);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [expandedAudit, setExpandedAudit] = useState<string | null>(null);
  const { user } = useAuth();

  // Add-credit form
  const [creditForm, setCreditForm] = useState({ reseller_id: "", amount: "", note: "" });

  const fetchRegistrations = useCallback(async () => {
    const { data } = await supabase.from("reseller_registrations").select("*").order("created_at", { ascending: false });
    if (data) setRegistrations(data);
  }, []);

  const fetchWithdrawals = useCallback(async () => {
    const { data } = await supabase.from("reseller_withdrawals").select("*").order("requested_at", { ascending: false });
    if (data) setWithdrawals(data);
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    const { data } = await (supabase.from("withdrawal_audit_logs" as any).select("*").order("created_at", { ascending: false }) as any);
    if (data) setAuditLogs(data);
  }, []);

  const fetchCredits = useCallback(async () => {
    const { data } = await supabase.from("reseller_credits").select("*").order("created_at", { ascending: false });
    if (data) setCredits(data);
  }, []);

  const fetchSummaries = useCallback(async () => {
    // Get all reseller user_ids
    const { data: roleRows } = await supabase.from("user_roles").select("user_id").eq("role", "reseller" as any);
    const resellerIds = (roleRows || []).map((r: any) => r.user_id);
    if (resellerIds.length === 0) { setSummaries([]); return; }

    const [{ data: profiles }, { data: comms }, { data: creds }, { data: wds }] = await Promise.all([
      supabase.from("profiles").select("user_id, shop_name, full_name").in("user_id", resellerIds),
      supabase.from("reseller_commissions").select("reseller_id, commission_amount, order_id"),
      supabase.from("reseller_credits").select("reseller_id, amount"),
      supabase.from("reseller_withdrawals").select("reseller_id, amount, status"),
    ]);

    // Map referral_code -> reseller_id (first 8 chars convention)
    const refMap = new Map<string, string>();
    resellerIds.forEach((id) => refMap.set(id.slice(0, 8), id));

    const { data: orders } = await supabase
      .from("orders")
      .select("id, total, referral_code")
      .in("referral_code", Array.from(refMap.keys()));

    const salesByReseller = new Map<string, { sales: number; orders: number }>();
    (orders || []).forEach((o: any) => {
      const rid = refMap.get(o.referral_code);
      if (!rid) return;
      const cur = salesByReseller.get(rid) || { sales: 0, orders: 0 };
      cur.sales += Number(o.total);
      cur.orders += 1;
      salesByReseller.set(rid, cur);
    });

    const profileMap = new Map<string, any>();
    (profiles || []).forEach((p: any) => profileMap.set(p.user_id, p));

    const commByReseller = new Map<string, number>();
    (comms || []).forEach((c: any) => commByReseller.set(c.reseller_id, (commByReseller.get(c.reseller_id) || 0) + Number(c.commission_amount)));

    const creditsByReseller = new Map<string, number>();
    (creds || []).forEach((c: any) => creditsByReseller.set(c.reseller_id, (creditsByReseller.get(c.reseller_id) || 0) + Number(c.amount)));

    const paidByReseller = new Map<string, number>();
    const pendingByReseller = new Map<string, number>();
    (wds || []).forEach((w: any) => {
      if (w.status === "paid") paidByReseller.set(w.reseller_id, (paidByReseller.get(w.reseller_id) || 0) + Number(w.amount));
      if (w.status === "pending") pendingByReseller.set(w.reseller_id, (pendingByReseller.get(w.reseller_id) || 0) + Number(w.amount));
    });

    const list: ResellerSummary[] = resellerIds.map((id) => {
      const sale = salesByReseller.get(id) || { sales: 0, orders: 0 };
      const profile = profileMap.get(id);
      const commission = commByReseller.get(id) || 0;
      const cr = creditsByReseller.get(id) || 0;
      const paid = paidByReseller.get(id) || 0;
      const pending = pendingByReseller.get(id) || 0;
      return {
        reseller_id: id,
        shop_name: profile?.shop_name || null,
        full_name: profile?.full_name || null,
        total_sales: sale.sales,
        total_orders: sale.orders,
        total_commission: commission,
        total_credits: cr,
        total_paid: paid,
        balance: commission + cr - paid - pending,
      };
    }).sort((a, b) => b.total_sales - a.total_sales);

    setSummaries(list);
  }, []);

  useEffect(() => {
    Promise.all([fetchRegistrations(), fetchWithdrawals(), fetchCredits(), fetchSummaries(), fetchAuditLogs()]).then(() => setLoading(false));
  }, [fetchRegistrations, fetchWithdrawals, fetchCredits, fetchSummaries, fetchAuditLogs]);

  // Realtime
  useEffect(() => {
    const channel = supabase
      .channel('admin-resellers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reseller_registrations' }, (payload) => {
        if (payload.eventType === 'INSERT') toast.info("🆕 নতুন রিসেলার রেজিস্ট্রেশন এসেছে!");
        fetchRegistrations();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reseller_withdrawals' }, (payload) => {
        if (payload.eventType === 'INSERT') toast.info("💰 নতুন উইথড্র রিকুয়েস্ট এসেছে!");
        fetchWithdrawals();
        fetchSummaries();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reseller_credits' }, () => {
        fetchCredits();
        fetchSummaries();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchRegistrations, fetchWithdrawals, fetchCredits, fetchSummaries]);

  const handleApprove = async (reg: any) => {
    await supabase.from("reseller_registrations").update({ status: "approved" }).eq("id", reg.id);
    await supabase.from("user_roles").insert({ user_id: reg.user_id, role: "reseller" as any });
    toast.success("Approved");
    fetchSummaries();
  };

  const handleReject = async (id: string) => {
    await supabase.from("reseller_registrations").update({ status: "rejected" }).eq("id", id);
    toast.success("Rejected");
  };

  const handleWithdrawalStatus = async (id: string, status: string) => {
    const w = withdrawals.find((x) => x.id === id);
    if (!w) return;
    let trxId: string | null = null;
    if (status === "paid") {
      const input = window.prompt(
        `${(w.payment_method || "bKash/Nagad").toUpperCase()} (${w.payment_details || "নম্বর নেই"}) এ ৳${w.amount} পাঠানোর পর TrxID লিখুন:`,
        ""
      );
      if (input === null) return;
      trxId = input.trim();
      if (!trxId) return toast.error("TrxID দিতে হবে");
    }
    const note = window.prompt(`Optional note for ${status}:`, "") || null;
    const update: any = { status };
    if (status === "paid") {
      update.processed_at = new Date().toISOString();
      update.transaction_id = trxId;
    }
    const { error } = await supabase.from("reseller_withdrawals").update(update).eq("id", id);
    if (error) return toast.error(error.message);
    const notifMessage =
      status === "paid"
        ? `৳${w.amount} আপনার ${w.payment_method || ""} নম্বরে পাঠানো হয়েছে। TrxID: ${trxId}`
        : status === "approved"
        ? `আপনার ৳${w.amount} উইথড্র রিকোয়েস্ট অনুমোদিত হয়েছে। শীঘ্রই টাকা পাঠানো হবে।`
        : `আপনার ৳${w.amount} উইথড্র রিকোয়েস্ট বাতিল হয়েছে।${note ? " কারণ: " + note : ""}`;
    await supabase.from("notifications").insert({
      user_id: w.reseller_id,
      title: status === "paid" ? "টাকা পাঠানো হয়েছে 💸" : status === "approved" ? "উইথড্র অনুমোদিত" : "উইথড্র বাতিল",
      message: notifMessage,
      type: "withdrawal",
    });
    const adminName = user?.user_metadata?.full_name || user?.email || "admin";
    await supabase.from("withdrawal_audit_logs" as any).insert({
      withdrawal_id: id,
      reseller_id: w.reseller_id,
      action: status,
      note,
      admin_id: user?.id,
      admin_name: adminName,
    });
    toast.success(`Withdrawal ${status}`);
    fetchAuditLogs();
  };

  const handleAddCredit = async () => {
    const amount = Number(creditForm.amount);
    if (!creditForm.reseller_id) return toast.error("Select a reseller");
    if (!amount || isNaN(amount)) return toast.error("Enter a valid amount");
    const { error } = await supabase.from("reseller_credits").insert({
      reseller_id: creditForm.reseller_id,
      amount,
      note: creditForm.note || null,
      created_by: user?.id || null,
    });
    if (error) return toast.error(error.message);
    toast.success(`৳${amount} added to reseller`);
    setCreditForm({ reseller_id: "", amount: "", note: "" });
  };

  const handleDeleteCredit = async (id: string) => {
    if (!confirm("Remove this credit entry?")) return;
    const { error } = await supabase.from("reseller_credits").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Credit removed");
  };

  const statusColors: Record<string, string> = {
    pending: "bg-warning/10 text-warning",
    approved: "bg-success/10 text-success",
    rejected: "bg-destructive/10 text-destructive",
    paid: "bg-primary/10 text-primary",
  };

  const labelFor = (id: string) => {
    const s = summaries.find((x) => x.reseller_id === id);
    return s?.shop_name || s?.full_name || `${id.slice(0, 8)}...`;
  };

  if (loading) return <ListSkeleton count={4} />;

  return (
    <div>
      <div className="flex gap-2 mb-4 flex-wrap">
        <button onClick={() => setActiveSubTab("sales")}
          className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${activeSubTab === "sales" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
          Sales ({summaries.length})
        </button>
        <button onClick={() => setActiveSubTab("credits")}
          className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${activeSubTab === "credits" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
          Add Money ({credits.length})
        </button>
        <button onClick={() => setActiveSubTab("withdrawals")}
          className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${activeSubTab === "withdrawals" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
          Withdrawals ({withdrawals.length})
        </button>
        <button onClick={() => setActiveSubTab("registrations")}
          className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${activeSubTab === "registrations" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
          Registrations ({registrations.length})
        </button>
      </div>

      {activeSubTab === "sales" && (
        <div className="bg-card border border-border rounded-lg overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="text-left p-3 font-medium text-muted-foreground">Reseller</th>
                <th className="text-right p-3 font-medium text-muted-foreground">Orders</th>
                <th className="text-right p-3 font-medium text-muted-foreground">Total Sales</th>
                <th className="text-right p-3 font-medium text-muted-foreground">Commission</th>
                <th className="text-right p-3 font-medium text-muted-foreground">Credits</th>
                <th className="text-right p-3 font-medium text-muted-foreground">Paid</th>
                <th className="text-right p-3 font-medium text-muted-foreground">Balance</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map((s) => (
                <tr key={s.reseller_id} className="border-b border-border last:border-0">
                  <td className="p-3">
                    <p className="font-medium text-foreground">{s.shop_name || s.full_name || "—"}</p>
                    <p className="text-xs font-mono text-muted-foreground">{s.reseller_id.slice(0, 8)}</p>
                  </td>
                  <td className="p-3 text-right">{s.total_orders}</td>
                  <td className="p-3 text-right font-medium text-foreground">৳{s.total_sales.toLocaleString()}</td>
                  <td className="p-3 text-right text-primary">৳{s.total_commission.toLocaleString()}</td>
                  <td className="p-3 text-right text-accent">৳{s.total_credits.toLocaleString()}</td>
                  <td className="p-3 text-right text-muted-foreground">৳{s.total_paid.toLocaleString()}</td>
                  <td className="p-3 text-right font-bold text-success">৳{s.balance.toLocaleString()}</td>
                </tr>
              ))}
              {summaries.length === 0 && (
                <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">No resellers yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeSubTab === "credits" && (
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-lg p-4 space-y-3">
            <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
              <Plus className="w-4 h-4 text-primary" /> রিসেলারের অ্যাকাউন্টে টাকা যোগ করুন
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select value={creditForm.reseller_id}
                onChange={(e) => setCreditForm({ ...creditForm, reseller_id: e.target.value })}
                className="px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="">Select reseller</option>
                {summaries.map((s) => (
                  <option key={s.reseller_id} value={s.reseller_id}>
                    {s.shop_name || s.full_name || s.reseller_id.slice(0, 8)} (Bal: ৳{s.balance})
                  </option>
                ))}
              </select>
              <input type="number" placeholder="Amount (৳) — negative = deduct" value={creditForm.amount}
                onChange={(e) => setCreditForm({ ...creditForm, amount: e.target.value })}
                className="px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
              <input placeholder="Note (optional)" value={creditForm.note}
                onChange={(e) => setCreditForm({ ...creditForm, note: e.target.value })}
                className="px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
            <button onClick={handleAddCredit} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
              Add to Account
            </button>
          </div>

          <div className="space-y-2">
            {credits.map((c) => (
              <div key={c.id} className="bg-card border border-border rounded-lg p-3 flex items-center gap-3">
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">{labelFor(c.reseller_id)}</p>
                  <p className="text-xs text-muted-foreground">{c.note || "No note"} • {new Date(c.created_at).toLocaleString()}</p>
                </div>
                <span className={`text-sm font-bold ${Number(c.amount) >= 0 ? "text-success" : "text-destructive"}`}>
                  {Number(c.amount) >= 0 ? "+" : ""}৳{Number(c.amount).toLocaleString()}
                </span>
                <button onClick={() => handleDeleteCredit(c.id)} className="p-1.5 rounded bg-destructive/10 text-destructive hover:bg-destructive/20">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {credits.length === 0 && <p className="text-center text-muted-foreground py-8">No credit entries yet</p>}
          </div>
        </div>
      )}

      {activeSubTab === "withdrawals" && (
        <div className="space-y-4">
          <input
            type="text"
            value={withdrawalSearch}
            onChange={(e) => { setWithdrawalSearch(e.target.value); setWithdrawalLimit(20); }}
            placeholder="Search by reseller name or ID..."
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
          />
          <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 sm:flex-wrap sm:overflow-visible">
            {(["all", "pending", "approved", "paid", "rejected"] as const).map((f) => {
              const count = f === "all" ? withdrawals.length : withdrawals.filter((w) => w.status === f).length;
              return (
                <button key={f} onClick={() => { setWithdrawalFilter(f); setWithdrawalLimit(20); }}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium capitalize transition-colors ${withdrawalFilter === f ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
                  {f} ({count})
                </button>
              );
            })}
          </div>

          {(() => {
            const q = withdrawalSearch.trim().toLowerCase();
            const filtered = withdrawals.filter((w) => {
              if (withdrawalFilter !== "all" && w.status !== withdrawalFilter) return false;
              if (!q) return true;
              const label = labelFor(w.reseller_id).toLowerCase();
              return label.includes(q) || w.reseller_id.toLowerCase().includes(q);
            });
            if (filtered.length === 0) return <p className="text-center text-muted-foreground py-8">No withdrawals</p>;
            const visible = filtered.slice(0, withdrawalLimit);
            const groups = new Map<string, any[]>();
            visible.forEach((w) => {
              const arr = groups.get(w.reseller_id) || [];
              arr.push(w);
              groups.set(w.reseller_id, arr);
            });
            return (
              <>
                {Array.from(groups.entries()).map(([rid, items]) => {
                  const totalReq = items.reduce((s, x) => s + Number(x.amount || 0), 0);
                  return (
                    <div key={rid} className="bg-card border border-border rounded-lg overflow-hidden">
                      <div className="bg-muted/50 px-3 py-2 flex flex-col xs:flex-row xs:items-center xs:justify-between gap-1">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{labelFor(rid)}</p>
                          <p className="text-[10px] sm:text-xs font-mono text-muted-foreground">{rid.slice(0, 8)}</p>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-primary whitespace-nowrap">৳{totalReq.toFixed(2)} • {items.length} req</p>
                      </div>
                      <div className="divide-y divide-border">
                        {items.map((w) => {
                          const logs = auditLogs.filter((l) => l.withdrawal_id === w.id);
                          const expanded = expandedAudit === w.id;
                          return (
                            <div key={w.id} className="p-2.5 sm:p-3">
                              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-foreground break-words">৳{w.amount} • {w.payment_method || "—"}</p>
                                  {w.payment_details && <p className="text-xs text-muted-foreground break-words">{w.payment_details}</p>}
                                  <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">Req: {new Date(w.requested_at).toLocaleString()}</p>
                                  {w.processed_at && <p className="text-[11px] sm:text-xs text-muted-foreground">Done: {new Date(w.processed_at).toLocaleString()}</p>}
                                  {w.transaction_id && <p className="text-[11px] sm:text-xs font-mono text-success">TrxID: {w.transaction_id}</p>}
                                  <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-medium ${statusColors[w.status]}`}>{w.status}</span>
                                </div>
                                <div className="flex gap-1.5 flex-wrap sm:justify-end">
                                  {w.status === "pending" && (
                                    <>
                                      <button onClick={() => handleWithdrawalStatus(w.id, "approved")} className="flex-1 sm:flex-none min-w-[88px] justify-center px-2 py-1.5 rounded text-xs bg-success/10 text-success hover:bg-success/20 flex items-center gap-1"><Check className="w-3 h-3" />Approve</button>
                                      <button onClick={() => handleWithdrawalStatus(w.id, "rejected")} className="flex-1 sm:flex-none min-w-[88px] justify-center px-2 py-1.5 rounded text-xs bg-destructive/10 text-destructive hover:bg-destructive/20 flex items-center gap-1"><XCircle className="w-3 h-3" />Deny</button>
                                    </>
                                  )}
                                  {w.status === "approved" && (
                                    <>
                                      <button onClick={() => handleWithdrawalStatus(w.id, "paid")} className="flex-1 sm:flex-none min-w-[88px] justify-center px-2 py-1.5 rounded text-xs bg-primary/10 text-primary hover:bg-primary/20 flex items-center gap-1"><Check className="w-3 h-3" />Mark Paid</button>
                                      <button onClick={() => handleWithdrawalStatus(w.id, "rejected")} className="flex-1 sm:flex-none min-w-[88px] justify-center px-2 py-1.5 rounded text-xs bg-destructive/10 text-destructive hover:bg-destructive/20 flex items-center gap-1"><XCircle className="w-3 h-3" />Deny</button>
                                    </>
                                  )}
                                </div>
                              </div>
                              {logs.length > 0 && (
                                <div className="mt-2">
                                  <button onClick={() => setExpandedAudit(expanded ? null : w.id)} className="text-xs text-primary hover:underline">
                                    {expanded ? "Hide" : "Show"} audit log ({logs.length})
                                  </button>
                                  {expanded && (
                                    <ul className="mt-2 space-y-1 border-l-2 border-border pl-3">
                                      {logs.map((l) => (
                                        <li key={l.id} className="text-xs text-muted-foreground">
                                          <span className="font-semibold text-foreground capitalize">{l.action}</span> by {l.admin_name || l.admin_id?.slice(0, 8)} • {new Date(l.created_at).toLocaleString()}
                                          {l.note && <p className="italic">"{l.note}"</p>}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {filtered.length > withdrawalLimit && (
                  <button onClick={() => setWithdrawalLimit((n) => n + 20)} className="w-full py-2 rounded-lg bg-muted text-muted-foreground hover:text-foreground text-sm font-medium">
                    Load more ({filtered.length - withdrawalLimit} remaining)
                  </button>
                )}
              </>
            );
          })()}
        </div>
      )}

      {activeSubTab === "registrations" && (
        <div className="space-y-2">
          {registrations.map((r) => (
            <div key={r.id} className="bg-card border border-border rounded-lg p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <div className="flex-1">
                <p className="text-xs font-mono text-foreground">{r.user_id.slice(0, 8)}...</p>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[r.status]}`}>{r.status}</span>
                <p className="text-xs text-muted-foreground mt-1">{new Date(r.created_at).toLocaleDateString()}</p>
              </div>
              {r.status === "pending" && (
                <div className="flex gap-2">
                  <button onClick={() => handleApprove(r)} className="p-1.5 rounded bg-success/10 text-success hover:bg-success/20"><Check className="w-4 h-4" /></button>
                  <button onClick={() => handleReject(r.id)} className="p-1.5 rounded bg-destructive/10 text-destructive hover:bg-destructive/20"><XCircle className="w-4 h-4" /></button>
                </div>
              )}
            </div>
          ))}
          {registrations.length === 0 && <p className="text-center text-muted-foreground py-8">No registrations</p>}
        </div>
      )}
    </div>
  );
}

/* ── Notifications ── */
function NotificationsTab() {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ total: 0, processed: 0, pending: 0 });

  const fetchNotifications = useCallback(async () => {
    const { data } = await supabase.from("commission_notifications").select("*").order("created_at", { ascending: false }).limit(100);
    if (data) {
      setNotifications(data);
      setStats({ total: data.length, processed: data.filter(n => n.processed).length, pending: data.filter(n => !n.processed).length });
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  // Realtime for notifications
  useEffect(() => {
    const channel = supabase
      .channel('admin-notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'commission_notifications' }, (payload) => {
        toast.info(`💰 নতুন কমিশন নোটিফিকেশন: ৳${(payload.new as any).commission_amount}`);
        fetchNotifications();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchNotifications]);

  const markAsProcessed = async (id: string) => {
    await supabase.from("commission_notifications").update({ processed: true }).eq("id", id);
    toast.success("Processed");
    fetchNotifications();
  };

  const deleteNotification = async (id: string) => {
    if (!confirm("Delete?")) return;
    await supabase.from("commission_notifications").delete().eq("id", id);
    fetchNotifications();
  };

  const markAllProcessed = async () => {
    await supabase.from("commission_notifications").update({ processed: true }).eq("processed", false);
    toast.success("All processed");
    fetchNotifications();
  };

  if (loading) return <ListSkeleton count={4} />;

  return (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        <h2 className="text-base sm:text-lg font-display font-bold text-foreground">Notifications</h2>
        {stats.pending > 0 && (
          <button onClick={markAllProcessed} className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs sm:text-sm font-medium">
            Mark All Processed
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-4">
        {[
          { label: "Total", value: stats.total, cls: "text-foreground" },
          { label: "Pending", value: stats.pending, cls: "text-warning" },
          { label: "Processed", value: stats.processed, cls: "text-success" },
        ].map(s => (
          <div key={s.label} className="bg-card rounded-lg border border-border p-3 sm:p-4">
            <p className={`text-lg sm:text-2xl font-bold ${s.cls}`}>{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        {notifications.map((n) => (
          <div key={n.id} className={`bg-card border border-border rounded-lg p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3 ${!n.processed ? "border-warning/30" : ""}`}>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground">{n.reseller_name || "—"} <span className="text-xs text-muted-foreground font-mono">({n.reseller_id.slice(0, 8)}...)</span></p>
              <p className="text-xs text-muted-foreground">{n.reseller_email || "—"}</p>
              <p className="text-sm font-medium text-success">৳{n.commission_amount}</p>
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${n.processed ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}>
                {n.processed ? "Processed" : "Pending"}
              </span>
            </div>
            <div className="flex gap-1">
              {!n.processed && (
                <button onClick={() => markAsProcessed(n.id)} className="p-1.5 rounded bg-success/10 text-success hover:bg-success/20"><Check className="w-4 h-4" /></button>
              )}
              <button onClick={() => deleteNotification(n.id)} className="p-1.5 rounded bg-destructive/10 text-destructive hover:bg-destructive/20"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
        {notifications.length === 0 && <p className="text-center text-muted-foreground py-8">No notifications</p>}
      </div>
    </div>
  );
}

/* ── Reviews Management ── */
function ReviewsTab() {
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("reviews")
      .select("*, products(name)")
      .order("created_at", { ascending: false });
    if (data) setReviews(data);
    setLoading(false);
  }, []);

  useEffect(() => { fetchReviews(); }, [fetchReviews]);

  useEffect(() => {
    const channel = supabase
      .channel('admin-reviews')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, () => {
        fetchReviews();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchReviews]);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this review?")) return;
    const { error } = await supabase.from("reviews").delete().eq("id", id);
    if (error) toast.error(error.message);
    else toast.success("Review deleted");
  };

  const filtered = reviews.filter(r => {
    if (!search) return true;
    const s = search.toLowerCase();
    return r.user_name?.toLowerCase().includes(s) ||
      r.comment?.toLowerCase().includes(s) ||
      (r.products as any)?.name?.toLowerCase().includes(s);
  });

  const renderStars = (rating: number) => (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <Star key={i} className={`w-3.5 h-3.5 ${i <= rating ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground/30"}`} />
      ))}
    </div>
  );

  if (loading) return <ListSkeleton count={5} />;

  return (
    <div>
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        <h2 className="text-base sm:text-lg font-display font-bold text-foreground">Reviews ({reviews.length})</h2>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search by user, product, or comment..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-border bg-card text-foreground text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary"
        />
      </div>

      <div className="space-y-2">
        {filtered.map((r) => (
          <div key={r.id} className="bg-card border border-border rounded-lg p-3 sm:p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-sm font-medium text-foreground">{r.user_name}</p>
                  {renderStars(r.rating)}
                </div>
                <p className="text-xs text-muted-foreground mb-1">
                  Product: <span className="font-medium text-foreground">{(r.products as any)?.name || "Unknown"}</span>
                </p>
                {r.comment && (
                  <p className="text-sm text-muted-foreground">{r.comment}</p>
                )}
                <p className="text-[11px] text-muted-foreground mt-1">
                  {new Date(r.created_at).toLocaleDateString("bn-BD", { year: "numeric", month: "long", day: "numeric" })}
                </p>
              </div>
              <button
                onClick={() => handleDelete(r.id)}
                className="p-1.5 rounded bg-destructive/10 text-destructive hover:bg-destructive/20 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <p className="text-center text-muted-foreground py-8">No reviews found</p>}
      </div>
    </div>
  );
}

/* ── Payments Tab: manual bank / mobile transaction verification ── */
type PayFilter = "pending" | "paid" | "failed" | "all";

function PaymentsTab() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<PayFilter>("pending");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [settings, setSettings] = useState({ bkash: "", nagad: "", bank: "", whatsapp: "" });
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim().toLowerCase()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("orders")
      .select("id, tracking_id, full_name, phone, total, payment_method, payment_status, payment_txn_id, payment_sender_number, payment_amount, payment_verified_at, payment_rejected_reason, payment_proof, created_at" as any)
      .neq("payment_method", "cod")
      .order("created_at", { ascending: false })
      .limit(500);
    setOrders(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("site_settings").select("key, value");
      const m = new Map((data || []).map((r: any) => [r.key, r.value || ""]));
      setSettings({
        bkash: m.get("payment_bkash_number") || "",
        nagad: m.get("payment_nagad_number") || "",
        bank: m.get("payment_bank_details") || "",
        whatsapp: m.get("whatsapp_number") || "",
      });
    })();
  }, []);

  const saveSettings = async () => {
    setSavingSettings(true);
    const rows = [
      { key: "payment_bkash_number", value: settings.bkash },
      { key: "payment_nagad_number", value: settings.nagad },
      { key: "payment_bank_details", value: settings.bank },
      { key: "whatsapp_number", value: settings.whatsapp },
    ].map((r) => ({ ...r, updated_by: user?.id ?? null, updated_at: new Date().toISOString() }));
    const { error } = await supabase.from("site_settings").upsert(rows, { onConflict: "key" });
    setSavingSettings(false);
    if (error) toast.error(error.message);
    else toast.success("পেমেন্ট সেটিংস সেভ হয়েছে");
  };

  const act = async (order: any, status: "paid" | "failed") => {
    let note = "";
    if (status === "failed") {
      note = window.prompt("বাতিলের কারণ লিখুন:") || "";
      if (!note.trim()) return;
    }
    setBusy(order.id);
    const patch: any = { payment_status: status };
    if (status === "paid") {
      patch.payment_verified_at = new Date().toISOString();
      patch.payment_verified_by = user?.id ?? null;
      patch.payment_rejected_reason = null;
    } else {
      patch.payment_rejected_reason = note.slice(0, 300);
    }
    const { error } = await supabase.from("orders").update(patch).eq("id", order.id);
    if (error) {
      setBusy(null);
      toast.error(error.message);
      return;
    }
    await supabase.from("payment_audit_logs").insert({
      order_id: order.id,
      action: status === "paid" ? "verified" : "rejected",
      note: note || null,
      admin_id: user!.id,
      admin_name: user?.email || null,
    });
    setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...patch } : o)));
    setBusy(null);
    toast.success(status === "paid" ? "পেমেন্ট ভেরিফাইড" : "পেমেন্ট বাতিল হয়েছে");
  };

  const stats = orders.reduce(
    (acc, o) => {
      const amt = Number(o.payment_amount ?? o.total ?? 0);
      if (o.payment_status === "paid") { acc.paidCount++; acc.paidAmount += amt; }
      else if (o.payment_status === "failed") acc.failedCount++;
      else { acc.pendingCount++; acc.pendingAmount += amt; }
      acc.byMethod[o.payment_method] = (acc.byMethod[o.payment_method] || 0) + (o.payment_status === "paid" ? amt : 0);
      return acc;
    },
    { paidCount: 0, paidAmount: 0, pendingCount: 0, pendingAmount: 0, failedCount: 0, byMethod: {} as Record<string, number> }
  );

  const filtered = orders.filter((o) => {
    const st = o.payment_status || "pending";
    if (filter !== "all" && st !== filter) return false;
    if (!debounced) return true;
    return [o.tracking_id, o.full_name, o.phone, o.payment_txn_id, o.payment_sender_number]
      .filter(Boolean)
      .some((v: string) => String(v).toLowerCase().includes(debounced));
  });

  const cards = [
    { label: "Verified (Paid)", value: `৳${stats.paidAmount.toLocaleString("en-US")}`, sub: `${stats.paidCount} orders`, tone: "text-success" },
    { label: "Pending Verify", value: `৳${stats.pendingAmount.toLocaleString("en-US")}`, sub: `${stats.pendingCount} orders`, tone: "text-warning" },
    { label: "Rejected", value: String(stats.failedCount), sub: "failed payments", tone: "text-destructive" },
    { label: "Total Transactions", value: String(orders.length), sub: "non-COD orders", tone: "text-primary" },
  ];

  return (
    <div className="space-y-5">
      <ResellerPayoutStats />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {cards.map((c) => (
          <div key={c.label} className="bg-card border border-border rounded-lg p-3">
            <p className="text-[11px] text-muted-foreground">{c.label}</p>
            <p className={`text-lg font-bold ${c.tone}`}>{c.value}</p>
            <p className="text-[11px] text-muted-foreground">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="bg-card border border-border rounded-lg p-3">
        <p className="text-xs font-semibold text-foreground mb-2">Verified amount by method</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(stats.byMethod).map(([m, amt]) => (
            <span key={m} className="px-2.5 py-1 rounded-full bg-muted text-xs font-medium capitalize">
              {m}: ৳{Number(amt).toLocaleString("en-US")}
            </span>
          ))}
          {Object.keys(stats.byMethod).length === 0 && <span className="text-xs text-muted-foreground">No data yet</span>}
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {(["pending", "paid", "failed", "all"] as PayFilter[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap capitalize ${
              filter === f ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            }`}>{f}</button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Tracking ID, নাম, ফোন বা TrxID দিয়ে খুঁজুন..."
          className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-border bg-card text-foreground text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary" />
      </div>

      {loading ? (
        <ListSkeleton count={4} />
      ) : (
        <div className="space-y-2">
          {filtered.map((o) => {
            const st = o.payment_status || "pending";
            return (
              <div key={o.id} className="bg-card border border-border rounded-lg p-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold text-primary">{o.tracking_id || o.id.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground">{o.full_name} • {o.phone}</p>
                    <p className="text-xs text-muted-foreground mt-1 capitalize">
                      {o.payment_method} • TrxID: <span className="font-mono text-foreground">{o.payment_txn_id || "—"}</span>
                      {o.payment_sender_number ? ` • from ${o.payment_sender_number}` : ""}
                    </p>
                    <p className="text-xs text-foreground font-semibold mt-1">৳{Number(o.payment_amount ?? o.total).toLocaleString("en-US")}</p>
                    {o.payment_proof && (
                      <a href={o.payment_proof} target="_blank" rel="noreferrer" className="inline-block mt-2">
                        <img src={o.payment_proof} alt="Payment proof" className="w-20 h-20 object-cover rounded border border-border" />
                      </a>
                    )}
                    {st === "failed" && o.payment_rejected_reason && (
                      <p className="text-[11px] text-destructive mt-1">কারণ: {o.payment_rejected_reason}</p>
                    )}
                    {st === "paid" && o.payment_verified_at && (
                      <p className="text-[11px] text-success mt-1">Verified: {new Date(o.payment_verified_at).toLocaleString("en-GB")}</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      st === "paid" ? "bg-success/10 text-success" : st === "failed" ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-warning"
                    }`}>{st}</span>
                    {st !== "paid" && (
                      <div className="flex gap-1.5">
                        <button disabled={busy === o.id} onClick={() => act(o, "paid")}
                          className="px-2.5 py-1.5 rounded-lg bg-success/10 text-success text-xs font-medium hover:bg-success/20 disabled:opacity-50 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Verify
                        </button>
                        {st !== "failed" && (
                          <button disabled={busy === o.id} onClick={() => act(o, "failed")}
                            className="px-2.5 py-1.5 rounded-lg bg-destructive/10 text-destructive text-xs font-medium hover:bg-destructive/20 disabled:opacity-50 flex items-center gap-1">
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <p className="text-center text-muted-foreground py-8 text-sm">কোনো ট্রানজেকশন পাওয়া যায়নি</p>
          )}
        </div>
      )}

      <div className="bg-card border border-border rounded-lg p-3 sm:p-4 space-y-3">
        <h3 className="text-sm font-display font-bold text-foreground">Payment & WhatsApp Settings</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">bKash Number</label>
            <input value={settings.bkash} onChange={(e) => setSettings((s) => ({ ...s, bkash: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm" placeholder="01XXXXXXXXX" />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">Nagad Number</label>
            <input value={settings.nagad} onChange={(e) => setSettings((s) => ({ ...s, nagad: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm" placeholder="01XXXXXXXXX" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-foreground mb-1">Bank Transfer Details</label>
            <textarea value={settings.bank} onChange={(e) => setSettings((s) => ({ ...s, bank: e.target.value }))}
              rows={4} className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">WhatsApp Order Number</label>
            <input value={settings.whatsapp} onChange={(e) => setSettings((s) => ({ ...s, whatsapp: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm" placeholder="8801XXXXXXXXX" />
          </div>
        </div>
        <button onClick={saveSettings} disabled={savingSettings}
          className="px-4 py-2 rounded-lg bg-gradient-primary text-primary-foreground text-sm font-bold disabled:opacity-50">
          {savingSettings ? "Saving..." : "Save Settings"}
        </button>
      </div>
    </div>
  );
}
