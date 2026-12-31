import { useCustomMutation, useInvalidate } from '@refinedev/core';
import { useQueryClient } from '@tanstack/react-query';

export type EmailOutcome = 'sent' | 'failed' | 'not_sent';

export type RegisterPaymentValues = {
  email: string;
  full_name: string;
  phone: string;
  amount: number;
  paid_on: string;
  tracking_key: string;
};

export type RegisterPaymentResult = {
  technician_id: string;
  created: boolean;
  duplicate: boolean;
  covers_from: string;
  covers_until: string;
  email: EmailOutcome;
};

export function subscriptionQueryKey(technicianId: string) {
  return ['subscription', technicianId];
}

export function useSubscriptionActions() {
  const { mutateAsync, mutation } = useCustomMutation<RegisterPaymentResult>();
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

  async function registerPayment(values: RegisterPaymentValues) {
    const result = await call<RegisterPaymentResult>({ action: 'register_payment', ...values });
    await Promise.all([
      invalidate({ resource: 'profiles', invalidates: ['list', 'many', 'detail'] }),
      queryClient.invalidateQueries({ queryKey: subscriptionQueryKey(result.technician_id) }),
    ]);
    return result;
  }

  async function resendEmail(technicianId: string) {
    return call<{ email: EmailOutcome }>({ action: 'resend_email', technician_id: technicianId });
  }

  return { registerPayment, resendEmail, pending: mutation.isPending };
}
