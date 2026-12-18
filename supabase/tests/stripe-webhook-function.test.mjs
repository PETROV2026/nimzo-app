import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { beforeEach, describe, test } from 'node:test';

import { createHandler } from '../functions/stripe-webhook/handler.ts';

const SECRET = 'whsec_fake_secret';
const NOW = 1_800_000_000;
const TECH = '00000000-0000-0000-0000-0000000000e1';
const ADMIN = '00000000-0000-0000-0000-0000000000e2';

let state;
let calls;
let failOn;

function fakeBackend() {
  const fail = (name) => {
    if (failOn === name) throw new Error(`${name} failed`);
  };
  return {
    async claimEvent(id) {
      if (state.events.has(id)) return false;
      state.events.add(id);
      return true;
    },
    async releaseEvent(id) {
      calls.push(['releaseEvent', id]);
      state.events.delete(id);
    },
    async findProfileByEmail(email) {
      return state.profiles.find((p) => p.email === email) ?? null;
    },
    async createTechnician(input) {
      fail('createTechnician');
      calls.push(['createTechnician', input]);
      const profile = { id: TECH, email: input.email, role: 'technician', is_active: true, last_sign_in_at: null };
      state.profiles.push(profile);
      return { id: profile.id };
    },
    async setActive(id, active) {
      calls.push(['setActive', id, active]);
      state.profiles.find((p) => p.id === id).is_active = active;
    },
    async findSubscription(technicianId) {
      return state.subscriptions.find((s) => s.technicianId === technicianId) ?? null;
    },
    async saveSubscription(input) {
      calls.push(['saveSubscription', input]);
      state.subscriptions = state.subscriptions.filter((s) => s.technicianId !== input.technicianId);
      state.subscriptions.push({ ...input });
    },
    async updateSubscriptionStatus(input) {
      const row = state.subscriptions.find((s) => s.subscriptionId === input.subscriptionId);
      if (!row || row.statusAt >= input.statusAt) return null;
      const previousStatus = row.status;
      Object.assign(row, { status: input.status, periodEnd: input.periodEnd, statusAt: input.statusAt });
      calls.push(['updateSubscriptionStatus', input]);
      return { technicianId: row.technicianId, previousStatus };
    },
    async createPasswordToken(email) {
      calls.push(['createPasswordToken', email]);
      return 'hashed-token-1';
    },
    async sendEmail(email) {
      fail('sendEmail');
      calls.push(['sendEmail', email]);
    },
    log(message, details) {
      calls.push(['log', message, details]);
    },
  };
}

function sign(payload, { timestamp = NOW, secret = SECRET } = {}) {
  const signature = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return `t=${timestamp},v1=${signature}`;
}

async function deliver(event, { signature, method = 'POST', panelUrl = 'https://panel.example.test/' } = {}) {
  const payload = JSON.stringify(event);
  const handle = createHandler(fakeBackend(), {
    webhookSecret: SECRET,
    panelUrl,
    portalUrl: 'https://billing.stripe.com/p/login/fake',
    fromAddress: 'Nimzo <cuentas@nimzo.test>',
    now: () => NOW * 1000,
  });
  const headers = { 'Content-Type': 'application/json' };
  const header = signature === undefined ? sign(payload) : signature;
  if (header !== null) headers['Stripe-Signature'] = header;
  const response = await handle(
    new Request('https://example.supabase.co/functions/v1/stripe-webhook', {
      method,
      headers,
      body: method === 'POST' ? payload : undefined,
    }),
  );
  return { status: response.status, body: await response.json() };
}

function checkoutCompleted(overrides = {}) {
  return {
    id: 'evt_checkout_1',
    type: 'checkout.session.completed',
    created: NOW - 10,
    data: {
      object: {
        mode: 'subscription',
        payment_status: 'paid',
        customer: 'cus_fake_1',
        subscription: 'sub_fake_1',
        customer_details: { email: 'Tecnico.Nuevo@Correo.test', name: 'Técnico Nuevo', phone: '+52 33 1234 5678' },
        ...overrides,
      },
    },
  };
}

function subscriptionEvent(type, status, { id = 'evt_sub_1', created = NOW, subscriptionId = 'sub_fake_1' } = {}) {
  return {
    id,
    type,
    created,
    data: {
      object: {
        id: subscriptionId,
        status,
        items: { data: [{ current_period_end: NOW + 365 * 86400 }] },
      },
    },
  };
}

const called = (name) => calls.filter((c) => c[0] === name);

beforeEach(() => {
  calls = [];
  failOn = null;
  state = {
    events: new Set(),
    profiles: [{ id: ADMIN, email: 'admin@correo.test', role: 'admin', is_active: true, last_sign_in_at: 'x' }],
    subscriptions: [],
  };
});

describe('stripe-webhook function: signatures', () => {
  test('accepts only POST', async () => {
    const result = await deliver(checkoutCompleted(), { method: 'GET', signature: null });
    assert.equal(result.status, 405);
  });

  test('rejects a request without signature', async () => {
    const result = await deliver(checkoutCompleted(), { signature: null });
    assert.equal(result.status, 400);
    assert.equal(called('createTechnician').length, 0);
  });

  test('rejects a signature made with another secret', async () => {
    const event = checkoutCompleted();
    const result = await deliver(event, { signature: sign(JSON.stringify(event), { secret: 'whsec_other' }) });
    assert.equal(result.status, 400);
  });

  test('rejects a signature older than five minutes', async () => {
    const event = checkoutCompleted();
    const result = await deliver(event, { signature: sign(JSON.stringify(event), { timestamp: NOW - 301 }) });
    assert.equal(result.status, 400);
  });

  test('accepts a valid signature among several', async () => {
    const event = checkoutCompleted();
    const valid = sign(JSON.stringify(event));
    const result = await deliver(event, { signature: `${valid},v1=${'0'.repeat(64)}` });
    assert.equal(result.status, 200);
  });
});

describe('stripe-webhook function: a paid checkout', () => {
  test('creates the technician, saves the subscription and emails the password link', async () => {
    const result = await deliver(checkoutCompleted());
    assert.equal(result.status, 200);
    assert.deepEqual(called('createTechnician')[0][1], {
      email: 'tecnico.nuevo@correo.test',
      fullName: 'Técnico Nuevo',
      phone: '+52 33 1234 5678',
    });
    assert.deepEqual(called('saveSubscription')[0][1], {
      technicianId: TECH,
      customerId: 'cus_fake_1',
      subscriptionId: 'sub_fake_1',
      status: 'active',
      periodEnd: (() => {
        const end = new Date((NOW - 10) * 1000);
        end.setUTCFullYear(end.getUTCFullYear() + 1);
        return end.toISOString();
      })(),
      statusAt: new Date((NOW - 10) * 1000).toISOString(),
    });
    const [, email] = called('sendEmail')[0];
    assert.equal(email.to, 'tecnico.nuevo@correo.test');
    assert.equal(email.from, 'Nimzo <cuentas@nimzo.test>');
    assert.equal(email.subject, 'Bienvenido a Nimzo: crea tu contraseña');
    assert.equal(email.idempotencyKey, 'evt_checkout_1');
    assert.ok(email.html.includes('https://panel.example.test/activar?token=hashed-token-1'));
    assert.ok(email.text.includes('https://panel.example.test/activar?token=hashed-token-1'));
    assert.ok(email.text.includes('https://billing.stripe.com/p/login/fake'));
  });

  test('a repeated delivery of the same event does nothing', async () => {
    await deliver(checkoutCompleted());
    calls = [];
    const result = await deliver(checkoutCompleted());
    assert.equal(result.status, 200);
    assert.equal(calls.length, 0);
  });

  test('reactivates a returning technician without creating a second account', async () => {
    state.profiles.push({
      id: TECH,
      email: 'tecnico.nuevo@correo.test',
      role: 'technician',
      is_active: false,
      last_sign_in_at: '2026-01-01T00:00:00Z',
    });
    const result = await deliver(checkoutCompleted());
    assert.equal(result.status, 200);
    assert.equal(called('createTechnician').length, 0);
    assert.deepEqual(called('setActive'), [['setActive', TECH, true]]);
    assert.equal(called('sendEmail')[0][1].subject, 'Tu suscripción a Nimzo está activa');
  });

  test('never touches an admin account', async () => {
    const result = await deliver(
      checkoutCompleted({ customer_details: { email: 'admin@correo.test', name: 'Admin', phone: null } }),
    );
    assert.equal(result.status, 200);
    assert.equal(called('setActive').length, 0);
    assert.equal(called('saveSubscription').length, 0);
    assert.equal(called('sendEmail').length, 0);
    assert.equal(called('log').length, 1);
  });

  test('logs a second subscription for a technician who already pays', async () => {
    state.profiles.push({ id: TECH, email: 'tecnico.nuevo@correo.test', role: 'technician', is_active: true, last_sign_in_at: 'x' });
    state.subscriptions.push({ technicianId: TECH, subscriptionId: 'sub_old', status: 'active', statusAt: 'x' });
    await deliver(checkoutCompleted());
    const [, message, details] = called('log')[0];
    assert.match(message, /second subscription/);
    assert.deepEqual(details, { technicianId: TECH, previous: 'sub_old', current: 'sub_fake_1' });
    assert.equal(called('saveSubscription')[0][1].subscriptionId, 'sub_fake_1');
  });

  test('ignores checkouts that are not a paid subscription', async () => {
    await deliver(checkoutCompleted({ payment_status: 'unpaid' }));
    await deliver({ ...checkoutCompleted({ mode: 'payment' }), id: 'evt_checkout_2' });
    assert.equal(called('createTechnician').length, 0);
  });

  test('does not email fake demo domains', async () => {
    const result = await deliver(
      checkoutCompleted({ customer_details: { email: 'demo@ejemplo.com', name: 'Demo', phone: null } }),
    );
    assert.equal(result.status, 200);
    assert.equal(called('createTechnician').length, 1);
    assert.equal(called('sendEmail').length, 0);
  });

  test('without PANEL_URL the event fails instead of emailing a broken link', async () => {
    const result = await deliver(checkoutCompleted(), { panelUrl: '' });
    assert.equal(result.status, 500);
    assert.equal(called('sendEmail').length, 0);
  });

  test('a failure answers 500 and releases the event so the retry is handled', async () => {
    failOn = 'sendEmail';
    const failed = await deliver(checkoutCompleted());
    assert.equal(failed.status, 500);
    assert.deepEqual(called('releaseEvent'), [['releaseEvent', 'evt_checkout_1']]);
    failOn = null;
    calls = [];
    const retried = await deliver(checkoutCompleted());
    assert.equal(retried.status, 200);
    assert.equal(called('createTechnician').length, 0);
    assert.equal(called('sendEmail')[0][1].subject, 'Bienvenido a Nimzo: crea tu contraseña');
  });
});

describe('stripe-webhook function: subscription changes', () => {
  beforeEach(() => {
    state.profiles.push({ id: TECH, email: 'tecnico@correo.test', role: 'technician', is_active: true, last_sign_in_at: 'x' });
    state.subscriptions.push({
      technicianId: TECH,
      subscriptionId: 'sub_fake_1',
      status: 'active',
      statusAt: new Date((NOW - 100) * 1000).toISOString(),
    });
  });

  test('a renewal keeps the account as it is', async () => {
    const result = await deliver(subscriptionEvent('customer.subscription.updated', 'active'));
    assert.equal(result.status, 200);
    assert.equal(called('setActive').length, 0);
    assert.equal(called('updateSubscriptionStatus')[0][1].periodEnd, new Date((NOW + 365 * 86400) * 1000).toISOString());
  });

  test('past_due keeps the account active while stripe retries the card', async () => {
    await deliver(subscriptionEvent('customer.subscription.updated', 'past_due'));
    assert.equal(called('setActive').length, 0);
  });

  for (const status of ['canceled', 'unpaid', 'incomplete_expired', 'paused']) {
    test(`${status} deactivates the account`, async () => {
      await deliver(subscriptionEvent('customer.subscription.updated', status));
      assert.deepEqual(called('setActive'), [['setActive', TECH, false]]);
    });
  }

  test('a deleted subscription deactivates the account', async () => {
    await deliver(subscriptionEvent('customer.subscription.deleted', 'canceled'));
    assert.deepEqual(called('setActive'), [['setActive', TECH, false]]);
  });

  test('paying again after unpaid reactivates the account', async () => {
    await deliver(subscriptionEvent('customer.subscription.updated', 'unpaid', { id: 'evt_a', created: NOW - 50 }));
    await deliver(subscriptionEvent('customer.subscription.updated', 'active', { id: 'evt_b', created: NOW }));
    assert.deepEqual(called('setActive'), [
      ['setActive', TECH, false],
      ['setActive', TECH, true],
    ]);
  });

  test('an event older than the saved status is ignored', async () => {
    await deliver(subscriptionEvent('customer.subscription.updated', 'canceled', { created: NOW - 200 }));
    assert.equal(called('setActive').length, 0);
  });

  test('an event for an unknown subscription is ignored', async () => {
    const result = await deliver(subscriptionEvent('customer.subscription.deleted', 'canceled', { subscriptionId: 'sub_other' }));
    assert.equal(result.status, 200);
    assert.equal(called('setActive').length, 0);
  });

  test('incomplete changes nothing', async () => {
    await deliver(subscriptionEvent('customer.subscription.updated', 'incomplete'));
    assert.equal(called('setActive').length, 0);
  });

  test('other events are acknowledged and ignored', async () => {
    const result = await deliver({ id: 'evt_x', type: 'invoice.paid', created: NOW, data: { object: {} } });
    assert.equal(result.status, 200);
    assert.equal(calls.length, 0);
  });
});
