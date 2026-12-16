import TransactionsPage from "@/src/components/dashboard/transactions-page";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; add?: string; import?: string }>;
}) {
  const params = await searchParams;
  const panel = params.add ? "add" : params.import ? "import" : null;
  return <TransactionsPage initialSearch={params.q ?? ""} initialPanel={panel} />;
}
