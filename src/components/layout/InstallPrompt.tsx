import { useEffect, useState } from "react";
import { Download, X, Share } from "lucide-react";

const DISMISS_KEY = "mms_install_dismissed_at";
const DISMISS_DAYS = 3;

type BIPEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // @ts-ignore iOS
    window.navigator.standalone === true
  );
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
}

function recentlyDismissed() {
  const ts = localStorage.getItem(DISMISS_KEY);
  if (!ts) return false;
  return Date.now() - Number(ts) < DISMISS_DAYS * 86400 * 1000;
}

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [show, setShow] = useState(false);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    if (isStandalone() || recentlyDismissed()) return;

    const onBIP = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
      setShow(true);
    };
    window.addEventListener("beforeinstallprompt", onBIP);

    const onInstalled = () => {
      setShow(false);
      setDeferred(null);
    };
    window.addEventListener("appinstalled", onInstalled);

    // iOS Safari has no beforeinstallprompt — show manual hint after delay
    if (isIOS()) {
      const t = setTimeout(() => {
        setIosHint(true);
        setShow(true);
      }, 2500);
      return () => {
        clearTimeout(t);
        window.removeEventListener("beforeinstallprompt", onBIP);
        window.removeEventListener("appinstalled", onInstalled);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBIP);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShow(false);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") {
      setShow(false);
    } else {
      dismiss();
    }
    setDeferred(null);
  };

  if (!show) return null;

  return (
    <div
      className="lg:hidden fixed left-3 right-3 z-[60] bg-card border-2 border-primary/40 rounded-2xl shadow-elevated p-4 animate-slide-in-right"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 72px)" }}
    >
      <button onClick={dismiss} className="absolute top-2 right-2 p-1 text-muted-foreground hover:text-foreground" aria-label="বন্ধ করুন">
        <X className="w-4 h-4" />
      </button>
      <div className="flex items-center gap-3">
        <img src="/app-icon-192.png" alt="Mega Multi Shop" width={48} height={48} className="w-12 h-12 rounded-xl" />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold text-foreground">Mega Multi Shop ইনস্টল করুন</div>
          <div className="text-xs text-muted-foreground truncate">
            {iosHint ? "Share বাটনে Add to Home Screen চাপুন" : "ফোনে অ্যাপের মতো ব্যবহার করুন"}
          </div>
        </div>
        {iosHint ? (
          <div className="flex items-center gap-1 text-xs font-semibold text-primary">
            <Share className="w-4 h-4" />
          </div>
        ) : (
          <button
            onClick={install}
            className="flex items-center gap-1.5 px-4 py-2 bg-gradient-primary text-primary-foreground text-sm font-bold rounded-lg hover:opacity-90"
          >
            <Download className="w-4 h-4" />
            Install
          </button>
        )}
      </div>
    </div>
  );
}
