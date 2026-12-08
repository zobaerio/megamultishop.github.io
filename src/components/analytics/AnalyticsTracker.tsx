import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { trackPageView } from "@/lib/analytics";

/**
 * Step 14: sends one pageview per SPA route change to GA4 / Meta Pixel
 * when the owner has configured IDs (see lib/analytics — with no IDs
 * configured this is a complete no-op). Internal dashboards are not
 * tracked: /admin and /reseller are staff tools, not shop traffic.
 */
export default function AnalyticsTracker() {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname + location.search;
    if (location.pathname.startsWith("/admin") || location.pathname.startsWith("/reseller")) {
      return;
    }
    void trackPageView(path);
  }, [location.pathname, location.search]);

  return null;
}
