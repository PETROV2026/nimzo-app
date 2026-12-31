import { createClient } from 'jsr:@supabase/supabase-js@2';

import {
  createHandler,
  StaleSubscription,
  type Account,
  type Company,
  type SubscriptionsBackend,
} from './handler.ts';
import { parseAllowedOrigins } from '../_shared/cors.ts';
import { mexicoToday } from '../_shared/subscription-dates.ts';
import { sendWithResend } from '../_shared/resend.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BANNED_FOR = '876000h';

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

const accountColumns = 'id, email, full_name, role, is_active, last_sign_in_at, company_id';
const companyColumns = 'id, name, contact_email';

const backend: SubscriptionsBackend = {
  async getCaller(token) {
    const { data, error } = await admin.auth.getClaims(token);
    if (error || !data?.claims.sub) return null;
    return { id: data.claims.sub, aal: String(data.claims.aal ?? '') };
  },

  async findAccount(email) {
    const { data, error } = await admin.from('profiles').select(accountColumns).eq('email', email).maybeSingle();
    fail(error);
    return data as Account | null;
  },

  async getAccount(id) {
    const { data, error } = await admin.from('profiles').select(accountColumns).eq('id', id).maybeSingle();
    fail(error);
    return data as Account | null;
  },

  async getCompany(id) {
    const { data, error } = await admin.from('companies').select(companyColumns).eq('id', id).maybeSingle();
    fail(error);
    return data as Company | null;
  },

  async createCompany({ name, contactEmail, contactPhone }) {
    const { data, error } = await admin
      .from('companies')
      .insert({ name, contact_email: contactEmail, contact_phone: contactPhone })
      .select(companyColumns)
      .single();
    fail(error);
    return data as Company;
  },

  async listTechnicians(companyId) {
    const { data, error } = await admin
      .from('profiles')
      .select(accountColumns)
      .eq('company_id', companyId)
      .eq('role', 'technician')
      .order('created_at');
    fail(error);
    return ((data ?? []) as Account[]).filter((account) => account.email);
  },

  async createTechnician({ email, fullName, phone, companyId }) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: fullName },
      app_metadata: { role: 'technician', company_id: companyId },
    });
    fail(error);
    const id = data.user!.id;
    if (phone) {
      const { error: phoneError } = await admin.from('profiles').update({ phone }).eq('id', id);
      if (phoneError) console.warn(JSON.stringify({ message: 'Phone not saved', id, error: phoneError.message }));
    }
    return { id };
  },

  async setActive(userId, active) {
    const { error: authError } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: active ? 'none' : BANNED_FOR,
    });
    fail(authError);
    const { error } = await admin.from('profiles').update({ is_active: active }).eq('id', userId);
    fail(error);
  },

  async getSubscription(companyId) {
    const { data, error } = await admin
      .from('subscriptions')
      .select('paid_until, deactivated_technicians')
      .eq('company_id', companyId)
      .maybeSingle();
    fail(error);
    return data ? { paidUntil: data.paid_until, deactivatedTechnicians: data.deactivated_technicians ?? [] } : null;
  },

  async findPayment(trackingKey) {
    const { data, error } = await admin
      .from('subscription_payments')
      .select('company_id')
      .eq('tracking_key', trackingKey)
      .maybeSingle();
    fail(error);
    return data ? { companyId: data.company_id } : null;
  },

  async recordPayment(input) {
    const { data, error } = await admin.rpc('record_subscription_payment', {
      target_company: input.companyId,
      payment_amount: input.amount,
      payment_date: input.paidOn,
      payment_tracking_key: input.trackingKey,
      year_from: input.coversFrom,
      year_until: input.coversUntil,
      expected_paid_until: input.expectedPaidUntil,
      admin_id: input.adminId,
    });
    if (error) {
      if (error.message.includes('subscription changed') || error.code === '23505') throw new StaleSubscription();
      throw new Error(error.message);
    }
    const result = data as {
      payment_id: string;
      company_id: string;
      covers_from: string;
      covers_until: string;
      duplicate: boolean;
    };
    return {
      paymentId: result.payment_id,
      companyId: result.company_id,
      coversFrom: result.covers_from,
      coversUntil: result.covers_until,
      duplicate: result.duplicate,
    };
  },

  async createPasswordToken(email) {
    const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email });
    fail(error);
    return data.properties.hashed_token;
  },

  sendEmail: sendWithResend,

  today() {
    return mexicoToday();
  },
};

Deno.serve(
  createHandler(
    backend,
    { panelUrl: Deno.env.get('PANEL_URL') ?? '', fromAddress: Deno.env.get('ACCOUNT_EMAIL_FROM') ?? '' },
    { allowedOrigins: parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS')) },
  ),
);
