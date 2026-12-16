"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useCurrency } from "@/src/contexts/currency-context";
import { currentPeriod } from "@/src/lib/period";
import { useHydrated } from "@/src/lib/use-hydrated";
import { MobileSyncButton, PageHeader } from "@/src/components/shell/app-shell";
import { useSync } from "@/src/components/shell/sync-context";
import LeftToSpend from "./left-to-spend";
import SummaryCards from "./summary-cards";
import CategoriesTable from "./categories-table";
import RecentTransactions from "./recent-transactions";
import GoalsPreview from "./goals-preview";

const SpendingTrends = dynamic(() => import("./spending-trends"), { ssr: false });

export default function Dashboard() {
  const router = useRouter();
  const { billingStartDay } = useCurrency();
  const { version } = useSync();
  const [query, setQuery] = useState("");
  const period = currentPeriod(billingStartDay);
  const hydrated = useHydrated();

  return (
    <main className="mx-auto flex max-w-[1400px] flex-col gap-5 px-4 py-6 sm:gap-6 sm:px-6 lg:px-10">
      <PageHeader title="Overview" subtitle={<span className="num text-[13px]">{hydrated ? period.label : "\u00a0"}</span>}>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/dashboard/transactions${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
          }}
          className="order-last flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 text-ink-3 focus-within:border-line-strong sm:order-none sm:w-80"
        >
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transactions…"
            aria-label="Search transactions"
            className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-3"
          />
        </form>
        <Link
          href="/dashboard/transactions?import=1"
          className="hidden min-h-11 items-center rounded-xl border border-line-strong px-4 hover:bg-hover sm:flex"
        >
          Import CSV
        </Link>
        <Link
          href="/dashboard/transactions?add=1"
          className="hidden min-h-11 items-center gap-2 rounded-xl bg-mint px-4 font-semibold text-mint-ink hover:bg-mint-strong sm:flex"
        >
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
          Add transaction
        </Link>
        <MobileSyncButton />
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <LeftToSpend version={version} />
        <SummaryCards version={version} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <CategoriesTable key={`cat-${version}`} />
        <SpendingTrends version={version} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <RecentTransactions version={version} />
        <GoalsPreview key={`goals-${version}`} />
      </div>
    </main>
  );
}
