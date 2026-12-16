"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";

type Currency = "AUD" | "IDR";

interface CurrencyContextValue {
  preferredCurrency: Currency;
  setCurrency: (c: Currency) => Promise<void>;
  billingStartDay: number;
  setBillingStartDay: (day: number) => Promise<void>;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  preferredCurrency: "AUD",
  setCurrency: async () => {},
  billingStartDay: 1,
  setBillingStartDay: async () => {},
});

// localStorage-backed values read through useSyncExternalStore: the server
// snapshot (null) is used during hydration, so server and client HTML match,
// then React re-renders with the stored value.
const CHANGE_EVENT = "local-pref-change";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function useStored(key: string) {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(key), () => null);
}

function store(key: string, value: string) {
  localStorage.setItem(key, value);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const storedCurrency = useStored("preferredCurrency");
  const storedDay = useStored("billingStartDay");
  const preferredCurrency: Currency = storedCurrency === "IDR" ? "IDR" : "AUD";
  const billingStartDay = Math.min(28, Math.max(1, parseInt(storedDay ?? "1") || 1));
  const setPreferredCurrency = (c: Currency) => store("preferredCurrency", c);
  const setBillingStartDayState = (d: number) => store("billingStartDay", String(d));

  // Sync from server on mount
  useEffect(() => {
    fetch("/api/users/profile")
      .then((r) => {
        if (!r.ok) return null;
        return r.json();
      })
      .then((data) => {
        if (!data) return;
        const c = data.user?.preferredCurrency as Currency | undefined;
        if (c === "AUD" || c === "IDR") {
          setPreferredCurrency(c);
        }
        const d = data.user?.billingStartDay;
        if (typeof d === "number" && d >= 1 && d <= 28) {
          setBillingStartDayState(d);
        }
      })
      .catch(() => {});
  }, []);

  const setCurrency = async (c: Currency) => {
    setPreferredCurrency(c);
    try {
      await fetch("/api/users/preference", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredCurrency: c }),
      });
    } catch {}
  };

  const setBillingStartDay = async (day: number) => {
    setBillingStartDayState(day);
    try {
      await fetch("/api/users/preference", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingStartDay: day }),
      });
    } catch {}
  };

  return (
    <CurrencyContext.Provider value={{ preferredCurrency, setCurrency, billingStartDay, setBillingStartDay }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
