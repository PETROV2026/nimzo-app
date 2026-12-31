import type { Tables } from './database.types';

export type Subscription = Tables<'subscriptions'>;
export type SubscriptionPayment = Tables<'subscription_payments'>;
export type BillingSettings = Tables<'billing_settings'>;
export type CompanyPrice = Tables<'company_prices'>;

export const graceDays = 7;

export type SubscriptionStage = 'current' | 'due_30' | 'due_7' | 'expired' | 'deactivated';

export const subscriptionStageLabels: Record<SubscriptionStage, string> = {
  current: 'Vigente',
  due_30: 'Vence pronto',
  due_7: 'Vence pronto',
  expired: 'Vencida, en periodo de gracia',
  deactivated: 'Desactivada por falta de pago',
};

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
    input.currentPaidUntil !== null &&
    daysBetween(input.currentPaidUntil, input.paidOn) <= graceDays;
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

function digitsOnly(text: string) {
  return text.replace(/[\s-]/g, '');
}

const clabeWeights = [3, 7, 1];

export function clabeProblem(clabe: string) {
  const digits = digitsOnly(clabe);
  if (!/^\d{18}$/.test(digits)) return 'La CLABE debe tener 18 dígitos.';
  const sum = [...digits.slice(0, 17)].reduce(
    (total, digit, index) => total + ((Number(digit) * (clabeWeights[index % 3] ?? 0)) % 10),
    0,
  );
  const check = (10 - (sum % 10)) % 10;
  return check === Number(digits[17])
    ? null
    : 'La CLABE no es válida. Revisa que la hayas copiado completa y sin errores.';
}

export const whatsappCountries = [
  { code: '52', label: 'México (+52)' },
  { code: '1', label: 'Estados Unidos (+1)' },
] as const;

export type WhatsappCountryCode = (typeof whatsappCountries)[number]['code'];

export function whatsappProblem(local: string) {
  return /^\d{10}$/.test(digitsOnly(local))
    ? null
    : 'El número de WhatsApp debe tener 10 dígitos, sin la lada del país.';
}

export function whatsappNumber(countryCode: WhatsappCountryCode, local: string) {
  return `${countryCode}${local.replace(/\D/g, '')}`;
}

export function splitWhatsapp(number: string): { countryCode: WhatsappCountryCode; local: string } {
  const country = whatsappCountries.find(
    (option) => number.startsWith(option.code) && number.length === option.code.length + 10,
  );
  return country
    ? { countryCode: country.code, local: number.slice(country.code.length) }
    : { countryCode: '52', local: number };
}

export function whatsappLink(number: string, message: string) {
  return `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}
