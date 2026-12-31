import type { CompanyPrice, Subscription, SubscriptionPayment } from '@nimzo/shared';
import { useCustomMutation, useInvalidate } from '@refinedev/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type EmailOutcome = 'sent' | 'failed' | 'not_sent';

export type NewTechnician = { email: string; full_name: string; phone: string };

export type NewCompany = { name: string; contact_email: string; contact_phone: string };

export type RegisterPaymentValues = {
  company_id?: string;
  company?: NewCompany;
  technicians: { email: string; full_name?: string; phone?: string }[];
  amount: number;
  paid_on: string;
  tracking_key: string;
};

export type RegisterPaymentResult = {
  company_id: string;
  company_created: boolean;
  duplicate: boolean;
  covers_from: string;
  covers_until: string;
  created: number;
  reactivated: number;
  email: EmailOutcome;
};

export type AddTechnicianResult = {
  technician_id: string;
  covers_until: string;
  email: EmailOutcome;
};

export type CompanySubscriptionData = {
  subscription: Subscription | null;
  payments: SubscriptionPayment[];
  price: CompanyPrice | null;
};

export function subscriptionQueryKey(companyId: string) {
  return ['subscription', companyId];
}

async function loadCompanySubscription(companyId: string): Promise<CompanySubscriptionData> {
  const [subscription, payments, price] = await Promise.all([
    supabase.from('subscriptions').select('*').eq('company_id', companyId).maybeSingle(),
    supabase
      .from('subscription_payments')
      .select('*')
      .eq('company_id', companyId)
      .order('covers_from', { ascending: false }),
    supabase.from('company_prices').select('*').eq('company_id', companyId).maybeSingle(),
  ]);
  if (subscription.error) throw subscription.error;
  if (payments.error) throw payments.error;
  if (price.error) throw price.error;
  return { subscription: subscription.data, payments: payments.data, price: price.data };
}

export function useCompanySubscription(companyId: string | undefined) {
  return useQuery({
    queryKey: subscriptionQueryKey(companyId ?? ''),
    queryFn: () => loadCompanySubscription(companyId ?? ''),
    enabled: Boolean(companyId),
  });
}

export function useSubscriptionActions() {
  const { mutateAsync, mutation } = useCustomMutation();
  const invalidate = useInvalidate();
  const queryClient = useQueryClient();

  async function call<T>(values: Record<string, unknown>) {
    const response = await mutateAsync({
      url: 'functions/subscriptions',
      method: 'post',
      values,
      successNotification: false,
      errorNotification: (error) => ({
        type: 'error',
        message: 'No se pudo completar la acción',
        description: error?.message,
      }),
    });
    return response.data as T;
  }

  async function refresh(companyId: string) {
    await Promise.all([
      invalidate({ resource: 'profiles', invalidates: ['list', 'many', 'detail'] }),
      invalidate({ resource: 'companies', invalidates: ['list', 'many', 'detail'] }),
      queryClient.invalidateQueries({ queryKey: subscriptionQueryKey(companyId) }),
    ]);
  }

  async function registerPayment(values: RegisterPaymentValues) {
    const result = await call<RegisterPaymentResult>({ action: 'register_payment', ...values });
    await refresh(result.company_id);
    return result;
  }

  async function addTechnician(companyId: string, technician: NewTechnician) {
    const result = await call<AddTechnicianResult>({
      action: 'add_technician',
      company_id: companyId,
      ...technician,
    });
    await refresh(companyId);
    return result;
  }

  async function resendEmail(technicianId: string) {
    return call<{ email: EmailOutcome }>({ action: 'resend_email', technician_id: technicianId });
  }

  return { registerPayment, addTechnician, resendEmail, pending: mutation.isPending };
}

export async function saveCompanyPrice(companyId: string, price: number | null) {
  const { error } = price
    ? await supabase
        .from('company_prices')
        .upsert({ company_id: companyId, price }, { onConflict: 'company_id' })
    : await supabase.from('company_prices').delete().eq('company_id', companyId);
  if (error) throw error;
}
