export const graceDays = 7;

export type SubscriptionStage = 'current' | 'due_30' | 'due_7' | 'expired' | 'deactivated';

const dayMs = 24 * 60 * 60 * 1000;

function toTime(date: string) {
  return Date.parse(`${date}T00:00:00Z`);
}

function toDate(time: number) {
  return new Date(time).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number) {
  return toDate(toTime(date) + days * dayMs);
}

function addOneYear(date: string) {
  const next = new Date(toTime(date));
  next.setUTCFullYear(next.getUTCFullYear() + 1);
  return toDate(next.getTime());
}

export function daysBetween(from: string, to: string) {
  return Math.round((toTime(to) - toTime(from)) / dayMs);
}

export function coveredYear(input: { paidOn: string; currentPaidUntil: string | null }) {
  const keepsAnniversary =
    input.currentPaidUntil !== null && daysBetween(input.currentPaidUntil, input.paidOn) <= graceDays;
  const from = keepsAnniversary ? addDays(input.currentPaidUntil as string, 1) : input.paidOn;
  return { from, until: addDays(addOneYear(from), -1) };
}

export function subscriptionStage(paidUntil: string, today: string): SubscriptionStage {
  const left = daysBetween(today, paidUntil);
  if (left > 30) return 'current';
  if (left > 7) return 'due_30';
  if (left >= 0) return 'due_7';
  if (left >= -graceDays) return 'expired';
  return 'deactivated';
}

const mexicoDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Mexico_City',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function mexicoToday(now: Date = new Date()) {
  return mexicoDate.format(now);
}
