import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Bell, BellOff, Check } from "lucide-react";

export default function DashboardNotifications({ userId }: { userId: string }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { data } = await (supabase as any)
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    setRows(data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const markAllRead = async () => {
    await (supabase as any)
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);
    load();
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="bg-card rounded-xl border border-border p-10 text-center shadow-card">
        <BellOff className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
        <p className="font-medium text-foreground">কোনো নোটিফিকেশন নেই</p>
        <p className="text-sm text-muted-foreground mt-1">অর্ডার আপডেট এখানে দেখা যাবে</p>
      </div>
    );
  }

  const unread = rows.filter((r) => !r.is_read).length;

  return (
    <div className="space-y-3">
      {unread > 0 && (
        <button
          onClick={markAllRead}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm hover:bg-muted/50"
        >
          <Check className="w-4 h-4" /> সব পড়া হয়েছে ({unread})
        </button>
      )}
      {rows.map((n) => {
        const body = (
          <div
            className={`bg-card rounded-xl border p-4 shadow-card ${
              n.is_read ? "border-border" : "border-primary/40 bg-primary/5"
            }`}
          >
            <div className="flex items-start gap-3">
              <Bell className={`w-4 h-4 mt-0.5 flex-shrink-0 ${n.is_read ? "text-muted-foreground" : "text-primary"}`} />
              <div className="min-w-0">
                <p className="font-medium text-foreground text-sm">{n.title}</p>
                {n.message && <p className="text-sm text-muted-foreground mt-0.5">{n.message}</p>}
                <p className="text-xs text-muted-foreground mt-1">
                  {new Date(n.created_at).toLocaleString("en-GB")}
                </p>
              </div>
            </div>
          </div>
        );
        return n.link ? (
          <Link key={n.id} to={n.link} className="block">
            {body}
          </Link>
        ) : (
          <div key={n.id}>{body}</div>
        );
      })}
    </div>
  );
}
