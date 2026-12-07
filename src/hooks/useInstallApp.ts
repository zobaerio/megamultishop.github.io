import { useCallback, useEffect, useState } from "react";

type BIPEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Capture the install event globally so buttons mounted later (e.g. mobile menu) can still use it.
let globalDeferred: BIPEvent | null = null;
const listeners = new Set<(e: BIPEvent | null) => void>();
const emit = () => listeners.forEach((l) => l(globalDeferred));

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    globalDeferred = e as BIPEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    globalDeferred = null;
    emit();
  });
}

export function useInstallApp() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(globalDeferred);

  useEffect(() => {
    listeners.add(setDeferred);
    setDeferred(globalDeferred);
    return () => {
      listeners.delete(setDeferred);
    };
  }, []);

  const isStandalone =
    typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      // @ts-ignore iOS
      window.navigator.standalone === true);

  const isIOS =
    /iphone|ipad|ipod/i.test(navigator.userAgent) &&
    !/crios|fxios/i.test(navigator.userAgent);

  const promptInstall = useCallback(async () => {
    const ev = globalDeferred || deferred;
    if (!ev) return false;
    await ev.prompt();
    const choice = await ev.userChoice;
    globalDeferred = null;
    emit();
    return choice.outcome === "accepted";
  }, [deferred]);

  return { canInstall: !!deferred, promptInstall, isStandalone, isIOS };
}
