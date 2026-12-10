import { useEffect, useMemo, useState, lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Link2, DollarSign, ArrowDownCircle, LogOut, Copy, TrendingUp, Package, Bell, ShoppingCart, BarChart3, Share2, Loader2, Hourglass, Clock, CheckCircle2, XCircle } from "lucide-react";
import BackButton from "@/components/ui/BackButton";
import { inRange, rangeLabel, resolveRange, type DateRangeSelection } from "@/lib/resellerDateRange";
import { fetchWithdrawalConfig, withdrawalFee, WITHDRAWAL_METHOD_LABELS, DEFAULT_WITHDRAWAL_CONFIG, type WithdrawalConfig } from "@/lib/resellerWithdrawal";

const ResellerCharts = lazy(() => import("@/components/reseller/ResellerCharts"));
const ResellerDateFilter = lazy(() => import("@/components/reseller/ResellerDateFilter"));
const ResellerProducts = lazy(() => import("@/components/reseller/ResellerProducts"));
const ResellerCatalog = lazy(() => import("@/components/reseller/ResellerCatalog"));
const ResellerCRM = lazy(() => import("@/components/reseller/ResellerCRM"));
const ResellerOrders = lazy(() => import("@/components/reseller/ResellerOrders"));
const ResellerMarketing = lazy(() => import("@/components/reseller/ResellerMarketing"));
const DashboardNotifications = lazy(() => import("@/components/dashboard/DashboardNotifications"));
const SupportTickets = lazy(() => import("@/components/support/SupportTickets"));
const WalletLedger = lazy(() => import("@/components/reseller/WalletLedger"));
const ResellerTierCard = lazy(() => import("@/components/reseller/ResellerTierCard"));
const WalletStatement = lazy(() => import("@/components/reseller/WalletStatement"));
const ShopNameEditor = lazy(() => import("@/components/reseller/ShopNameEditor"));
const ResellerAISummary = lazy(() => import("@/components/reseller/ResellerAISummary"));
const ExportReport = lazy(() => import("@/components/reseller/ExportReport"));
const ImportProductDialog = lazy(() => import("@/components/import/ImportProductDialog"));
const OrderAIInsight = lazy(() => import("@/components/reseller/OrderAIInsight"));

const ChartFallback = () => (
  <div className="bg-card rounded-lg border border-border p-5 h-[320px] flex items-center justify-center">
    <Loader2 className="w-6 h-6 animate-spin text-primary" />
  </div>
);

interface TopProduct {
  product_name: string;
  total_quantity: number;
  total_sales: number;
}

interface Notification {
  id: string;
  commission_amount: number;
  created_at: string;
  processed: boolean;
  order_id: string | null;
}

interface ReferralOrder {
  id: string;
  created_at: string;
  total: number;
  order_status: string;
}

interface SalesDetail {
  order_id: string;
  order_date: string;
  product_name: string;
  quantity: number;
  price: number;
  total: number;
}

export default function ResellerDashboard() {
  const navigate = useNavigate();
  const { user, isReseller, loading, rolesLoaded, signOut } = useAuth();
  const [commissions, setCommissions] = useState<any[]>([]);
  const [credits, setCredits] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [walletTxns, setWalletTxns] = useState<any[]>([]);
  const [salesDetails, setSalesDetails] = useState<SalesDetail[]>([]);
  const [referralOrders, setReferralOrders] = useState<ReferralOrder[]>([]);
  const [dateRange, setDateRange] = useState<DateRangeSelection>({ preset: "all", from: "", to: "" });
  const [totalEarned, setTotalEarned] = useState(0);
  const [totalOrders, setTotalOrders] = useState(0);
  const [totalSalesAmount, setTotalSalesAmount] = useState(0);
  const [withdrawForm, setWithdrawForm] = useState({ amount: "", method: "bkash", details: "" });
  const [withdrawConfig, setWithdrawConfig] = useState<WithdrawalConfig>(DEFAULT_WITHDRAWAL_CONFIG);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!loading && rolesLoaded && (!user || !isReseller)) {
      navigate("/");
      toast.error("Reseller access required");
    }
  }, [loading, rolesLoaded, user, isReseller, navigate]);

  // Fetch notifications and setup realtime subscription
  useEffect(() => {
    if (!user) return;

    const fetchNotifications = async () => {
      const { data } = await supabase
        .from("commission_notifications")
        .select("*")
        .eq("reseller_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (data) {
        setNotifications(data);
        setUnreadCount(data.filter(n => !n.processed).length);
      }
    };

    fetchNotifications();

    // Realtime subscription for new notifications
    const channel = supabase
      .channel('reseller-notifications')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'commission_notifications',
          filter: `reseller_id=eq.${user.id}`,
        },
        (payload) => {
          const newNotif = payload.new as Notification;
          setNotifications(prev => [newNotif, ...prev]);
          setUnreadCount(prev => prev + 1);
          toast.success(`🎉 New commission earned: ৳${newNotif.commission_amount}!`);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const markAllAsRead = async () => {
    if (!user || notifications.length === 0) return;
    await supabase
      .from("commission_notifications")
      .update({ processed: true })
      .eq("reseller_id", user.id)
      .eq("processed", false);
    setNotifications(prev => prev.map(n => ({ ...n, processed: true })));
    setUnreadCount(0);
  };

  useEffect(() => {
    if (!user) return;
    const refCode = user.id.slice(0, 8);
    
    (async () => {
      const [{ data: c }, { data: w }, { data: cr }, { data: orders }, { data: wt }] = await Promise.all([
        supabase.from("reseller_commissions").select("*").eq("reseller_id", user.id).order("created_at", { ascending: false }),
        supabase.from("reseller_withdrawals").select("*").eq("reseller_id", user.id).order("requested_at", { ascending: false }),
        supabase.from("reseller_credits").select("*").eq("reseller_id", user.id).order("created_at", { ascending: false }),
        supabase.from("orders").select("id, created_at, total, order_status").eq("referral_code", refCode),
        // P7 wallet ledger. Table may not exist yet (migration pending) —
        // the query then returns data: null and the wallet simply shows
        // an empty ledger instead of crashing.
        (supabase as any).from("reseller_wallet_transactions").select("*").eq("reseller_id", user.id).order("created_at", { ascending: false }).limit(100),
      ]);

      const commissionTotal = c ? c.reduce((s: number, x: any) => s + Number(x.commission_amount), 0) : 0;
      const creditTotal = cr ? cr.reduce((s: number, x: any) => s + Number(x.amount), 0) : 0;
      if (c) setCommissions(c);
      if (cr) setCredits(cr);
      if (wt) setWalletTxns(wt);
      // P8: withdrawal config (min / fee / daily limit / methods) —
      // display + instant feedback; request_withdrawal enforces it.
      fetchWithdrawalConfig().then((cfg) => {
        setWithdrawConfig(cfg);
        setWithdrawForm((f) => (cfg.methods.includes(f.method) ? f : { ...f, method: cfg.methods[0] }));
      });
      setTotalEarned(commissionTotal + creditTotal);
      if (w) setWithdrawals(w);
      
      // Referral orders — id + date + total + status all come from the one
      // query above, so no second round-trip is needed.
      if (orders && orders.length > 0) {
        setReferralOrders(orders);
        setTotalOrders(orders.length);
        const orderIds = orders.map(o => o.id);

        const orderDateMap = new Map<string, string>();
        orders.forEach(o => orderDateMap.set(o.id, o.created_at));
        setTotalSalesAmount(orders.reduce((s, o) => s + Number(o.total), 0));
        
        const { data: items } = await supabase
          .from("order_items")
          .select("order_id, product_name, quantity, price")
          .in("order_id", orderIds);
        
        if (items) {
          // Sales details (top products are derived from these per range, below)
          const details: SalesDetail[] = items.map(item => ({
            order_id: item.order_id,
            order_date: orderDateMap.get(item.order_id) || "",
            product_name: item.product_name,
            quantity: item.quantity,
            price: item.price,
            total: item.price * item.quantity,
          }));
          setSalesDetails(details);
        }
      }
    })();
  }, [user]);

  // ---- P3: date-filtered analytics ----
  // Everything below is derived from the real rows already fetched above
  // (referral orders, order_items, reseller_commissions). No metric is
  // invented: a range with no rows yields 0 / an honest empty state.
  // Wallet balances stay all-time by design — money already earned does
  // not disappear when the range changes.
  const range = useMemo(() => resolveRange(dateRange), [dateRange]);
  const rangeLabelText = rangeLabel(dateRange);

  const filteredOrders = useMemo(
    () => referralOrders.filter((o) => inRange(o.created_at, range)),
    [referralOrders, range]
  );
  const filteredCommissions = useMemo(
    () => commissions.filter((c) => inRange(c.created_at, range)),
    [commissions, range]
  );
  const filteredSalesDetails = useMemo(
    () => salesDetails.filter((s) => inRange(s.order_date, range)),
    [salesDetails, range]
  );
  const filteredTopProducts = useMemo(() => {
    const productMap = new Map<string, { quantity: number; sales: number }>();
    filteredSalesDetails.forEach((item) => {
      const existing = productMap.get(item.product_name) || { quantity: 0, sales: 0 };
      productMap.set(item.product_name, {
        quantity: existing.quantity + item.quantity,
        sales: existing.sales + item.total,
      });
    });
    return Array.from(productMap.entries())
      .map(([name, data]) => ({
        product_name: name,
        total_quantity: data.quantity,
        total_sales: data.sales,
      }))
      .sort((a, b) => b.total_sales - a.total_sales)
      .slice(0, 5);
  }, [filteredSalesDetails]);

  // Filtered overview numbers. "Profit" here is the reseller's real earning
  // under the current flat model: commission (10% of delivered referral
  // orders) — commissions are only recorded after delivery, so there is no
  // separate "pending commission" figure to show (that needs the P7 wallet).
  const filteredStats = useMemo(
    () => ({
      totalOrders: filteredOrders.length,
      totalItemsSold: filteredSalesDetails.reduce((s, i) => s + i.quantity, 0),
      totalSalesAmount: filteredOrders.reduce((s, o) => s + Number(o.total), 0),
      totalCommission: filteredCommissions.reduce((s, c) => s + Number(c.commission_amount), 0),
    }),
    [filteredOrders, filteredSalesDetails, filteredCommissions]
  );

  // Order-state counts from the real orders.order_status (11 statuses, Step 4),
  // grouped so the strip stays readable. Reseller-placed orders (P6) do not
  // exist yet, so these are referral orders only — labelled as such below.
  const orderStatusCounts = useMemo(() => {
    const counts = { pending: 0, inProgress: 0, delivered: 0, cancelled: 0 };
    filteredOrders.forEach((o) => {
      switch (o.order_status) {
        case "pending":
          counts.pending += 1;
          break;
        case "delivered":
        case "completed":
          counts.delivered += 1;
          break;
        case "cancelled":
        case "returned":
        case "refunded":
          counts.cancelled += 1;
          break;
        default:
          counts.inProgress += 1; // confirmed, processing, packed, shipped, out_for_delivery
      }
    });
    return counts;
  }, [filteredOrders]);

  if (loading || !rolesLoaded || !isReseller) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  const referralLink = `${window.location.origin}?ref=${user?.id?.slice(0, 8)}`;

  const copyReferral = () => {
    navigator.clipboard.writeText(referralLink);
    toast.success("Referral link copied!");
  };

  // P8: withdrawals created through request_withdrawal carry a ledger
  // hold (has_ledger_hold) — their money is already accounted inside
  // ledgerBalance, so they must be EXCLUDED from the two legacy sums
  // below or every new withdrawal would be deducted twice. Legacy rows
  // (no hold) keep the original behaviour exactly.
  const totalWithdrawnPaid = withdrawals.filter((w) => w.status === "paid" && !w.has_ledger_hold).reduce((s: number, w: any) => s + Number(w.amount), 0);
  const totalWithdrawnPending = withdrawals.filter((w) => (w.status === "pending" || w.status === "approved") && !w.has_ledger_hold).reduce((s: number, w: any) => s + Number(w.amount), 0);
  // Display-only totals for the stat cards: every row counts here,
  // held or not — these never feed the balance math above.
  const displayWithdrawnPending = withdrawals.filter((w) => w.status === "pending" || w.status === "approved").reduce((s: number, w: any) => s + Number(w.amount), 0);
  const displayWithdrawnPaid = withdrawals.filter((w) => w.status === "paid").reduce((s: number, w: any) => s + Number(w.amount), 0);
  // P7: the wallet ledger is the source of truth for reseller-order
  // profit (credited on delivery, reversed on cancel/return/refund).
  // Legacy commissions + admin credits are NOT in the ledger (no silent
  // money migration), so the spendable balance is legacy available plus
  // the ledger balance. Ledger starts at 0 for everyone, so this changes
  // nothing numerically until the first reseller order is delivered.
  const ledgerBalance = walletTxns.reduce((s: number, t: any) => s + Number(t.amount), 0);
  const availableBalance = totalEarned - totalWithdrawnPaid - totalWithdrawnPending + ledgerBalance;
  const totalCredits = credits.reduce((s: number, x: any) => s + Number(x.amount), 0);
  const totalCommission = commissions.reduce((s: number, x: any) => s + Number(x.commission_amount), 0);

  const handleWithdraw = async () => {
    const amount = Number(withdrawForm.amount);
    if (!amount || amount <= 0) { toast.error("সঠিক পরিমাণ লিখুন"); return; }
    if (amount < withdrawConfig.minAmount) { toast.error(`সর্বনিম্ন উত্তোলনের পরিমাণ ৳${withdrawConfig.minAmount}`); return; }
    if (amount > availableBalance) { toast.error(`অপর্যাপ্ত ব্যালেন্স — উত্তোলনযোগ্য: ৳${availableBalance}`); return; }
    if (!withdrawForm.details.trim()) { toast.error("অ্যাকাউন্ট নম্বর / বিবরণ দিন"); return; }
    // P8: the request_withdrawal RPC is the only writer — it re-checks
    // min/fee/daily-limit/balance server-side, records fee + net, and
    // posts the withdrawal_hold ledger row atomically.
    const { error } = await (supabase as any).rpc("request_withdrawal", {
      p_amount: amount,
      p_method: withdrawForm.method,
      p_account_number: withdrawForm.details.trim(),
    });
    if (error) toast.error(error.message);
    else {
      toast.success("উত্তোলনের আবেদন জমা হয়েছে");
      setShowWithdraw(false);
      setWithdrawForm({ amount: "", method: withdrawConfig.methods[0] || "bkash", details: "" });
      const [{ data }, { data: wt }] = await Promise.all([
        supabase.from("reseller_withdrawals").select("*").eq("reseller_id", user!.id).order("requested_at", { ascending: false }),
        (supabase as any).from("reseller_wallet_transactions").select("*").eq("reseller_id", user!.id).order("created_at", { ascending: false }).limit(100),
      ]);
      if (data) setWithdrawals(data);
      if (wt) setWalletTxns(wt);
    }
  };

  const totalWithdrawn = displayWithdrawnPaid;

  return (
    <div className="min-h-screen bg-background">
      <div className="container pt-4">
        <BackButton />
      </div>
      <header className="bg-gradient-primary text-primary-foreground">
        <div className="container flex items-center justify-between py-4">
          <div>
            <h1 className="text-lg font-display font-bold">Reseller Dashboard</h1>
            <p className="text-xs opacity-70">Mega Multi Shop</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative p-2 rounded-full hover:bg-white/10 transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-destructive text-destructive-foreground text-xs font-bold rounded-full flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
              
              {/* Notifications Dropdown */}
              {showNotifications && (
                <div className="absolute right-0 top-12 w-80 bg-card border border-border rounded-lg shadow-xl z-50">
                  <div className="flex items-center justify-between p-3 border-b border-border">
                    <h3 className="font-semibold text-foreground text-sm">Notifications</h3>
                    {unreadCount > 0 && (
                      <button onClick={markAllAsRead} className="text-xs text-primary hover:underline">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length > 0 ? (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3 border-b border-border last:border-0 ${!n.processed ? "bg-primary/5" : ""}`}
                        >
                          <div className="flex items-start gap-2">
                            <div className="w-8 h-8 rounded-full bg-success/10 flex items-center justify-center flex-shrink-0">
                              <DollarSign className="w-4 h-4 text-success" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground">
                                Commission Earned: <span className="text-success">৳{n.commission_amount}</span>
                              </p>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {new Date(n.created_at).toLocaleString("bn-BD")}
                              </p>
                            </div>
                            {!n.processed && (
                              <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mt-1.5" />
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-6 text-center text-muted-foreground text-sm">
                        <Bell className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        No notifications yet
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            
            <button onClick={() => { signOut(); navigate("/"); }} className="flex items-center gap-2 text-sm opacity-80 hover:opacity-100">
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        </div>
      </header>

      <div className="container py-6 space-y-6">
        {/* Account / Wallet Section */}
        <div className="bg-gradient-to-r from-primary/10 via-card to-success/10 rounded-xl border border-border p-6">
          <h2 className="font-display font-bold text-foreground text-lg mb-4 flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-primary" /> আমার অ্যাকাউন্ট
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
            <div className="bg-card rounded-xl border border-border p-5 text-center">
              <p className="text-2xl md:text-3xl font-bold text-success">৳{availableBalance.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground mt-1">বর্তমান ব্যালেন্স</p>
              <p className="text-xs text-muted-foreground mt-2">কমিশন + এডমিন ক্রেডিট + অর্ডারের লাভ</p>
            </div>
            <div className="bg-card rounded-xl border border-border p-5 text-center">
              <p className="text-2xl md:text-3xl font-bold text-primary">৳{totalEarned.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground mt-1">মোট আয়</p>
              <p className="text-xs text-muted-foreground mt-2">কমিশন + এডমিন ক্রেডিট</p>
            </div>
            <div className="bg-card rounded-xl border border-border p-5 text-center">
              <p className="text-2xl md:text-3xl font-bold text-primary">৳{totalCommission.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground mt-1">কমিশন আয়</p>
            </div>
            <div className="bg-card rounded-xl border border-border p-5 text-center">
              <p className="text-2xl md:text-3xl font-bold text-accent">৳{totalCredits.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground mt-1">এডমিন থেকে যোগকৃত</p>
            </div>
            <div className="bg-card rounded-xl border border-border p-5 text-center">
              <p className="text-2xl md:text-3xl font-bold text-warning">৳{displayWithdrawnPending.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground mt-1">উত্তোলন প্রক্রিয়াধীন</p>
              <p className="text-xs text-muted-foreground mt-2">অনুরোধ করা হয়েছে, এখনও পেমেন্ট হয়নি</p>
            </div>
            <div className="bg-card rounded-xl border border-border p-5 text-center">
              <p className="text-2xl md:text-3xl font-bold text-foreground">৳{totalWithdrawn.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground mt-1">মোট উত্তোলিত</p>
            </div>
          </div>
          <div className="bg-card/80 rounded-lg p-3 text-xs text-muted-foreground flex items-start gap-2">
            <TrendingUp className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />
            <span>প্রতিটি অর্ডার ডেলিভারি হওয়ার পর কমিশন এবং এডমিন কর্তৃক যোগকৃত টাকা স্বয়ংক্রিয়ভাবে যোগ হবে। যেকোনো সময় বিকাশ, নগদ বা ব্যাংকে উত্তোলন করতে পারবেন।</span>
          </div>
        </div>

        {/* P12: tier card — current tier + progress from lifetime
            completed sales (reseller_tier_status RPC). Renders nothing
            until the P12 migration is applied. */}
        <Suspense fallback={<ChartFallback />}>
          <ResellerTierCard userId={user!.id} />
        </Suspense>

        {/* P7: wallet ledger — balance + immutable transaction history */}
        <Suspense fallback={<ChartFallback />}>
          <WalletLedger txns={walletTxns} balance={ledgerBalance} />
        </Suspense>

        {/* P3: date filter — applies to the stats, charts, top products,
            sales table and export below. Wallet balances above stay all-time. */}
        <Suspense fallback={<ChartFallback />}>
          <ResellerDateFilter value={dateRange} onChange={setDateRange} />
        </Suspense>

        {/* Stats — filtered by the selected range */}
        <div>
          <p className="text-xs text-muted-foreground mb-2">
            নির্বাচিত সময়সীমার পরিসংখ্যান ({rangeLabelText}) • সব সময়: {totalOrders}টি অর্ডার, ৳{totalSalesAmount.toLocaleString()} বিক্রি
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-card rounded-lg border border-border p-5">
              <ShoppingCart className="w-6 h-6 text-primary mb-2" />
              <p className="text-2xl font-bold text-foreground">{filteredStats.totalOrders}</p>
              <p className="text-sm text-muted-foreground">মোট অর্ডার</p>
            </div>
            <div className="bg-card rounded-lg border border-border p-5">
              <Package className="w-6 h-6 text-primary mb-2" />
              <p className="text-2xl font-bold text-foreground">{filteredStats.totalItemsSold}</p>
              <p className="text-sm text-muted-foreground">মোট পণ্য বিক্রি</p>
            </div>
            <div className="bg-card rounded-lg border border-border p-5">
              <BarChart3 className="w-6 h-6 text-success mb-2" />
              <p className="text-2xl font-bold text-foreground">৳{filteredStats.totalSalesAmount.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground">মোট বিক্রি</p>
            </div>
            <div className="bg-card rounded-lg border border-border p-5">
              <TrendingUp className="w-6 h-6 text-success mb-2" />
              <p className="text-2xl font-bold text-foreground">৳{filteredStats.totalCommission.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground">মোট লাভ (কমিশন)</p>
            </div>
          </div>
        </div>

        {/* Order states — real orders.order_status, filtered by the range.
            Referral orders only: reseller-placed orders (P6) do not exist yet. */}
        <div className="bg-card rounded-lg border border-border p-5">
          <h2 className="font-display font-bold text-foreground mb-3 flex items-center gap-2">
            <Clock className="w-5 h-5 text-primary" /> অর্ডারের অবস্থা
            <span className="text-xs font-normal text-muted-foreground">({rangeLabelText} • রেফারেল অর্ডার)</span>
          </h2>
          {filteredOrders.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="rounded-lg bg-muted/50 p-4 text-center">
                <Hourglass className="w-5 h-5 text-warning mx-auto mb-1" />
                <p className="text-xl font-bold text-foreground">{orderStatusCounts.pending}</p>
                <p className="text-xs text-muted-foreground mt-0.5">মুলতুবি</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-4 text-center">
                <Clock className="w-5 h-5 text-info mx-auto mb-1" />
                <p className="text-xl font-bold text-foreground">{orderStatusCounts.inProgress}</p>
                <p className="text-xs text-muted-foreground mt-0.5">প্রক্রিয়াধীন</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-4 text-center">
                <CheckCircle2 className="w-5 h-5 text-success mx-auto mb-1" />
                <p className="text-xl font-bold text-foreground">{orderStatusCounts.delivered}</p>
                <p className="text-xs text-muted-foreground mt-0.5">ডেলিভার হয়েছে</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-4 text-center">
                <XCircle className="w-5 h-5 text-destructive mx-auto mb-1" />
                <p className="text-xl font-bold text-foreground">{orderStatusCounts.cancelled}</p>
                <p className="text-xs text-muted-foreground mt-0.5">বাতিল / ফেরত</p>
              </div>
            </div>
          ) : (
            <div className="text-center py-4">
              <ShoppingCart className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
              <p className="text-sm text-muted-foreground">এই সময়ে কোনো রেফারেল অর্ডার নেই</p>
              <p className="text-xs text-muted-foreground mt-1">অর্ডার এলে এখানে তার অবস্থা দেখা যাবে।</p>
            </div>
          )}
        </div>

        {/* Referral link */}
        <div className="bg-card rounded-lg border border-border p-5">
          <h2 className="font-display font-bold text-foreground mb-3 flex items-center gap-2"><Link2 className="w-5 h-5" /> Your Referral Link</h2>
          <div className="flex gap-2">
            <input value={referralLink} readOnly className="min-w-0 flex-1 px-3 py-2 rounded-lg border border-input bg-muted text-foreground text-sm" />
            <button onClick={copyReferral} className="flex items-center gap-1 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
              <Copy className="w-4 h-4" /> Copy
            </button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">Share this link to earn 10% commission on every order!</p>
          <div className="flex gap-2 mt-3">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Mega Multi Shop এ শপিং করুন! আমার লিংক দিয়ে অর্ডার করুন: ${referralLink}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-medium hover:bg-green-700 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" /> WhatsApp
            </a>
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralLink)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" /> Facebook
            </a>
          </div>
        </div>

        {/* AI Performance Summary */}
        <Suspense fallback={<ChartFallback />}>
          <ResellerAISummary
            stats={{
              totalOrders: filteredStats.totalOrders,
              totalItemsSold: filteredStats.totalItemsSold,
              totalSalesAmount: filteredStats.totalSalesAmount,
              totalCommission: filteredStats.totalCommission,
              availableBalance,
            }}
            topProducts={filteredTopProducts}
            recentSales={filteredSalesDetails.slice(0, 10)}
          />
        </Suspense>

        {/* AI Chat Assistant CTA */}
        <div className="bg-gradient-to-r from-primary/15 via-card to-success/15 rounded-xl border border-border p-5 flex flex-col md:flex-row md:items-center gap-4 justify-between">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
              <Bell className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="font-bold text-foreground text-base">🤖 AI অ্যাসিস্ট্যান্টের সাথে চ্যাট করুন</h3>
              <p className="text-xs text-muted-foreground mt-1">
                আপনার অর্ডার, কমিশন, ব্যালেন্স ও পারফরম্যান্স সম্পর্কে বাংলা বা ইংরেজিতে যেকোনো প্রশ্ন করুন।
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("open-chatbot", { detail: { prompt: "আমার সাম্প্রতিক অর্ডার ও কমিশনের একটি বিশ্লেষণ দিন এবং পরবর্তী পদক্ষেপ সাজেস্ট করুন।" } }))}
              className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity"
            >
              ✨ AI ইনসাইট চান
            </button>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("open-chatbot"))}
              className="px-4 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-medium hover:bg-accent transition-colors"
            >
              💬 চ্যাট খুলুন
            </button>
          </div>
        </div>

        {/* Export Report */}
        <Suspense fallback={<ChartFallback />}>
          <ExportReport
            stats={{
              totalOrders: filteredStats.totalOrders,
              totalItemsSold: filteredStats.totalItemsSold,
              totalSalesAmount: filteredStats.totalSalesAmount,
              totalCommission: filteredStats.totalCommission,
              availableBalance,
            }}
            topProducts={filteredTopProducts}
            salesDetails={filteredSalesDetails}
            rangeLabel={rangeLabelText}
          />
        </Suspense>

        {/* P12: wallet statement — ledger CSV + printable statement for
            the SAME selected range as the sales export above */}
        <Suspense fallback={<ChartFallback />}>
          <WalletStatement userId={user!.id} range={range} rangeLabel={rangeLabelText} />
        </Suspense>

        {/* Charts always render now — with a date range that has no sales
            they show an honest empty state instead of disappearing. */}
        <Suspense fallback={<ChartFallback />}>
          <ResellerCharts
            salesDetails={filteredSalesDetails}
            commissions={filteredCommissions}
            rangeLabel={rangeLabelText}
          />
        </Suspense>

        {/* Shop Name */}
        <Suspense fallback={<ChartFallback />}>
          <ShopNameEditor userId={user!.id} />
        </Suspense>

        {/* Import from Amazon / AliExpress */}
        <Suspense fallback={<ChartFallback />}>
          <ImportProductDialog />
        </Suspense>

        {/* My Products */}
        <Suspense fallback={<ChartFallback />}>
          <ResellerProducts userId={user!.id} />
        </Suspense>

        {/* Shop catalog with custom pricing (phase 4) */}
        <Suspense fallback={<ChartFallback />}>
          <ResellerCatalog userId={user!.id} />
        </Suspense>

        {/* Customer CRM (phase 5) */}
        <Suspense fallback={<ChartFallback />}>
          <ResellerCRM userId={user!.id} />
        </Suspense>

        {/* Reseller orders (phase 6) */}
        <Suspense fallback={<ChartFallback />}>
          <ResellerOrders userId={user!.id} />
        </Suspense>

        {/* Marketing tools: referral performance, reseller coupons, share helpers (phase 9) */}
        <Suspense fallback={<ChartFallback />}>
          <ResellerMarketing userId={user!.id} />
        </Suspense>

        {/* Notifications (phase 10): same component + table as the
            customer dashboard — list, unread highlighting, mark-all-read */}
        <div>
          <h2 className="font-display font-bold text-foreground mb-3 flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary" /> নোটিফিকেশন
          </h2>
          <Suspense fallback={<ChartFallback />}>
            <DashboardNotifications userId={user!.id} />
          </Suspense>
        </div>

        {/* Support tickets (phase 10) */}
        <Suspense fallback={<ChartFallback />}>
          <SupportTickets userId={user!.id} defaultCategory="reseller" />
        </Suspense>


        {/* Top Selling Products */}
        <div className="bg-card rounded-lg border border-border p-5">
          <h2 className="font-display font-bold text-foreground mb-3 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" /> Top Selling Products (Your Referrals)
            <span className="text-xs font-normal text-muted-foreground">({rangeLabelText})</span>
          </h2>
          <div className="space-y-2">
            {filteredTopProducts.map((product, index) => (
              <div key={product.product_name} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-3">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    index === 0 ? "bg-yellow-500 text-white" : index === 1 ? "bg-gray-400 text-white" : index === 2 ? "bg-amber-600 text-white" : "bg-muted text-muted-foreground"
                  }`}>
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-medium text-foreground text-sm">{product.product_name}</p>
                    <p className="text-xs text-muted-foreground">{product.total_quantity} units sold</p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-success">৳{product.total_sales.toLocaleString()}</span>
              </div>
            ))}
            {filteredTopProducts.length === 0 && (
              <div className="text-center py-6">
                <Package className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
                <p className="text-sm text-muted-foreground">এই সময়ে আপনার রেফারেলে কোনো বিক্রি হয়নি</p>
                <p className="text-xs text-muted-foreground mt-1">Share your referral link to start earning!</p>
              </div>
            )}
          </div>
        </div>

        {/* Detailed Sales Breakdown */}
        <div className="bg-card rounded-lg border border-border p-5">
          <h2 className="font-display font-bold text-foreground mb-3 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" /> বিক্রির বিস্তারিত তথ্য
            <span className="text-xs font-normal text-muted-foreground">({rangeLabelText})</span>
          </h2>
          {filteredSalesDetails.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-2 px-3 text-muted-foreground font-medium">তারিখ</th>
                    <th className="text-left py-2 px-3 text-muted-foreground font-medium">পণ্যের নাম</th>
                    <th className="text-center py-2 px-3 text-muted-foreground font-medium">পরিমাণ</th>
                    <th className="text-right py-2 px-3 text-muted-foreground font-medium">দাম</th>
                    <th className="text-right py-2 px-3 text-muted-foreground font-medium">মোট</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSalesDetails.map((sale, i) => (
                    <tr key={`${sale.order_id}-${i}`} className="border-b border-border/50 hover:bg-muted/30 align-top">
                      <td className="py-2 px-3 text-muted-foreground text-xs">
                        {sale.order_date ? new Date(sale.order_date).toLocaleDateString("bn-BD") : "-"}
                      </td>
                      <td className="py-2 px-3 text-foreground font-medium">
                        {sale.product_name}
                        <div className="mt-1">
                          <Suspense fallback={null}>
                            <OrderAIInsight
                              orderId={sale.order_id}
                              productName={sale.product_name}
                              quantity={sale.quantity}
                              price={sale.price}
                              total={sale.total}
                              orderDate={sale.order_date}
                            />
                          </Suspense>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-center text-foreground">{sale.quantity}</td>
                      <td className="py-2 px-3 text-right text-muted-foreground">৳{sale.price.toLocaleString()}</td>
                      <td className="py-2 px-3 text-right text-success font-semibold">৳{sale.total.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-6">
              <BarChart3 className="w-10 h-10 mx-auto text-muted-foreground/50 mb-2" />
              <p className="text-sm text-muted-foreground">এই সময়ে কোনো বিক্রি হয়নি</p>
              <p className="text-xs text-muted-foreground mt-1">রেফারেল লিংক শেয়ার করে আয় শুরু করুন!</p>
            </div>
          )}
        </div>

        {/* Withdraw */}
        <div className="bg-card rounded-lg border border-border p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-foreground">Withdrawals</h2>
            <button onClick={() => setShowWithdraw(!showWithdraw)} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
              Request Withdrawal
            </button>
          </div>
          {showWithdraw && (
            <div className="mb-4 p-4 bg-muted rounded-lg space-y-3">
              <div>
                <input
                  type="number"
                  placeholder="Amount (BDT)"
                  value={withdrawForm.amount}
                  onChange={(e) => setWithdrawForm({ ...withdrawForm, amount: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
                />
                <p className="text-xs text-muted-foreground mt-1.5">
                  সর্বনিম্ন উত্তোলন: ৳{withdrawConfig.minAmount.toLocaleString()}
                  {withdrawConfig.feePercent > 0 && <> • ফি: {withdrawConfig.feePercent}%</>}
                  {withdrawConfig.dailyLimit !== null && <> • দৈনিক সীমা: ৳{withdrawConfig.dailyLimit.toLocaleString()}</>}
                  {" "}• উত্তোলনযোগ্য ব্যালেন্স: ৳{availableBalance.toLocaleString()}
                </p>
                {Number(withdrawForm.amount) > 0 && (() => {
                  const { fee, net } = withdrawalFee(Number(withdrawForm.amount), withdrawConfig);
                  return (
                    <p className="text-xs mt-1 font-medium text-foreground">
                      {fee > 0
                        ? <>ফি: ৳{fee.toLocaleString()} • <span className="text-success">আপনি পাবেন: ৳{net.toLocaleString()}</span></>
                        : <span className="text-success">আপনি পাবেন: ৳{net.toLocaleString()} (কোনো ফি নেই)</span>}
                    </p>
                  );
                })()}
              </div>
              <select
                value={withdrawForm.method}
                onChange={(e) => setWithdrawForm({ ...withdrawForm, method: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
              >
                {withdrawConfig.methods.map((m) => (
                  <option key={m} value={m}>{WITHDRAWAL_METHOD_LABELS[m] || m}</option>
                ))}
              </select>
              <input
                placeholder="Payment details (account number)"
                value={withdrawForm.details}
                onChange={(e) => setWithdrawForm({ ...withdrawForm, details: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm"
                maxLength={200}
              />
              <button onClick={handleWithdraw} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">Submit</button>
            </div>
          )}
          <div className="space-y-2">
            {withdrawals.map((w) => (
              <div key={w.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div>
                  <p className="font-medium text-foreground text-sm">৳{w.amount}</p>
                  <p className="text-xs text-muted-foreground">{new Date(w.requested_at).toLocaleDateString()} • {WITHDRAWAL_METHOD_LABELS[w.payment_method] || w.payment_method}</p>
                  {w.net_amount != null && Number(w.fee_amount) > 0 && <p className="text-xs text-muted-foreground">ফি: ৳{Number(w.fee_amount).toLocaleString()} • প্রাপ্য: <span className="text-success font-medium">৳{Number(w.net_amount).toLocaleString()}</span></p>}
                  {w.status === "rejected" && w.rejection_reason && <p className="text-xs text-destructive">কারণ: {w.rejection_reason}</p>}
                  {w.status === "paid" && w.transaction_id && <p className="text-xs font-mono text-success">TrxID: {w.transaction_id}</p>}
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                  w.status === "paid" ? "bg-success/10 text-success" : w.status === "approved" ? "bg-info/10 text-info" : w.status === "rejected" ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-warning"
                }`}>{w.status}</span>
              </div>
            ))}
            {withdrawals.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No withdrawals yet</p>}
          </div>
        </div>

        {/* Commission history */}
        <div className="bg-card rounded-lg border border-border p-5">
          <h2 className="font-display font-bold text-foreground mb-3">Commission History</h2>
          <div className="space-y-2">
            {commissions.map((c) => (
              <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div>
                  <p className="font-medium text-foreground text-sm">৳{c.commission_amount}</p>
                  <p className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</p>
                </div>
                <span className="text-xs text-success font-medium">Earned</span>
              </div>
            ))}
            {commissions.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No commissions yet</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
