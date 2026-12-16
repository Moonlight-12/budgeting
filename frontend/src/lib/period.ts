/**
 * Billing-period helpers. All dates are LOCAL calendar dates: never use
 * toISOString() here, it converts to UTC and shifts the day in Australia.
 */

export function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayStr(): string {
  return localDateStr(new Date());
}

export interface Period {
  start: Date; // first day of the period (local midnight)
  end: Date; // last day of the period (local midnight)
  daysLeft: number; // days remaining including today
  label: string; // e.g. "15 Nov – 14 Dec 2026"
}

export function currentPeriod(startDay: number, now = new Date()): Period {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = new Date(today.getFullYear(), today.getMonth(), startDay);
  if (today.getDate() < startDay) start = new Date(today.getFullYear(), today.getMonth() - 1, startDay);
  const nextStart = new Date(start.getFullYear(), start.getMonth() + 1, startDay);
  const end = new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate() - 1);
  const daysLeft = Math.round((nextStart.getTime() - today.getTime()) / 86_400_000);
  const fmt = (d: Date, withYear: boolean) =>
    d.toLocaleDateString("en-AU", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });
  return { start, end, daysLeft, label: `${fmt(start, false)} – ${fmt(end, true)}` };
}

export function billingPeriodStart(startDay: number): string {
  return localDateStr(currentPeriod(startDay).start);
}
