import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { LifeBuoy, Loader2, Send, XCircle } from "lucide-react";
import { TICKET_CATEGORIES, TICKET_STATUS } from "@/components/support/SupportTickets";

/**
 * Reseller programme phase 10: admin support-ticket desk.
 *
 * Lists every row of public.support_tickets (admin SELECT via the
 * has_role('admin') RLS policies in migration 20261208260000), with a
 * status filter. Replying writes admin_reply + replied_at and moves
 * the ticket to 'answered' — a DB trigger then notifies the ticket
 * owner in-app. Closing sets status 'closed'. Reply/close are plain
 * table updates by the signed-in admin; RLS is the only gate, exactly
 * like the other admin tabs' direct table writes.
 */

type Ticket = {
  id: string;
  user_id: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
};

const FILTERS = [
  { id: "all", label: "সব" },
  { id: "open", label: "খোলা আছে" },
  { id: "answered", label: "উত্তর দেওয়া হয়েছে" },
  { id: "closed", label: "বন্ধ" },
] as const;

export default function SupportTicketsTab() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await (supabase as any)
      .from("support_tickets")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    setTickets((data as Ticket[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const reply = async (t: Ticket) => {
    const text = (drafts[t.id] ?? "").trim();
    if (!text) {
      toast.error("উত্তর লিখুন");
      return;
    }
    setBusyId(t.id);
    const { error } = await (supabase as any)
      .from("support_tickets")
      .update({ admin_reply: text, replied_at: new Date().toISOString(), status: "answered" })
      .eq("id", t.id);
    setBusyId(null);
    if (error) {
      toast.error("উত্তর পাঠানো যায়নি");
      return;
    }
    toast.success("উত্তর পাঠানো হয়েছে — গ্রাহক নোটিফিকেশন পাবেন");
    setDrafts((d) => ({ ...d, [t.id]: "" }));
    load();
  };

  const close = async (t: Ticket) => {
    setBusyId(t.id);
    const { error } = await (supabase as any)
      .from("support_tickets")
      .update({ status: "closed" })
      .eq("id", t.id);
    setBusyId(null);
    if (error) {
      toast.error("টিকিট বন্ধ করা যায়নি");
      return;
    }
    toast.success("টিকিট বন্ধ করা হয়েছে");
    load();
  };

  const visible = filter === "all" ? tickets : tickets.filter((t) => t.status === filter);
  const openCount = tickets.filter((t) => t.status === "open").length;

  return (
    <div className="bg-card rounded-lg border border-border p-4 sm:p-5">
      <h2 className="font-display font-bold text-foreground mb-1 flex items-center gap-2">
        <LifeBuoy className="w-5 h-5 text-primary" /> সাপোর্ট টিকিট
        {openCount > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-warning/10 text-warning text-xs font-semibold">
            {openCount}টি উত্তরের অপেক্ষায়
          </span>
        )}
      </h2>
      <p className="text-xs text-muted-foreground mb-4">
        গ্রাহক ও রিসেলারদের পাঠানো টিকিট — উত্তর দিলে টিকিটের মালিক নোটিফিকেশন পাবেন।
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
              filter === f.id
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">এই তালিকায় কোনো টিকিট নেই</p>
      ) : (
        <div className="space-y-3">
          {visible.map((t) => {
            const st = TICKET_STATUS[t.status] ?? TICKET_STATUS.open;
            return (
              <div key={t.id} className="rounded-lg border border-border p-3 sm:p-4 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <p className="font-medium text-foreground text-sm min-w-0 break-words">{t.subject}</p>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>{st.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {TICKET_CATEGORIES[t.category] ?? t.category} ·{" "}
                    {new Date(t.created_at).toLocaleString("en-GB")} · ইউজার {t.user_id.slice(0, 8)}…
                  </span>
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">{t.message}</p>

                {t.admin_reply && (
                  <div className="mt-2 rounded-lg bg-primary/5 border border-primary/20 p-3">
                    <p className="text-xs font-semibold text-primary mb-1">
                      আগের উত্তর
                      {t.replied_at && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {new Date(t.replied_at).toLocaleString("en-GB")}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-foreground whitespace-pre-wrap break-words">{t.admin_reply}</p>
                  </div>
                )}

                {t.status !== "closed" && (
                  <div className="mt-3 space-y-2">
                    <textarea
                      value={drafts[t.id] ?? ""}
                      onChange={(e) => setDrafts((d) => ({ ...d, [t.id]: e.target.value }))}
                      placeholder="উত্তর লিখুন…"
                      rows={2}
                      maxLength={2000}
                      className="w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => reply(t)}
                        disabled={busyId === t.id}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
                      >
                        {busyId === t.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        উত্তর পাঠান
                      </button>
                      <button
                        onClick={() => close(t)}
                        disabled={busyId === t.id}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-60"
                      >
                        <XCircle className="w-4 h-4" /> বন্ধ করুন
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
