import { accountEmailContent, isFakeDomain } from './account-email.ts';

export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'unpaid'
  | 'canceled'
  | 'incomplete'
  | 'incomplete_expired'
  | 'paused';

export type AccountProfile = {
  id: string;
  role: 'technician' | 'admin';
  is_active: boolean;
  last_sign_in_at: string | null;
};

export type SavedSubscription = {
  technicianId: string;
  customerId: string;
  subscriptionId: string;
  status: SubscriptionStatus;
  periodEnd: string | null;
  statusAt: string;
};

export type StatusChange = {
  subscriptionId: string;
  status: SubscriptionStatus;
  periodEnd: string | null;
  statusAt: string;
};

export type AccountEmail = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
};

export type WebhookBackend = {
  claimEvent(id: string, type: string): Promise<boolean>;
  releaseEvent(id: string): Promise<void>;
  findProfileByEmail(email: string): Promise<AccountProfile | null>;
  createTechnician(input: { email: string; fullName: string; phone: string | null }): Promise<{ id: string }>;
  setActive(userId: string, active: boolean): Promise<void>;
  findSubscription(technicianId: string): Promise<{ subscriptionId: string; status: SubscriptionStatus } | null>;
  saveSubscription(input: SavedSubscription): Promise<void>;
  updateSubscriptionStatus(
    input: StatusChange,
  ): Promise<{ technicianId: string; previousStatus: SubscriptionStatus } | null>;
  createPasswordToken(email: string): Promise<string>;
  sendEmail(email: AccountEmail): Promise<void>;
  log(message: string, details?: Record<string, unknown>): void;
};

export type WebhookSettings = {
  webhookSecret: string;
  panelUrl: string;
  portalUrl: string | null;
  fromAddress: string;
  now?: () => number;
};

type StripeEvent = {
  id: string;
  type: string;
  created: number;
  data: { object: Record<string, unknown> };
};

const SIGNATURE_TOLERANCE_SECONDS = 300;

const statuses: readonly SubscriptionStatus[] = [
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'canceled',
  'incomplete',
  'incomplete_expired',
  'paused',
];

const grantsAccess = new Set<SubscriptionStatus>(['active', 'trialing', 'past_due']);
const endsAccess = new Set<SubscriptionStatus>(['canceled', 'unpaid', 'incomplete_expired', 'paused']);

const handledTypes = new Set([
  'checkout.session.completed',
  'customer.subscription.updated',
  'customer.subscription.deleted',
]);

const encoder = new TextEncoder();

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function hex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

async function validSignature(payload: string, header: string | null, secret: string, nowSeconds: number) {
  if (!header || !secret) return false;
  const parts = header.split(',').map((part) => part.trim().split('='));
  const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value ?? '');
  if (!Number.isFinite(timestamp) || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const expected = hex(await crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${payload}`)));
  return signatures.some((signature) => sameText(signature, expected));
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function isoFromSeconds(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? new Date(value * 1000).toISOString() : null;
}

function idOf(value: unknown) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
    return (value as { id: string }).id;
  }
  return '';
}

function periodEndOf(subscription: Record<string, unknown>) {
  const items = (subscription.items as { data?: { current_period_end?: unknown }[] } | undefined)?.data;
  return isoFromSeconds(items?.[0]?.current_period_end) ?? isoFromSeconds(subscription.current_period_end);
}

function oneYearAfter(seconds: number) {
  const end = new Date(seconds * 1000);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  return end.toISOString();
}

function statusOf(value: unknown) {
  return statuses.find((status) => status === value) ?? null;
}

export function createHandler(backend: WebhookBackend, settings: WebhookSettings) {
  const now = settings.now ?? Date.now;
  const panelUrl = settings.panelUrl.replace(/\/+$/, '');

  async function handleCheckout(event: StripeEvent) {
    const session = event.data.object;
    if (session.mode !== 'subscription' || session.payment_status !== 'paid') return;
    const details = (session.customer_details ?? {}) as Record<string, unknown>;
    const email = text(details.email).toLowerCase();
    const customerId = idOf(session.customer);
    const subscriptionId = idOf(session.subscription);
    if (!email || !customerId || !subscriptionId) {
      backend.log('Paid checkout without email, customer or subscription', { event: event.id });
      return;
    }

    let profile = await backend.findProfileByEmail(email);
    if (profile?.role === 'admin') {
      backend.log('Paid checkout with the email of an admin; the account was not changed', { event: event.id });
      return;
    }

    const fullName = text(details.name);
    if (!profile) {
      const created = await backend.createTechnician({ email, fullName, phone: text(details.phone) || null });
      profile = { id: created.id, role: 'technician', is_active: true, last_sign_in_at: null };
    } else if (!profile.is_active) {
      await backend.setActive(profile.id, true);
    }

    const previous = await backend.findSubscription(profile.id);
    if (previous && previous.subscriptionId !== subscriptionId && grantsAccess.has(previous.status)) {
      backend.log('Paid checkout for a technician who already has a second subscription running', {
        technicianId: profile.id,
        previous: previous.subscriptionId,
        current: subscriptionId,
      });
    }

    await backend.saveSubscription({
      technicianId: profile.id,
      customerId,
      subscriptionId,
      status: 'active',
      periodEnd: oneYearAfter(event.created),
      statusAt: new Date(event.created * 1000).toISOString(),
    });

    if (isFakeDomain(email)) return;
    if (!panelUrl) throw new Error('PANEL_URL is not set.');

    const token = await backend.createPasswordToken(email);
    const content = accountEmailContent({
      fullName,
      activationUrl: `${panelUrl}/activar?token=${encodeURIComponent(token)}`,
      portalUrl: settings.portalUrl,
      welcome: !profile.last_sign_in_at,
    });
    await backend.sendEmail({
      from: settings.fromAddress,
      to: email,
      ...content,
      idempotencyKey: event.id,
    });
  }

  async function handleSubscriptionChange(event: StripeEvent) {
    const subscription = event.data.object;
    const status = statusOf(subscription.status);
    const subscriptionId = idOf(subscription.id);
    if (!status || !subscriptionId) {
      backend.log('Subscription event without a known status', { event: event.id });
      return;
    }
    const change = await backend.updateSubscriptionStatus({
      subscriptionId,
      status,
      periodEnd: periodEndOf(subscription),
      statusAt: new Date(event.created * 1000).toISOString(),
    });
    if (!change) return;
    if (endsAccess.has(status)) {
      await backend.setActive(change.technicianId, false);
    } else if (grantsAccess.has(status) && !grantsAccess.has(change.previousStatus)) {
      await backend.setActive(change.technicianId, true);
    }
  }

  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });

    const payload = await request.text();
    const signed = await validSignature(
      payload,
      request.headers.get('Stripe-Signature'),
      settings.webhookSecret,
      Math.floor(now() / 1000),
    );
    if (!signed) return json(400, { error: 'Invalid signature.' });

    let event: StripeEvent;
    try {
      event = JSON.parse(payload) as StripeEvent;
    } catch {
      return json(400, { error: 'Invalid payload.' });
    }
    if (!event?.id || !event.type || !event.data?.object) return json(400, { error: 'Invalid payload.' });
    if (!handledTypes.has(event.type)) return json(200, { received: true });

    if (!(await backend.claimEvent(event.id, event.type))) return json(200, { received: true });

    try {
      if (event.type === 'checkout.session.completed') {
        await handleCheckout(event);
      } else {
        await handleSubscriptionChange(event);
      }
      return json(200, { received: true });
    } catch (error) {
      await backend.releaseEvent(event.id).catch(() => undefined);
      backend.log('Stripe event failed', {
        event: event.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return json(500, { error: 'The event could not be handled.' });
    }
  };
}
