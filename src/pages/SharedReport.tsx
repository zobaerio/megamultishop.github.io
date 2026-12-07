import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Loader2, FileDown, Lock, Clock, Eye, ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface ShareMeta {
  title: string;
  filename: string;
  mime_type: string;
  expires_at: string | null;
  max_views: number | null;
  view_count: number;
  password_required: boolean;
}

export default function SharedReport() {
  const { token } = useParams<{ token: string }>();
  const [meta, setMeta] = useState<ShareMeta | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("get-report-share", {
          body: { token, mode: "info" },
        });
        if (error) throw error;
        if ((data as any)?.error) throw new Error((data as any).error);
        setMeta((data as any).share);
      } catch (e: any) {
        setError(e.message || "লিংক পাওয়া যায়নি");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const download = async () => {
    setDownloading(true);
    setError("");
    try {
      const { data, error } = await supabase.functions.invoke("get-report-share", {
        body: { token, password },
      });
      if (error) throw error;
      const payload: any = data;
      if (payload?.error) throw new Error(payload.error);
      const url = payload.download_url;
      const a = document.createElement("a");
      a.href = url;
      a.download = meta?.filename || "report";
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (meta) setMeta({ ...meta, view_count: meta.view_count + 1 });
    } catch (e: any) {
      setError(e.message || "ডাউনলোড ব্যর্থ");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-card rounded-2xl border border-border shadow-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <FileDown className="w-6 h-6 text-primary" />
          <h1 className="font-display text-lg font-bold">শেয়ার্ড রিপোর্ট</h1>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> লোড হচ্ছে...
          </div>
        ) : !meta ? (
          <div className="flex items-center gap-2 text-destructive text-sm">
            <ShieldAlert className="w-4 h-4" /> {error || "লিংকটি বৈধ নয়"}
          </div>
        ) : (
          <>
            <p className="text-sm font-medium text-foreground mb-1">{meta.title}</p>
            <p className="text-xs text-muted-foreground mb-4">{meta.filename}</p>

            <div className="space-y-2 text-xs text-muted-foreground mb-4">
              {meta.expires_at && (
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5" />
                  মেয়াদ: {new Date(meta.expires_at).toLocaleString("bn-BD")}
                </div>
              )}
              {meta.max_views != null && (
                <div className="flex items-center gap-2">
                  <Eye className="w-3.5 h-3.5" />
                  ভিউ: {meta.view_count} / {meta.max_views}
                </div>
              )}
              {meta.password_required && (
                <div className="flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5" /> পাসওয়ার্ড প্রয়োজন
                </div>
              )}
            </div>

            {meta.password_required && (
              <input
                type="password"
                placeholder="পাসওয়ার্ড দিন"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full mb-3 px-3 py-2 text-sm rounded-lg border border-input bg-background"
              />
            )}

            {error && <p className="text-xs text-destructive mb-2">{error}</p>}

            <button
              onClick={download}
              disabled={downloading || (meta.password_required && !password)}
              className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground rounded-lg py-2.5 font-medium disabled:opacity-50"
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              ডাউনলোড
            </button>

            <p className="text-[10px] text-muted-foreground text-center mt-4">
              Mega Multi Shop • Secured Share
            </p>
          </>
        )}
      </div>
    </div>
  );
}
