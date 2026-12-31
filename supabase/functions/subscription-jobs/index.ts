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

type PriceRow = { price: number | string };

type Row = {
  company_id: string;
  paid_until: string;
  notice: 'due_30' | 'due_7' | 'expired' | 'deactivated' | null;
  deactivated_at: string | null;
  deactivated_technicians: string[] | null;
  company: {
    name: string;
    contact_email: string | null;
    price: PriceRow | PriceRow[] | null;
    technicians: { id: string; email: string | null; full_name: string; is_active: boolean; role: string }[];
  } | null;
};

function priceOf(price: PriceRow | PriceRow[] | null) {
  const row = Array.isArray(price) ? price[0] : price;
  return row ? Number(row.price) : null;
}

const backend: JobsBackend = {
  async listSubscriptions() {
    const { data, error } = await admin
      .from('subscriptions')
      .select(
        'company_id, paid_until, notice, deactivated_at, deactivated_technicians, company:companies(name, contact_email, price:company_prices(price), technicians:profiles(id, email, full_name, is_active, role))',
      );
    fail(error);
    return ((data ?? []) as unknown as Row[])
      .filter((row) => row.company)
      .map((row) => ({
        company_id: row.company_id,
        company_name: row.company!.name,
        contact_email: row.company!.contact_email,
        price: priceOf(row.company!.price),
        paid_until: row.paid_until,
        notice: row.notice,
        deactivated_at: row.deactivated_at,
        deactivated_technicians: row.deactivated_technicians ?? [],
        technicians: row.company!.technicians
          .filter((technician) => technician.role === 'technician' && technician.email)
          .map((technician) => ({
            id: technician.id,
            email: technician.email!,
            full_name: technician.full_name,
            is_active: technician.is_active,
          })),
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

  async saveNotice(companyId, notice) {
    const { error } = await admin.from('subscriptions').update({ notice }).eq('company_id', companyId);
    fail(error);
  },

  async markDeactivated(companyId, technicianIds) {
    const { data, error: readError } = await admin
      .from('subscriptions')
      .select('deactivated_technicians')
      .eq('company_id', companyId)
      .single();
    fail(readError);
    const remembered = [...new Set([...(data?.deactivated_technicians ?? []), ...technicianIds])];
    const { error: listError } = await admin
      .from('subscriptions')
      .update({ deactivated_technicians: remembered })
      .eq('company_id', companyId);
    fail(listError);
    for (const technicianId of technicianIds) {
      const { error: authError } = await admin.auth.admin.updateUserById(technicianId, { ban_duration: BANNED_FOR });
      fail(authError);
      const { error: profileError } = await admin.from('profiles').update({ is_active: false }).eq('id', technicianId);
      fail(profileError);
    }
    const { error } = await admin
      .from('subscriptions')
      .update({ deactivated_at: new Date().toISOString() })
      .eq('company_id', companyId);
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
