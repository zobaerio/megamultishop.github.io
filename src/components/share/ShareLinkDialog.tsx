import { useState } from "react";
import { Loader2, Link2, Copy, X, Share2, RefreshCw, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  open: boolean;
  onClose: () => void;
  filename: string;
  mimeType: string;
  blob: Blob;
  title?: string;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)) as any);
  }
  return btoa(binary);
}

export default function ShareLinkDialog({ open, onClose, filename, mimeType, blob, title }: Props) {
  const [password, setPassword] = useState("");
  const [expiresInHours, setExpiresInHours] = useState<number>(24);
  const [maxViews, setMaxViews] = useState<number | "">("");
  const [loading, setLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [shareUrl, setShareUrl] = useState<string>("");
  const [currentToken, setCurrentToken] = useState<string>("");

  if (!open) return null;

  const doCreate = async () => {
    const fileBase64 = await blobToBase64(blob);
    const { data, error } = await supabase.functions.invoke("create-report-share", {
      body: {
        filename,
        mimeType,
        fileBase64,
        title: title || filename,
        password: password || undefined,
        expiresInHours: expiresInHours || undefined,
        maxViews: maxViews || undefined,
      },
    });
    if (error) throw error;
    if ((data as any)?.error) throw new Error((data as any).error);
    const token = (data as any).token;
    setCurrentToken(token);
    setShareUrl(`${window.location.origin}/share/${token}`);
  };

  const create = async () => {
    setLoading(true);
    try {
      await doCreate();
      toast.success("শেয়ার লিংক তৈরি হয়েছে");
    } catch (e: any) {
      toast.error(e.message || "লিংক তৈরি ব্যর্থ");
    } finally {
      setLoading(false);
    }
  };

  const regenerate = async () => {
    if (!currentToken) return;
    setRegenerating(true);
    try {
      // Invalidate old token
      const { error: revErr } = await supabase
        .from("report_shares")
        .update({ revoked: true })
        .eq("token", currentToken);
      if (revErr) throw revErr;
      await doCreate();
      toast.success("নতুন লিংক তৈরি — পুরানো লিংক বাতিল");
    } catch (e: any) {
      toast.error(e.message || "রিজেনারেট ব্যর্থ");
    } finally {
      setRegenerating(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl);
    toast.success("লিংক কপি হয়েছে");
  };

  const buildWhatsAppMessage = () => {
    const lines: string[] = [];
    lines.push(`📄 *${title || filename}*`);
    lines.push("");
    lines.push(`🔗 সুরক্ষিত শেয়ার লিংক:`);
    lines.push(shareUrl);
    lines.push("");
    if (password) lines.push(`🔒 পাসওয়ার্ড: ${password}`);
    if (expiresInHours && expiresInHours > 0) {
      const exp = new Date(Date.now() + expiresInHours * 3600 * 1000);
      lines.push(`⏳ মেয়াদ শেষ: ${exp.toLocaleString("bn-BD")}`);
    }
    if (maxViews) lines.push(`👁 সর্বোচ্চ ডাউনলোড: ${maxViews}`);
    lines.push("");
    lines.push(`— Mega Multi Shop`);
    return lines.join("\n");
  };

  const shareWhatsApp = async () => {
    const msg = buildWhatsAppMessage();
    try {
      await navigator.clipboard.writeText(msg);
      toast.success("মেসেজ কপি হয়েছে — WhatsApp খুলছে");
    } catch {}
    const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const copyMessage = async () => {
    await navigator.clipboard.writeText(buildWhatsAppMessage());
    toast.success("প্রিভিউ মেসেজ কপি হয়েছে");
  };


  const nativeShare = async () => {
    if ((navigator as any).share) {
      try {
        await (navigator as any).share({ title: title || "Report", url: shareUrl });
      } catch {}
    } else copy();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display font-bold text-foreground flex items-center gap-2">
            <Link2 className="w-4 h-4 text-primary" /> শেয়ার লিংক তৈরি
          </h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-muted">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!shareUrl ? (
          <>
            <p className="text-xs text-muted-foreground mb-3">{filename}</p>

            <label className="text-xs font-medium">মেয়াদ (ঘণ্টা)</label>
            <select
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(Number(e.target.value))}
              className="w-full mb-3 px-3 py-2 text-sm rounded-lg border border-input bg-background"
            >
              <option value={1}>১ ঘণ্টা</option>
              <option value={24}>২৪ ঘণ্টা</option>
              <option value={72}>৩ দিন</option>
              <option value={168}>৭ দিন</option>
              <option value={720}>৩০ দিন</option>
              <option value={0}>কোনো মেয়াদ নেই</option>
            </select>

            <label className="text-xs font-medium">সর্বোচ্চ ডাউনলোড (ঐচ্ছিক)</label>
            <input
              type="number"
              min={1}
              placeholder="যেমন: 5"
              value={maxViews}
              onChange={(e) => setMaxViews(e.target.value ? Number(e.target.value) : "")}
              className="w-full mb-3 px-3 py-2 text-sm rounded-lg border border-input bg-background"
            />

            <label className="text-xs font-medium">পাসওয়ার্ড (ঐচ্ছিক)</label>
            <input
              type="text"
              placeholder="খালি রাখলে পাসওয়ার্ড থাকবে না"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full mb-4 px-3 py-2 text-sm rounded-lg border border-input bg-background"
            />

            <button
              onClick={create}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground rounded-lg py-2.5 font-medium disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              লিংক তৈরি করুন
            </button>
          </>
        ) : (
          <>
            <p className="text-xs text-muted-foreground mb-2">আপনার শেয়ারযোগ্য লিংক:</p>
            <div className="flex gap-2 mb-3">
              <input
                readOnly
                value={shareUrl}
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-input bg-muted"
                onFocus={(e) => e.currentTarget.select()}
              />
              <button onClick={copy} className="px-3 rounded-lg bg-primary text-primary-foreground" title="Copy">
                <Copy className="w-4 h-4" />
              </button>
            </div>

            <div className="mb-3 rounded-lg border border-border bg-muted/50 overflow-hidden">
              <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground bg-muted/70 border-b border-border flex items-center justify-between gap-2">
                <span>WhatsApp প্রিভিউ</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={copyMessage}
                    className="text-[10px] normal-case font-medium text-primary hover:underline flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> কপি
                  </button>
                  <button
                    onClick={shareWhatsApp}
                    className="text-[10px] normal-case font-semibold text-white bg-[#25D366] hover:opacity-90 rounded px-2 py-0.5 flex items-center gap-1"
                  >
                    <MessageCircle className="w-3 h-3" /> Open WhatsApp
                  </button>
                </div>
              </div>
              <pre className="px-3 py-2 text-[11px] leading-relaxed text-foreground whitespace-pre-wrap break-words font-sans max-h-40 overflow-auto">
{buildWhatsAppMessage()}
              </pre>
            </div>


            <button
              onClick={shareWhatsApp}
              className="w-full flex items-center justify-center gap-2 bg-[#25D366] text-white rounded-lg py-2.5 text-sm font-medium mb-2 hover:opacity-90"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp-এ শেয়ার (পাসওয়ার্ডসহ)
            </button>


            <div className="flex gap-2 mb-2">
              <button
                onClick={nativeShare}
                className="flex-1 flex items-center justify-center gap-2 bg-accent text-accent-foreground rounded-lg py-2 text-sm"
              >
                <Share2 className="w-4 h-4" /> শেয়ার
              </button>
              <button
                onClick={regenerate}
                disabled={regenerating}
                className="flex-1 flex items-center justify-center gap-2 bg-secondary text-secondary-foreground rounded-lg py-2 text-sm disabled:opacity-50"
                title="নতুন টোকেন তৈরি ও পুরানোটি বাতিল"
              >
                {regenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                রিজেনারেট
              </button>
            </div>

            <button
              onClick={() => {
                setShareUrl("");
                setCurrentToken("");
                setPassword("");
              }}
              className="w-full border border-border rounded-lg py-2 text-sm"
            >
              নতুন সেটিংসে লিংক
            </button>

            <p className="text-[10px] text-muted-foreground mt-3 text-center">
              রিজেনারেট করলে পুরানো লিংক তাৎক্ষণিকভাবে বাতিল হয়ে যাবে।
            </p>
          </>
        )}
      </div>
    </div>
  );
}
