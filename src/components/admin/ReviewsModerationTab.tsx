import { useCallback, useEffect, useState } from "react";
import { Check, EyeOff, XCircle, Trash2, Star, Search, MessageSquare, BadgeCheck, Send, CornerDownRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchVerifiedReviewers } from "@/lib/verifiedPurchase";

/**
 * Roadmap step 6 — review moderation + product Q&A moderation (admin).
 *
 * Reviews: only 'approved' rows are publicly visible (RLS). Pre-existing
 * reviews were backfilled to 'approved' by the migration, so nothing
 * disappears on ship. Approve / Hide / Reject / Delete here.
 *
 * Q&A: new questions arrive 'pending'. Answering a pending question
 * publishes it (status -> 'approved') together with the answer; Approve
 * publishes without an answer; Hide / Delete moderate.
 *
 * Verified-purchase badge: a reviewer is verified only with a delivered /
 * completed order containing that product (RPC `verified_reviewers`).
 * Cards (not tables) so the view fits the owner's 360px phone.
 */

type ReviewStatus = "approved" | "pending" | "hidden" | "rejected";
type QAStatus = "approved" | "pending" | "hidden";

type ReviewRow = {
  id: string;
  product_id: string;
  user_id: string | null;
  user_name: string;
  rating: number;
  comment: string | null;
  images: string[];
  status: ReviewStatus;
  created_at: string;
  products?: { name: string } | null;
};

type QuestionRow = {
  id: string;
  product_id: string;
  user_id: string;
  user_name: string;
  question: string;
  answer: string | null;
  answered_by: string | null;
  status: QAStatus;
  created_at: string;
  answered_at: string | null;
  products?: { name: string } | null;
};

const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  approved: "অনুমোদিত",
  pending: "পেন্ডিং",
  hidden: "লুকানো",
  rejected: "বাতিল",
};

const REVIEW_STATUS_STYLES: Record<ReviewStatus, string> = {
  approved: "bg-success/10 text-success",
  pending: "bg-warning/10 text-warning",
  hidden: "bg-muted text-muted-foreground",
  rejected: "bg-destructive/10 text-destructive",
};

const QA_STATUS_LABELS: Record<QAStatus, string> = {
  approved: "প্রকাশিত",
  pending: "পেন্ডিং",
  hidden: "লুকানো",
};

function ListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-16 rounded-lg" />
      ))}
    </div>
  );
}

export default function ReviewsModerationTab() {
  const { user } = useAuth();
  const [view, setView] = useState<"reviews" | "qa">("reviews");

  return (
    <div>
      <div className="mb-4 flex gap-2">
        {(
          [
            { id: "reviews" as const, label: "রিভিউ মডারেশন" },
            { id: "qa" as const, label: "প্রশ্নোত্তর (Q&A)" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setView(t.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              view === t.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {view === "reviews" ? <ReviewsModeration /> : <QAModeration adminId={user?.id} />}
    </div>
  );
}

/* ── Reviews moderation ── */
function ReviewsModeration() {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ReviewStatus>("all");
  const [verifiedByProduct, setVerifiedByProduct] = useState<Record<string, Set<string>>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    const { data } = await (supabase as any)
      .from("reviews")
      .select("*, products(name)")
      .order("created_at", { ascending: false })
      .limit(100);
    const rows = (data || []) as ReviewRow[];
    setReviews(rows);
    setLoading(false);
    // Verified-purchase flags, one RPC call per distinct product on screen.
    const productIds = [...new Set(rows.map((r) => r.product_id))];
    const entries = await Promise.all(
      productIds.map(async (pid) => [pid, await fetchVerifiedReviewers(pid)] as const)
    );
    setVerifiedByProduct(Object.fromEntries(entries));
  }, []);

  useEffect(() => { fetchReviews(); }, [fetchReviews]);

  useEffect(() => {
    const channel = supabase
      .channel("admin-reviews-moderation")
      .on("postgres_changes", { event: "*", schema: "public", table: "reviews" }, () => fetchReviews())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchReviews]);

  const setStatus = async (id: string, status: ReviewStatus) => {
    setBusy(id);
    const { error } = await (supabase as any).from("reviews").update({ status }).eq("id", id);
    setBusy(null);
    if (error) toast.error(error.message);
    else {
      setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      toast.success(status === "approved" ? "রিভিউ অনুমোদিত" : status === "hidden" ? "রিভিউ লুকানো হয়েছে" : "রিভিউ বাতিল হয়েছে");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this review?")) return;
    setBusy(id);
    const { error } = await supabase.from("reviews").delete().eq("id", id);
    setBusy(null);
    if (error) toast.error(error.message);
    else {
      setReviews((prev) => prev.filter((r) => r.id !== id));
      toast.success("Review deleted");
    }
  };

  const filtered = reviews.filter((r) => {
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      r.user_name?.toLowerCase().includes(s) ||
      r.comment?.toLowerCase().includes(s) ||
      r.products?.name?.toLowerCase().includes(s)
    );
  });

  const counts = reviews.reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    },
    { approved: 0, pending: 0, hidden: 0, rejected: 0 } as Record<ReviewStatus, number>
  );

  if (loading) return <ListSkeleton count={5} />;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium">মোট {reviews.length}</span>
        {(Object.keys(REVIEW_STATUS_LABELS) as ReviewStatus[]).map((s) => (
          <span key={s} className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${REVIEW_STATUS_STYLES[s]}`}>
            {REVIEW_STATUS_LABELS[s]} {counts[s]}
          </span>
        ))}
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="নাম, প্রোডাক্ট বা কমেন্ট দিয়ে খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-border bg-card py-2.5 pl-10 pr-4 text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | ReviewStatus)}
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="all">সব স্ট্যাটাস</option>
          {(Object.keys(REVIEW_STATUS_LABELS) as ReviewStatus[]).map((s) => (
            <option key={s} value={s}>{REVIEW_STATUS_LABELS[s]}</option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        {filtered.map((r) => {
          const verified = !!r.user_id && verifiedByProduct[r.product_id]?.has(r.user_id);
          return (
            <div key={r.id} className="min-w-0 rounded-lg border border-border bg-card p-3 sm:p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-foreground">{r.user_name}</p>
                    <span className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star key={i} className={`h-3.5 w-3.5 ${i <= r.rating ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground/30"}`} />
                      ))}
                    </span>
                    {verified && (
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
                        <BadgeCheck className="h-3 w-3" /> Verified Purchase
                      </span>
                    )}
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${REVIEW_STATUS_STYLES[r.status]}`}>
                      {REVIEW_STATUS_LABELS[r.status]}
                    </span>
                  </div>
                  <p className="mb-1 text-xs text-muted-foreground">
                    প্রোডাক্ট: <span className="font-medium text-foreground">{r.products?.name || "Unknown"}</span>
                  </p>
                  {r.comment && <p className="break-words text-sm text-muted-foreground">{r.comment}</p>}
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {new Date(r.created_at).toLocaleDateString("bn-BD", { year: "numeric", month: "long", day: "numeric" })}
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(r.id)}
                  disabled={busy === r.id}
                  className="shrink-0 rounded bg-destructive/10 p-1.5 text-destructive hover:bg-destructive/20 disabled:opacity-50"
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {r.status !== "approved" && (
                  <button
                    onClick={() => setStatus(r.id, "approved")}
                    disabled={busy === r.id}
                    className="flex items-center gap-1 rounded-lg bg-success/10 px-2.5 py-1.5 text-xs font-medium text-success hover:bg-success/20 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                )}
                {r.status !== "hidden" && (
                  <button
                    onClick={() => setStatus(r.id, "hidden")}
                    disabled={busy === r.id}
                    className="flex items-center gap-1 rounded-lg bg-muted px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/70 disabled:opacity-50"
                  >
                    <EyeOff className="h-3.5 w-3.5" /> Hide
                  </button>
                )}
                {r.status !== "rejected" && (
                  <button
                    onClick={() => setStatus(r.id, "rejected")}
                    disabled={busy === r.id}
                    className="flex items-center gap-1 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/20 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && <p className="py-8 text-center text-muted-foreground">কোনো রিভিউ পাওয়া যায়নি</p>}
      </div>
    </div>
  );
}

/* ── Q&A moderation ── */
function QAModeration({ adminId }: { adminId: string | undefined }) {
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | QAStatus>("all");
  const [search, setSearch] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const fetchQuestions = useCallback(async () => {
    setLoading(true);
    const { data } = await (supabase as any)
      .from("product_questions")
      .select("*, products(name)")
      .order("created_at", { ascending: false })
      .limit(100);
    const rows = (data || []) as QuestionRow[];
    setQuestions(rows);
    setAnswers(Object.fromEntries(rows.map((q) => [q.id, q.answer || ""])));
    setLoading(false);
  }, []);

  useEffect(() => { fetchQuestions(); }, [fetchQuestions]);

  useEffect(() => {
    const channel = supabase
      .channel("admin-qa-moderation")
      .on("postgres_changes", { event: "*", schema: "public", table: "product_questions" }, () => fetchQuestions())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchQuestions]);

  const setStatus = async (id: string, status: QAStatus) => {
    setBusy(id);
    const { error } = await (supabase as any).from("product_questions").update({ status }).eq("id", id);
    setBusy(null);
    if (error) toast.error(error.message);
    else {
      setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, status } : q)));
      toast.success(status === "approved" ? "প্রশ্ন প্রকাশিত হয়েছে" : "প্রশ্ন লুকানো হয়েছে");
    }
  };

  const submitAnswer = async (q: QuestionRow) => {
    const answer = (answers[q.id] || "").trim();
    if (!answer) {
      toast.error("উত্তরটি লিখুন");
      return;
    }
    setBusy(q.id);
    const { error } = await (supabase as any)
      .from("product_questions")
      .update({
        answer,
        answered_by: adminId ?? null,
        answered_at: new Date().toISOString(),
        status: "approved",
      })
      .eq("id", q.id);
    setBusy(null);
    if (error) toast.error(error.message);
    else {
      setQuestions((prev) =>
        prev.map((x) => (x.id === q.id ? { ...x, answer, status: "approved" as QAStatus, answered_at: new Date().toISOString() } : x))
      );
      toast.success("উত্তর দেওয়া হয়েছে ও প্রকাশিত হয়েছে");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this question?")) return;
    setBusy(id);
    const { error } = await (supabase as any).from("product_questions").delete().eq("id", id);
    setBusy(null);
    if (error) toast.error(error.message);
    else {
      setQuestions((prev) => prev.filter((q) => q.id !== id));
      toast.success("প্রশ্ন মুছে ফেলা হয়েছে");
    }
  };

  const filtered = questions.filter((q) => {
    if (statusFilter !== "all" && q.status !== statusFilter) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      q.user_name?.toLowerCase().includes(s) ||
      q.question?.toLowerCase().includes(s) ||
      q.products?.name?.toLowerCase().includes(s)
    );
  });

  const pendingCount = questions.filter((q) => q.status === "pending").length;

  if (loading) return <ListSkeleton count={5} />;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium">মোট {questions.length}</span>
        <span className="rounded-full bg-warning/10 px-2.5 py-1 text-[11px] font-medium text-warning">
          পেন্ডিং {pendingCount}
        </span>
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="নাম, প্রোডাক্ট বা প্রশ্ন দিয়ে খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-border bg-card py-2.5 pl-10 pr-4 text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | QAStatus)}
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="all">সব স্ট্যাটাস</option>
          {(Object.keys(QA_STATUS_LABELS) as QAStatus[]).map((s) => (
            <option key={s} value={s}>{QA_STATUS_LABELS[s]}</option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        {filtered.map((q) => (
          <div key={q.id} className="min-w-0 rounded-lg border border-border bg-card p-3 sm:p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <MessageSquare className="h-3.5 w-3.5 text-primary" /> {q.user_name}
                  </p>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      q.status === "approved"
                        ? "bg-success/10 text-success"
                        : q.status === "pending"
                          ? "bg-warning/10 text-warning"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {QA_STATUS_LABELS[q.status]}
                  </span>
                </div>
                <p className="mb-1 text-xs text-muted-foreground">
                  প্রোডাক্ট: <span className="font-medium text-foreground">{q.products?.name || "Unknown"}</span>
                </p>
                <p className="break-words text-sm text-foreground">{q.question}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {new Date(q.created_at).toLocaleDateString("bn-BD", { year: "numeric", month: "long", day: "numeric" })}
                </p>
              </div>
              <button
                onClick={() => handleDelete(q.id)}
                disabled={busy === q.id}
                className="shrink-0 rounded bg-destructive/10 p-1.5 text-destructive hover:bg-destructive/20 disabled:opacity-50"
                title="Delete"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            {q.answer && (
              <div className="mt-3 rounded-lg bg-muted/60 p-3">
                <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <CornerDownRight className="h-3.5 w-3.5" /> বর্তমান উত্তর
                </p>
                <p className="break-words text-sm text-foreground">{q.answer}</p>
              </div>
            )}

            <div className="mt-3">
              <textarea
                value={answers[q.id] || ""}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="উত্তর লিখুন..."
                rows={2}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  onClick={() => submitAnswer(q)}
                  disabled={busy === q.id}
                  className="flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> উত্তর দিন ও প্রকাশ করুন
                </button>
                {q.status !== "approved" && (
                  <button
                    onClick={() => setStatus(q.id, "approved")}
                    disabled={busy === q.id}
                    className="flex items-center gap-1 rounded-lg bg-success/10 px-2.5 py-1.5 text-xs font-medium text-success hover:bg-success/20 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" /> শুধু প্রকাশ করুন
                  </button>
                )}
                {q.status !== "hidden" && (
                  <button
                    onClick={() => setStatus(q.id, "hidden")}
                    disabled={busy === q.id}
                    className="flex items-center gap-1 rounded-lg bg-muted px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/70 disabled:opacity-50"
                  >
                    <EyeOff className="h-3.5 w-3.5" /> Hide
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <p className="py-8 text-center text-muted-foreground">কোনো প্রশ্ন পাওয়া যায়নি</p>}
      </div>
    </div>
  );
}
