import SavingsGoals from "@/src/components/dashboard/savings-goals";

export default async function Page({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { new: isNew } = await searchParams;
  return <SavingsGoals initialNew={!!isNew} />;
}
