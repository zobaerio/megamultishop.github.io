import { getAnalyticsSettings } from "@/lib/siteSettings";

/**
 * Step 14: GA4 + Meta Pixel, loaded ONLY when the owner has configured
 * real IDs in Admin → Marketing (site_settings: ga4_measurement_id /
 * meta_pixel_id). No ID configured → no script is injected, no network
 * call is made, nothing is logged. No placeholder IDs exist anywhere.
 *
 * Pageviews are sent manually on route change (gtag is configured with
 * send_page_view: false and the pixel's automatic PageView is skipped),
 * so SPA navigations are counted exactly once.
 */

declare global {
  interface Window {
    dataLayer?: any[];
    gtag?: (...args: any[]) => void;
    fbq?: (...args: any[]) => void;
    _fbq?: any;
  }
}

const GA4_ID_RE = /^G-[A-Za-z0-9-]{4,}$/;
const PIXEL_ID_RE = /^\d{5,20}$/;

let ga4Id = "";
let pixelId = "";
let initPromise: Promise<void> | null = null;

function loadScript(src: string) {
  const s = document.createElement("script");
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function initGa4(id: string) {
  window.dataLayer = window.dataLayer || [];
  // gtag must push the raw arguments object, per Google's snippet.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", id, { send_page_view: false });
  loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`);
}

function initPixel(id: string) {
  // Standard Meta Pixel bootstrap, minus the automatic PageView —
  // pageviews are fired by trackPageView so SPA routes count once.
  const fbq: any = function (...args: any[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  };
  fbq.queue = [];
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.push = fbq;
  window.fbq = fbq;
  window._fbq = fbq;
  loadScript("https://connect.facebook.net/en_US/fbevents.js");
  window.fbq("init", id);
}

/** Idempotent: fetches settings once and injects whatever is configured. */
export function initAnalytics(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const settings = await getAnalyticsSettings();
        if (GA4_ID_RE.test(settings.ga4MeasurementId)) {
          ga4Id = settings.ga4MeasurementId;
          initGa4(ga4Id);
        }
        if (PIXEL_ID_RE.test(settings.metaPixelId)) {
          pixelId = settings.metaPixelId;
          initPixel(pixelId);
        }
      } catch {
        /* analytics must never break the shop */
      }
    })();
  }
  return initPromise;
}

export async function trackPageView(path: string): Promise<void> {
  await initAnalytics();
  try {
    if (ga4Id && window.gtag) {
      window.gtag("event", "page_view", {
        page_path: path,
        page_location: window.location.href,
        page_title: document.title,
      });
    }
    if (pixelId && window.fbq) {
      window.fbq("track", "PageView");
    }
  } catch {
    /* ignore */
  }
}

export interface PurchaseItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface PurchaseEvent {
  orderId: string;
  total: number;
  items: PurchaseItem[];
}

/** Fires GA4 `purchase` + Meta `Purchase` with the real order total. */
export async function trackPurchase(event: PurchaseEvent): Promise<void> {
  await initAnalytics();
  try {
    if (ga4Id && window.gtag) {
      window.gtag("event", "purchase", {
        transaction_id: event.orderId,
        value: event.total,
        currency: "BDT",
        items: event.items.map((i) => ({
          item_id: i.id,
          item_name: i.name,
          price: i.price,
          quantity: i.quantity,
        })),
      });
    }
    if (pixelId && window.fbq) {
      window.fbq("track", "Purchase", {
        value: event.total,
        currency: "BDT",
        content_ids: event.items.map((i) => i.id),
        content_type: "product",
        num_items: event.items.reduce((s, i) => s + i.quantity, 0),
      });
    }
  } catch {
    /* ignore */
  }
}
