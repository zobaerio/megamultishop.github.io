import React, { createContext, useContext, useEffect, useState, ReactNode } from "react";
import {
  fetchFxRates,
  CURRENCY_SYMBOLS,
  type DisplayCurrency,
  type FxRates,
} from "@/lib/enterprise";

/**
 * Step 16 multi-currency — DISPLAY ONLY.
 *
 * BDT is the shop's only transaction currency: checkout, orders and
 * payments are always in ৳. This context merely re-labels prices on
 * browsing surfaces with an approximate conversion, using rates the
 * ADMIN entered in site_settings (fx_*_bdt). A currency is offered
 * only when a positive rate exists — nothing is fetched or invented,
 * and every converted price is marked approximate.
 */

interface CurrencyContextType {
  currency: DisplayCurrency;
  setCurrency: (c: DisplayCurrency) => void;
  /** Currencies the customer may pick: BDT + every admin-rated currency. */
  available: DisplayCurrency[];
  rates: FxRates;
  /** "৳1,200" in BDT mode; "~$14.29" (approximate) otherwise. */
  display: (bdt: number) => string;
  isConverted: boolean;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);
const STORAGE_KEY = "mms_currency";

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<DisplayCurrency>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === "USD" || saved === "EUR" || saved === "INR" ? saved : "BDT";
    } catch {
      return "BDT";
    }
  });
  const [rates, setRates] = useState<FxRates>({});

  useEffect(() => {
    fetchFxRates().then(setRates);
  }, []);

  const available: DisplayCurrency[] = [
    "BDT",
    ...(Object.keys(rates) as DisplayCurrency[]).filter((c) => c !== "BDT"),
  ];

  // If the admin removes the rate for the saved currency, fall back.
  const effective: DisplayCurrency =
    currency === "BDT" || rates[currency as keyof FxRates] ? currency : "BDT";

  const setCurrency = (c: DisplayCurrency) => {
    setCurrencyState(c);
    try {
      localStorage.setItem(STORAGE_KEY, c);
    } catch { /* ignore */ }
  };

  const display = (bdt: number): string => {
    if (effective === "BDT") return `৳${bdt.toLocaleString("en-IN")}`;
    const rate = rates[effective as keyof FxRates];
    if (!rate) return `৳${bdt.toLocaleString("en-IN")}`;
    const converted = bdt / rate;
    return `~${CURRENCY_SYMBOLS[effective]}${converted.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <CurrencyContext.Provider
      value={{
        currency: effective,
        setCurrency,
        available,
        rates,
        display,
        isConverted: effective !== "BDT",
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be used within CurrencyProvider");
  return ctx;
}
