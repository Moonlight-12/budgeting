"use client";

import { useSync } from "@/src/components/shell/sync-context";
import TransactionsTable from "./transactions-table";

export default function TransactionsPage({
  initialSearch,
  initialPanel,
}: {
  initialSearch: string;
  initialPanel: "add" | "import" | null;
}) {
  const { version } = useSync();
  return (
    <main className="mx-auto flex max-w-[1400px] flex-col px-4 py-6 sm:px-6 lg:px-10">
      <TransactionsTable
        // Remount when opened from a different link so the panel/search apply.
        key={`${initialSearch}|${initialPanel}`}
        initialSearch={initialSearch}
        initialPanel={initialPanel}
        version={version}
      />
    </main>
  );
}
