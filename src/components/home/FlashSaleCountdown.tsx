import { useEffect, useState } from "react";

// Counts down to the next midnight in Bangladesh time (UTC+6).
const msToMidnightDhaka = () => {
  const now = Date.now();
  const offset = 6 * 3600_000;
  const dhaka = now + offset;
  const nextMidnight = Math.ceil(dhaka / 86400_000) * 86400_000;
  return nextMidnight - dhaka;
};

const pad = (n: number) => String(n).padStart(2, "0");

const FlashSaleCountdown = () => {
  const [ms, setMs] = useState(msToMidnightDhaka());
  useEffect(() => {
    const t = setInterval(() => setMs(msToMidnightDhaka()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.floor(ms / 1000);
  const parts = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
  const labels = ["ঘণ্টা", "মিনিট", "সেকেন্ড"];
  return (
    <div className="flex justify-center gap-2 mb-4">
      {parts.map((v, i) => (
        <div key={i} className="bg-background/20 rounded-lg px-3 py-2 min-w-[60px]">
          <div className="text-2xl sm:text-3xl font-extrabold tabular-nums">{pad(v)}</div>
          <div className="text-[10px] opacity-90">{labels[i]}</div>
        </div>
      ))}
    </div>
  );
};

export default FlashSaleCountdown;
