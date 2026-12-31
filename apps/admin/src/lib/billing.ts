import type { BillingSettings } from '@nimzo/shared';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export const billingQueryKey = ['billing-settings'];

export async function loadBillingSettings(): Promise<BillingSettings | null> {
  const { data, error } = await supabase.from('billing_settings').select('*').maybeSingle();
  if (error) throw error;
  return data;
}

export function useBillingSettings() {
  return useQuery({ queryKey: billingQueryKey, queryFn: loadBillingSettings });
}

export function billingConfigured(settings: BillingSettings | null | undefined) {
  return Boolean(
    settings && settings.bank && settings.beneficiary && settings.clabe && settings.whatsapp,
  );
}

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

export function formatMoney(amount: number) {
  return money.format(amount);
}

const longDate = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeZone: 'UTC' });

export function formatDay(date: string) {
  return longDate.format(new Date(`${date}T00:00:00Z`));
}

const shortDate = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' });

export function formatShortDay(date: string) {
  return shortDate.format(new Date(`${date}T00:00:00Z`));
}
