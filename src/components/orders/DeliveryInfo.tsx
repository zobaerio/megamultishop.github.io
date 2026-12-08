import { useState } from "react";
import { Check, Copy, ExternalLink, Truck } from "lucide-react";
import { courierTrackingUrl, formatEtaBn } from "@/lib/delivery";

/**
 * Step 12: courier + ETA block for order displays (TrackOrder,
 * My Account, Dashboard orders). Renders nothing when the order has
 * neither a courier assignment nor a meaningful ETA — so legacy
 * orders and the pre-migration storefront look exactly as before.
 *
 * The courier tracking number is shown as copyable text: no
 * deep-link is rendered unless courierTrackingUrl() returns a
 * verified URL pattern (currently none — see lib/delivery).
 */
export default function DeliveryInfo({
  order,
  className = "",
}: {
  order: any;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!order) return null;

  const courier: string | null = order.courier_name || null;
  const number: string | null = order.courier_tracking_number || null;
  const eta = formatEtaBn(order);
  if (!courier && !number && !eta) return null;

  const trackUrl = courierTrackingUrl(courier, number);

  const copy = async () => {
    if (!number) return;
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — the number stays visible to copy by hand */
    }
  };

  return (
    <div className={`rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm ${className}`}>
      {(courier || number) && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <Truck className="h-4 w-4 text-primary" />
            কুরিয়ার: {courier || "—"}
          </span>
          {number && (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-muted-foreground">ট্র্যাকিং নম্বর:</span>
              <span className="font-mono font-semibold text-foreground break-all">{number}</span>
              <button
                type="button"
                onClick={copy}
                title="কপি করুন"
                className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3" />}
                {copied ? "কপি হয়েছে" : "কপি"}
              </button>
              {trackUrl && (
                <a
                  href={trackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  কুরিয়ারে ট্র্যাক করুন <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </span>
          )}
        </div>
      )}
      {eta && (
        <p className={`text-muted-foreground ${courier || number ? "mt-1" : ""}`}>
          🚚 {eta} <span className="text-xs">(সময় আনুমানিক — কুরিয়ার পরিস্থিতি অনুযায়ী বদলাতে পারে)</span>
        </p>
      )}
    </div>
  );
}
