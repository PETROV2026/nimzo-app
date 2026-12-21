import { createClient } from 'jsr:@supabase/supabase-js@2';

import { createHandler, type JobsBackend } from './handler.ts';
import { sendWithResend } from '../_shared/resend.ts';
import { mexicoToday } from '../_shared/subscription-dates.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BANNED_FOR = '876000h';

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

type Row = {
  technician_id: string;
  paid_until: string;
  notice: 'due_30' | 'due_7' | 'expired' | 'deactivated' | null;
  deactivated_at: string | null;
  profile: { email: string | null; full_name: string; is_active: boolean } | null;
};

const backend: JobsBackend = {
  async listSubscriptions() {
    const { data, error } = await admin
      .from('subscriptions')
      .select(
        'technician_id, paid_until, notice, deactivated_at, profile:profiles!subscriptions_technician_id_fkey(email, full_name, is_active)',
      );
    fail(error);
    return ((data ?? []) as unknown as Row[])
      .filter((row) => row.profile?.email)
      .map((row) => ({
        technician_id: row.technician_id,
        paid_until: row.paid_until,
        notice: row.notice,
        deactivated_at: row.deactivated_at,
        email: row.profile!.email!,
        full_name: row.profile!.full_name,
        is_active: row.profile!.is_active,
      }));
  },

  async getBilling() {
    const { data, error } = await admin
      .from('billing_settings')
      .select('price, bank, beneficiary, clabe, whatsapp')
      .maybeSingle();
    fail(error);
    return data ? { ...data, price: Number(data.price) } : null;
  },

  async saveNotice(technicianId, notice) {
    const { error } = await admin.from('subscriptions').update({ notice }).eq('technician_id', technicianId);
    fail(error);
  },

  async markDeactivated(technicianId) {
    const { error: authError } = await admin.auth.admin.updateUserById(technicianId, { ban_duration: BANNED_FOR });
    fail(authError);
    const { error: profileError } = await admin.from('profiles').update({ is_active: false }).eq('id', technicianId);
    fail(profileError);
    const { error } = await admin
      .from('subscriptions')
      .update({ deactivated_at: new Date().toISOString() })
      .eq('technician_id', technicianId);
    fail(error);
  },

  sendEmail: sendWithResend,

  today() {
    return mexicoToday();
  },
};

Deno.serve(
  createHandler(backend, {
    jobSecret: Deno.env.get('SUBSCRIPTION_JOBS_SECRET') ?? '',
    panelUrl: Deno.env.get('PANEL_URL') ?? '',
    fromAddress: Deno.env.get('ACCOUNT_EMAIL_FROM') ?? '',
  }),
);
