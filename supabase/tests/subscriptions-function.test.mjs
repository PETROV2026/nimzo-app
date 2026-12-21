import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createHandler, StaleSubscription } from '../functions/subscriptions/handler.ts';

const ADMIN = '00000000-0000-0000-0000-0000000000a8';
const TECH = '00000000-0000-0000-0000-0000000000b8';
const NEW_TECH = '00000000-0000-0000-0000-0000000000c8';

let accounts;
let paidUntil;
let payments;
let calls;
let failOn;
let staleOnce;

function fakeBackend() {
  const fail = (name) => {
    if (failOn === name) throw new Error(`${name} failed`);
  };
  return {
    async getCaller(token) {
      return (
        {
          'admin-token': { id: ADMIN, aal: 'aal2' },
          'admin-aal1-token': { id: ADMIN, aal: 'aal1' },
          'tech-token': { id: TECH, aal: 'aal1' },
        }[token] ?? null
      );
    },
    async findAccount(email) {
      return accounts.find((a) => a.email === email) ?? null;
    },
    async getAccount(id) {
      return accounts.find((a) => a.id === id) ?? null;
    },
    async createTechnician(input) {
      fail('createTechnician');
      calls.push(['createTechnician', input]);
      accounts.push({
        id: NEW_TECH,
        email: input.email,
        full_name: input.fullName,
        role: 'technician',
        is_active: true,
        last_sign_in_at: null,
      });
      return { id: NEW_TECH };
    },
    async setActive(id, active) {
      calls.push(['setActive', id, active]);
      accounts.find((a) => a.id === id).is_active = active;
    },
    async getPaidUntil(technicianId) {
      return paidUntil[technicianId] ?? null;
    },
    async recordPayment(input) {
      if (staleOnce) {
        staleOnce = false;
        paidUntil[input.technicianId] = '2027-12-20';
        throw new StaleSubscription();
      }
      const existing = input.trackingKey && payments.find((p) => p.trackingKey === input.trackingKey);
      if (existing) return { ...existing, duplicate: true };
      calls.push(['recordPayment', input]);
      const payment = {
        paymentId: `payment-${payments.length + 1}`,
        technicianId: input.technicianId,
        coversFrom: input.coversFrom,
        coversUntil: input.coversUntil,
        trackingKey: input.trackingKey,
      };
      payments.push(payment);
      paidUntil[input.technicianId] = input.coversUntil;
      return { ...payment, duplicate: false };
    },
    async createPasswordToken(email) {
      calls.push(['createPasswordToken', email]);
      return 'hashed-token';
    },
    async sendEmail(email) {
      fail('sendEmail');
      calls.push(['sendEmail', email]);
    },
    today() {
      return '2026-12-21';
    },
  };
}

async function call(body, { token = 'admin-token', method = 'POST' } = {}) {
  const handle = createHandler(fakeBackend(), {
    panelUrl: 'https://panel.example.test/',
    fromAddress: 'Nimzo <cuentas@nimzo.test>',
  });
  const response = await handle(
    new Request('https://example.supabase.co/functions/v1/subscriptions', {
      method,
      headers: token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {},
      body: method === 'POST' ? JSON.stringify(body) : undefined,
    }),
  );
  return { status: response.status, body: response.status === 204 ? null : await response.json() };
}

const payment = (overrides = {}) => ({
  action: 'register_payment',
  email: 'Tecnico.Nuevo@Correo.test',
  full_name: 'Técnico Nuevo',
  phone: '3312345678',
  amount: 3500,
  paid_on: '2026-12-21',
  tracking_key: 'trk-fake-1',
  ...overrides,
});

const called = (name) => calls.filter((c) => c[0] === name);

beforeEach(() => {
  calls = [];
  failOn = null;
  staleOnce = false;
  payments = [];
  paidUntil = {};
  accounts = [
    { id: ADMIN, email: 'admin@correo.test', full_name: 'Admin', role: 'admin', is_active: true, last_sign_in_at: 'x' },
    {
      id: TECH,
      email: 'tecnico@correo.test',
      full_name: 'Técnico Existente',
      role: 'technician',
      is_active: false,
      last_sign_in_at: '2026-10-16T17:47:06Z',
    },
  ];
});

describe('subscriptions function: who can call it', () => {
  test('answers the CORS preflight', async () => {
    assert.equal((await call(null, { method: 'OPTIONS' })).status, 204);
  });

  test('rejects a missing session, a technician and an admin without 2FA', async () => {
    assert.equal((await call(payment(), { token: null })).status, 401);
    assert.equal((await call(payment(), { token: 'tech-token' })).status, 403);
    const aal1 = await call(payment(), { token: 'admin-aal1-token' });
    assert.equal(aal1.status, 403);
    assert.equal(aal1.body.error, 'Verifica tu sesión con el código de tu app de autenticación para registrar pagos.');
  });
});

describe('subscriptions function: registering a payment', () => {
  test('creates the technician, records the year and emails the password link', async () => {
    const result = await call(payment());
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, {
      technician_id: NEW_TECH,
      created: true,
      duplicate: false,
      covers_from: '2026-12-21',
      covers_until: '2027-12-20',
      email: 'sent',
    });
    assert.deepEqual(called('createTechnician')[0][1], {
      email: 'tecnico.nuevo@correo.test',
      fullName: 'Técnico Nuevo',
      phone: '3312345678',
    });
    assert.deepEqual(called('recordPayment')[0][1], {
      technicianId: NEW_TECH,
      amount: 3500,
      paidOn: '2026-12-21',
      trackingKey: 'TRK-FAKE-1',
      coversFrom: '2026-12-21',
      coversUntil: '2027-12-20',
      expectedPaidUntil: null,
      adminId: ADMIN,
    });
    const [, email] = called('sendEmail')[0];
    assert.equal(email.to, 'tecnico.nuevo@correo.test');
    assert.equal(email.from, 'Nimzo <cuentas@nimzo.test>');
    assert.equal(email.subject, 'Bienvenido a Nimzo: crea tu contraseña');
    assert.ok(email.text.includes('https://panel.example.test/activar?token=hashed-token'));
  });

  test('extends and reactivates a returning technician without creating an account', async () => {
    paidUntil[TECH] = '2026-12-18';
    const result = await call(payment({ email: 'tecnico@correo.test', tracking_key: '' }));
    assert.equal(result.status, 200);
    assert.equal(result.body.created, false);
    assert.equal(result.body.covers_from, '2026-12-19');
    assert.equal(result.body.covers_until, '2027-12-18');
    assert.equal(called('createTechnician').length, 0);
    assert.deepEqual(called('setActive'), [['setActive', TECH, true]]);
    assert.equal(called('recordPayment')[0][1].trackingKey, null);
    assert.equal(called('recordPayment')[0][1].expectedPaidUntil, '2026-12-18');
    const [, email] = called('sendEmail')[0];
    assert.equal(email.subject, 'Registramos tu pago de Nimzo');
    assert.ok(email.text.includes('https://panel.example.test/descargar'));
  });

  test('refuses the email of an admin', async () => {
    const result = await call(payment({ email: 'admin@correo.test' }));
    assert.equal(result.status, 409);
    assert.equal(result.body.error, 'Ese correo es de un administrador. Usa otro correo para la cuenta del técnico.');
    assert.equal(called('recordPayment').length, 0);
  });

  test('a repeated tracking key returns the payment already registered', async () => {
    await call(payment());
    calls = [];
    const again = await call(payment());
    assert.equal(again.status, 200);
    assert.equal(again.body.duplicate, true);
    assert.equal(again.body.email, 'not_sent');
    assert.equal(called('sendEmail').length, 0);
  });

  test('a tracking key registered for another technician is refused', async () => {
    await call(payment());
    const other = await call(payment({ email: 'tecnico@correo.test' }));
    assert.equal(other.status, 409);
    assert.equal(other.body.error, 'Esa clave de rastreo ya se registró para otra cuenta.');
  });

  test('recomputes the year once when the paid-until date changed meanwhile', async () => {
    staleOnce = true;
    const result = await call(payment({ email: 'tecnico@correo.test' }));
    assert.equal(result.status, 200);
    assert.equal(result.body.covers_from, '2027-12-21');
    assert.equal(result.body.covers_until, '2028-12-20');
  });

  test('keeps the payment when the email fails and says so', async () => {
    failOn = 'sendEmail';
    const result = await call(payment());
    assert.equal(result.status, 200);
    assert.equal(result.body.email, 'failed');
    assert.equal(called('recordPayment').length, 1);
  });

  test('does not email fake demo domains', async () => {
    const result = await call(payment({ email: 'demo@ejemplo.com' }));
    assert.equal(result.body.email, 'not_sent');
    assert.equal(called('sendEmail').length, 0);
  });

  test('validates the payment fields', async () => {
    const error = async (overrides) => (await call(payment(overrides))).body.error;
    assert.equal(await error({ email: 'no-es-correo' }), 'Ingresa un correo válido.');
    assert.equal(await error({ full_name: ' ' }), 'Ingresa el nombre completo.');
    assert.equal(await error({ amount: 0 }), 'Ingresa el monto pagado.');
    assert.equal(await error({ paid_on: '21/12/2026' }), 'Ingresa la fecha del pago.');
    assert.equal(await error({ paid_on: '2026-12-22' }), 'La fecha del pago no puede ser posterior a hoy.');
    assert.equal(await error({ phone: '123' }), 'El teléfono debe tener 10 dígitos.');
  });
});

describe('subscriptions function: resending the email', () => {
  test('sends the payment email again for the current year', async () => {
    paidUntil[TECH] = '2027-12-18';
    const result = await call({ action: 'resend_email', technician_id: TECH });
    assert.equal(result.status, 200);
    assert.equal(result.body.email, 'sent');
    assert.ok(called('sendEmail')[0][1].text.includes('18 de diciembre de 2027'));
  });

  test('sends the password link to a technician who never signed in', async () => {
    await call(payment());
    calls = [];
    const result = await call({ action: 'resend_email', technician_id: NEW_TECH });
    assert.equal(result.body.email, 'sent');
    assert.equal(called('sendEmail')[0][1].subject, 'Bienvenido a Nimzo: crea tu contraseña');
  });

  test('a technician without a registered payment has nothing to resend', async () => {
    const result = await call({ action: 'resend_email', technician_id: TECH });
    assert.equal(result.status, 404);
  });
});
