"use client";

import { useSync } from "@/src/components/shell/sync-context";
import { useCurrency } from "@/src/contexts/currency-context";
import { useHydrated } from "@/src/lib/use-hydrated";
import TransactionsTable from "./transactions-table";

export default function TransactionsPage({
  initialSearch,
  initialPanel,
}: {
  initialSearch: string;
  initialPanel: "add" | "import" | null;
}) {
  const { version } = useSync();
  const { billingStartDay } = useCurrency();
  // Default dates depend on today and the saved billing day, which only the
  // browser knows; render after hydration so server and client agree.
  const hydrated = useHydrated();
  if (!hydrated) {
    return (
      <main className="mx-auto flex max-w-[1400px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10">
        <div className="h-16 animate-pulse rounded-2xl bg-surface" />
        <div className="h-96 animate-pulse rounded-3xl bg-surface" />
      </main>
    );
  }
  return (
    <main className="mx-auto flex max-w-[1400px] flex-col px-4 py-6 sm:px-6 lg:px-10">
      <TransactionsTable
        // Remount when the link or billing day changes so defaults recompute.
        key={`${initialSearch}|${initialPanel}|${billingStartDay}`}
        initialSearch={initialSearch}
        initialPanel={initialPanel}
        version={version}
      />
    </main>
  );
}
