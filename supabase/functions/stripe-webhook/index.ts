import { createClient } from 'jsr:@supabase/supabase-js@2';

import { createHandler, type SubscriptionStatus, type WebhookBackend } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? '';

const BANNED_FOR = '876000h';

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

const backend: WebhookBackend = {
  async claimEvent(id, type) {
    const { data, error } = await admin.rpc('claim_stripe_event', { event_id: id, event_type: type });
    fail(error);
    return data === true;
  },

  async releaseEvent(id) {
    const { error } = await admin.rpc('release_stripe_event', { event_id: id });
    fail(error);
  },

  async findProfileByEmail(email) {
    const { data, error } = await admin
      .from('profiles')
      .select('id, role, is_active, last_sign_in_at')
      .eq('email', email)
      .maybeSingle();
    fail(error);
    return data;
  },

  async createTechnician({ email, fullName, phone }) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: fullName },
      app_metadata: { role: 'technician' },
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

  async findSubscription(technicianId) {
    const { data, error } = await admin
      .from('subscriptions')
      .select('stripe_subscription_id, status')
      .eq('technician_id', technicianId)
      .maybeSingle();
    fail(error);
    return data ? { subscriptionId: data.stripe_subscription_id, status: data.status as SubscriptionStatus } : null;
  },

  async saveSubscription(input) {
    const { error } = await admin.from('subscriptions').upsert(
      {
        technician_id: input.technicianId,
        stripe_customer_id: input.customerId,
        stripe_subscription_id: input.subscriptionId,
        status: input.status,
        current_period_end: input.periodEnd,
        status_at: input.statusAt,
      },
      { onConflict: 'technician_id' },
    );
    fail(error);
  },

  async updateSubscriptionStatus({ subscriptionId, status, periodEnd, statusAt }) {
    const { data: current, error } = await admin
      .from('subscriptions')
      .select('technician_id, status, status_at')
      .eq('stripe_subscription_id', subscriptionId)
      .maybeSingle();
    fail(error);
    if (!current || new Date(current.status_at) >= new Date(statusAt)) return null;
    const { data: updated, error: updateError } = await admin
      .from('subscriptions')
      .update({ status, current_period_end: periodEnd ?? undefined, status_at: statusAt })
      .eq('stripe_subscription_id', subscriptionId)
      .lt('status_at', statusAt)
      .select('technician_id');
    fail(updateError);
    if (!updated || updated.length === 0) return null;
    return { technicianId: current.technician_id, previousStatus: current.status as SubscriptionStatus };
  },

  async createPasswordToken(email) {
    const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email });
    fail(error);
    return data.properties.hashed_token;
  },

  async sendEmail(email) {
    if (!resendApiKey) throw new Error('RESEND_API_KEY is not set.');
    if (!email.from) throw new Error('ACCOUNT_EMAIL_FROM is not set.');
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': email.idempotencyKey,
      },
      body: JSON.stringify({
        from: email.from,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
    });
    if (response.ok) return;
    const body = (await response.json().catch(() => null)) as { name?: string; message?: string } | null;
    throw new Error(`Resend ${response.status} ${body?.name ?? 'error'}: ${body?.message ?? 'no details'}`);
  },

  log(message, details) {
    console.warn(JSON.stringify({ message, ...details }));
  },
};

Deno.serve(
  createHandler(backend, {
    webhookSecret: Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '',
    panelUrl: Deno.env.get('PANEL_URL') ?? '',
    portalUrl: Deno.env.get('STRIPE_PORTAL_URL') || null,
    fromAddress: Deno.env.get('ACCOUNT_EMAIL_FROM') ?? '',
  }),
);
