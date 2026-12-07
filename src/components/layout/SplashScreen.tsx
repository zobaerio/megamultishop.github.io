import { useEffect, useState } from "react";

const SPLASH_KEY = "mms_splash_shown";

export default function SplashScreen() {
  const [show, setShow] = useState(() => {
    if (typeof window === "undefined") return false;
    return !sessionStorage.getItem(SPLASH_KEY);
  });

  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => {
      sessionStorage.setItem(SPLASH_KEY, "1");
      setShow(false);
    }, 1100);
    return () => clearTimeout(t);
  }, [show]);

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-primary text-primary-foreground animate-fade-in">
      <div className="flex flex-col items-center gap-4">
        <div className="text-4xl sm:text-5xl font-display font-extrabold tracking-tight drop-shadow-lg">
          Mega Multi Shop
        </div>
        <div className="text-sm opacity-90">Loading your shop…</div>
        <span className="mt-2 h-7 w-7 rounded-full border-4 border-primary-foreground/30 border-t-primary-foreground animate-spin" />
      </div>
    </div>
  );
}
