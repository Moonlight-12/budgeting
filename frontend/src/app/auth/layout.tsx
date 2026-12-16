import { Logo } from "@/src/components/shell/app-shell";

const POINTS = [
  ["Syncs with Up Bank", "Transactions arrive on their own — no typing them in."],
  ["Knows what's left", "One number for how much you can still spend this period."],
  ["Grows your goals", "See every savings goal fill up as you add to it."],
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="relative hidden flex-1 flex-col justify-between overflow-hidden border-r border-line bg-[radial-gradient(120%_90%_at_0%_0%,#12201f_0%,#0d1016_55%)] p-12 lg:flex">
        <Logo />
        <div className="flex max-w-md flex-col gap-8">
          <h1 className="font-display text-4xl leading-tight font-semibold">
            Know what&apos;s left to spend, <span className="text-mint">every day.</span>
          </h1>
          <ul className="flex flex-col gap-5">
            {POINTS.map(([title, body]) => (
              <li key={title} className="flex gap-3.5">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-mint" aria-hidden="true" />
                <span className="flex flex-col gap-0.5">
                  <span className="font-semibold">{title}</span>
                  <span className="text-ink-2">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[13px] text-ink-3">Your data stays in your account. Up Bank access is read-only.</p>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -bottom-32 opacity-40"
          width="420"
          height="420"
          viewBox="0 0 420 420"
        >
          <circle cx="210" cy="210" r="180" fill="none" stroke="#1f5a50" strokeWidth="2" />
          <circle cx="210" cy="210" r="130" fill="none" stroke="#1f5a50" strokeWidth="2" strokeDasharray="6 10" />
          <circle cx="210" cy="210" r="80" fill="none" stroke="#5eead4" strokeWidth="2" opacity="0.5" />
        </svg>
      </aside>
      <main className="flex flex-1 flex-col items-center justify-center gap-8 px-5 py-10">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
