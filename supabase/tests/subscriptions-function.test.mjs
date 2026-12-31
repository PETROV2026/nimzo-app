import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createHandler, StaleSubscription } from '../functions/subscriptions/handler.ts';

const ADMIN = '00000000-0000-0000-0000-0000000000a8';
const COMPANY = '00000000-0000-0000-0000-0000000000e8';
const OTHER_COMPANY = '00000000-0000-0000-0000-0000000000e9';
const NEW_COMPANY = '00000000-0000-0000-0000-0000000000ea';
const ANA = '00000000-0000-0000-0000-0000000000b8';
const BETO = '00000000-0000-0000-0000-0000000000b9';
const CARLA = '00000000-0000-0000-0000-0000000000ba';
const OUTSIDER = '00000000-0000-0000-0000-0000000000bb';

let accounts;
let companies;
let subscriptions;
let payments;
let calls;
let failOn;
let staleOnce;
let createdCount;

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
          'tech-token': { id: ANA, aal: 'aal1' },
        }[token] ?? null
      );
    },
    async findAccount(email) {
      return accounts.find((a) => a.email === email) ?? null;
    },
    async getAccount(id) {
      return accounts.find((a) => a.id === id) ?? null;
    },
    async getCompany(id) {
      return companies.find((c) => c.id === id) ?? null;
    },
    async createCompany(input) {
      calls.push(['createCompany', input]);
      const company = { id: NEW_COMPANY, name: input.name, contact_email: input.contactEmail };
      companies.push(company);
      return company;
    },
    async listTechnicians(companyId) {
      return accounts.filter((a) => a.company_id === companyId).map((a) => ({ ...a }));
    },
    async createTechnician(input) {
      fail('createTechnician');
      calls.push(['createTechnician', input]);
      createdCount += 1;
      const id = `00000000-0000-0000-0000-0000000001${String(createdCount).padStart(2, '0')}`;
      accounts.push({
        id,
        email: input.email,
        full_name: input.fullName,
        role: 'technician',
        is_active: true,
        last_sign_in_at: null,
        company_id: input.companyId,
      });
      return { id };
    },
    async setActive(id, active) {
      calls.push(['setActive', id, active]);
      accounts.find((a) => a.id === id).is_active = active;
    },
    async getSubscription(companyId) {
      return subscriptions[companyId] ? { ...subscriptions[companyId] } : null;
    },
    async findPayment(trackingKey) {
      const payment = payments.find((p) => p.trackingKey === trackingKey);
      return payment ? { companyId: payment.companyId } : null;
    },
    async recordPayment(input) {
      if (staleOnce) {
        staleOnce = false;
        subscriptions[input.companyId] = { paidUntil: '2027-12-20', deactivatedTechnicians: [] };
        throw new StaleSubscription();
      }
      const existing = input.trackingKey && payments.find((p) => p.trackingKey === input.trackingKey);
      if (existing) return { ...existing, duplicate: true };
      calls.push(['recordPayment', input]);
      const payment = {
        paymentId: `payment-${payments.length + 1}`,
        companyId: input.companyId,
        coversFrom: input.coversFrom,
        coversUntil: input.coversUntil,
        trackingKey: input.trackingKey,
      };
      payments.push(payment);
      subscriptions[input.companyId] = { paidUntil: input.coversUntil, deactivatedTechnicians: [] };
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
  company_id: COMPANY,
  technicians: [],
  amount: 9000,
  paid_on: '2026-12-21',
  tracking_key: 'trk-fake-1',
  ...overrides,
});

const newCompanyPayment = (overrides = {}) =>
  payment({
    company_id: undefined,
    company: { name: 'Extintores Nuevos (demo)', contact_email: 'Pagos@Extintores.test', contact_phone: '' },
    technicians: [{ email: 'Tecnico.Nuevo@Correo.test', full_name: 'Técnico Nuevo', phone: '3312345678' }],
    ...overrides,
  });

const called = (name) => calls.filter((c) => c[0] === name);
const emailsTo = () => called('sendEmail').map(([, email]) => email.to).sort();

function technician(id, email, overrides = {}) {
  return {
    id,
    email,
    full_name: email.split('@')[0],
    role: 'technician',
    is_active: true,
    last_sign_in_at: '2026-10-16T17:47:06Z',
    company_id: COMPANY,
    ...overrides,
  };
}

beforeEach(() => {
  calls = [];
  failOn = null;
  staleOnce = false;
  createdCount = 0;
  payments = [];
  subscriptions = {};
  companies = [
    { id: COMPANY, name: 'Extintores de Prueba', contact_email: 'contacto@extintores.test' },
    { id: OTHER_COMPANY, name: 'Otra Empresa', contact_email: null },
  ];
  accounts = [
    {
      id: ADMIN,
      email: 'admin@correo.test',
      full_name: 'Admin',
      role: 'admin',
      is_active: true,
      last_sign_in_at: 'x',
      company_id: null,
    },
    technician(ANA, 'ana@correo.test'),
    technician(BETO, 'beto@correo.test'),
    technician(CARLA, 'carla@correo.test'),
    technician(OUTSIDER, 'otro@correo.test', { company_id: OTHER_COMPANY }),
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

describe('subscriptions function: a payment of a company', () => {
  test('one payment covers every technician of the company until the same date', async () => {
    const result = await call(payment());
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, {
      company_id: COMPANY,
      company_created: false,
      duplicate: false,
      covers_from: '2026-12-21',
      covers_until: '2027-12-20',
      created: 0,
      reactivated: 0,
      email: 'sent',
    });
    assert.deepEqual(called('recordPayment')[0][1], {
      companyId: COMPANY,
      amount: 9000,
      paidOn: '2026-12-21',
      trackingKey: 'TRK-FAKE-1',
      coversFrom: '2026-12-21',
      coversUntil: '2027-12-20',
      expectedPaidUntil: null,
      adminId: ADMIN,
    });
    assert.deepEqual(emailsTo(), [
      'ana@correo.test',
      'beto@correo.test',
      'carla@correo.test',
      'contacto@extintores.test',
    ]);
    const contact = called('sendEmail').find(([, email]) => email.to === 'contacto@extintores.test')[1];
    assert.equal(contact.subject, 'Registramos el pago de Nimzo de Extintores de Prueba');
    assert.ok(contact.text.includes('20 de diciembre de 2027'));
    assert.ok(contact.text.includes('3 técnicos'));
    const ana = called('sendEmail').find(([, email]) => email.to === 'ana@correo.test')[1];
    assert.equal(ana.subject, 'Registramos tu pago de Nimzo');
  });

  test('creates the company with its first technician, who gets the password link', async () => {
    const result = await call(newCompanyPayment());
    assert.equal(result.status, 200);
    assert.equal(result.body.company_id, NEW_COMPANY);
    assert.equal(result.body.company_created, true);
    assert.equal(result.body.created, 1);
    assert.deepEqual(called('createCompany')[0][1], {
      name: 'Extintores Nuevos (demo)',
      contactEmail: 'pagos@extintores.test',
      contactPhone: null,
    });
    const [, created] = called('createTechnician')[0];
    assert.deepEqual(created, {
      email: 'tecnico.nuevo@correo.test',
      fullName: 'Técnico Nuevo',
      phone: '3312345678',
      companyId: NEW_COMPANY,
    });
    assert.equal(called('recordPayment')[0][1].companyId, NEW_COMPANY);
    const welcome = called('sendEmail').find(([, email]) => email.to === 'tecnico.nuevo@correo.test')[1];
    assert.equal(welcome.subject, 'Bienvenido a Nimzo: crea tu contraseña');
    assert.ok(welcome.text.includes('https://panel.example.test/activar?token=hashed-token'));
    assert.deepEqual(emailsTo(), ['pagos@extintores.test', 'tecnico.nuevo@correo.test']);
  });

  test('adds new technicians to an existing company with the same payment', async () => {
    const result = await call(
      payment({ technicians: [{ email: 'dani@correo.test', full_name: 'Dani Nuevo', phone: '' }] }),
    );
    assert.equal(result.body.created, 1);
    assert.equal(called('createTechnician')[0][1].companyId, COMPANY);
    assert.equal(emailsTo().length, 5);
  });

  test('reactivates the technicians the job deactivated, not the ones deactivated by hand', async () => {
    subscriptions[COMPANY] = { paidUntil: '2026-12-01', deactivatedTechnicians: [ANA, BETO] };
    for (const id of [ANA, BETO, CARLA]) accounts.find((a) => a.id === id).is_active = false;
    const result = await call(payment({ tracking_key: '' }));
    assert.equal(result.status, 200);
    assert.equal(result.body.reactivated, 2);
    assert.deepEqual(called('setActive'), [
      ['setActive', ANA, true],
      ['setActive', BETO, true],
    ]);
    assert.equal(called('recordPayment')[0][1].expectedPaidUntil, '2026-12-01');
    assert.deepEqual(emailsTo(), ['ana@correo.test', 'beto@correo.test', 'contacto@extintores.test']);
  });

  test('also reactivates a technician deactivated by hand when the admin lists them', async () => {
    accounts.find((a) => a.id === CARLA).is_active = false;
    const result = await call(payment({ technicians: [{ email: 'Carla@Correo.test' }] }));
    assert.equal(result.body.reactivated, 1);
    assert.deepEqual(called('setActive'), [['setActive', CARLA, true]]);
  });

  test('keeps the anniversary when the company renews within the grace period', async () => {
    subscriptions[COMPANY] = { paidUntil: '2026-12-18', deactivatedTechnicians: [] };
    const result = await call(payment());
    assert.equal(result.body.covers_from, '2026-12-19');
    assert.equal(result.body.covers_until, '2027-12-18');
  });

  test('refuses the email of an admin or of a technician of another company', async () => {
    const admin = await call(payment({ technicians: [{ email: 'admin@correo.test' }] }));
    assert.equal(admin.status, 409);
    assert.equal(admin.body.error, 'admin@correo.test es de un administrador. Usa otro correo para el técnico.');
    const outsider = await call(payment({ technicians: [{ email: 'otro@correo.test' }] }));
    assert.equal(outsider.status, 409);
    assert.equal(outsider.body.error, 'otro@correo.test es de un técnico de otra empresa.');
    const taken = await call(newCompanyPayment({ technicians: [{ email: 'ana@correo.test' }] }));
    assert.equal(taken.status, 409);
    assert.equal(called('recordPayment').length, 0);
    assert.equal(called('createCompany').length, 0);
  });

  test('a new company needs a name and at least one technician', async () => {
    const noName = await call(newCompanyPayment({ company: { name: ' ' } }));
    assert.equal(noName.body.error, 'Ingresa el nombre de la empresa.');
    const nobody = await call(newCompanyPayment({ technicians: [] }));
    assert.equal(nobody.body.error, 'Agrega al menos un técnico de la empresa.');
  });

  test('an unknown company is refused', async () => {
    const result = await call(payment({ company_id: '00000000-0000-0000-0000-0000000000ff' }));
    assert.equal(result.status, 404);
    assert.equal(result.body.error, 'No encontramos la empresa.');
  });

  test('a repeated tracking key returns the payment already registered without emails', async () => {
    await call(payment());
    calls = [];
    const again = await call(payment());
    assert.equal(again.status, 200);
    assert.equal(again.body.duplicate, true);
    assert.equal(again.body.email, 'not_sent');
    assert.equal(called('sendEmail').length, 0);
  });

  test('retrying a payment creates the technicians the first attempt missed, and nothing twice', async () => {
    failOn = 'createTechnician';
    const first = await call(payment({ technicians: [{ email: 'dani@correo.test', full_name: 'Dani Nuevo' }] }));
    assert.equal(first.status, 500);
    failOn = null;
    calls = [];
    const retry = await call(payment({ technicians: [{ email: 'dani@correo.test', full_name: 'Dani Nuevo' }] }));
    assert.equal(retry.status, 200);
    assert.equal(retry.body.duplicate, true);
    assert.equal(retry.body.created, 1);
    assert.equal(called('recordPayment').length, 0);
    assert.deepEqual(emailsTo(), ['dani@correo.test']);
  });

  test('a tracking key registered for another company is refused before creating anything', async () => {
    await call(payment());
    calls = [];
    const other = await call(newCompanyPayment());
    assert.equal(other.status, 409);
    assert.equal(other.body.error, 'Esa clave de rastreo ya se registró para otra empresa.');
    assert.equal(called('createCompany').length, 0);
  });

  test('recomputes the year once when the paid-until date changed meanwhile', async () => {
    staleOnce = true;
    const result = await call(payment());
    assert.equal(result.status, 200);
    assert.equal(result.body.covers_from, '2027-12-21');
    assert.equal(result.body.covers_until, '2028-12-20');
  });

  test('keeps the payment when an email fails and says so', async () => {
    failOn = 'sendEmail';
    const result = await call(payment());
    assert.equal(result.status, 200);
    assert.equal(result.body.email, 'failed');
    assert.equal(called('recordPayment').length, 1);
  });

  test('does not email fake demo domains', async () => {
    const result = await call(
      newCompanyPayment({ company: { name: 'Demo' }, technicians: [{ email: 'demo@ejemplo.com', full_name: 'Demo' }] }),
    );
    assert.equal(result.body.email, 'not_sent');
    assert.equal(called('sendEmail').length, 0);
  });

  test('validates the payment fields', async () => {
    const error = async (overrides) => (await call(newCompanyPayment(overrides))).body.error;
    assert.equal(await error({ technicians: [{ email: 'no-es-correo' }] }), 'Ingresa un correo válido.');
    assert.equal(await error({ technicians: [{ email: 'nuevo@correo.test', full_name: ' ' }] }), 'Ingresa el nombre completo de nuevo@correo.test.');
    assert.equal(await error({ amount: 0 }), 'Ingresa el monto pagado.');
    assert.equal(await error({ paid_on: '21/12/2026' }), 'Ingresa la fecha del pago.');
    assert.equal(await error({ paid_on: '2026-12-22' }), 'La fecha del pago no puede ser posterior a hoy.');
    assert.equal(
      await error({ technicians: [{ email: 'nuevo@correo.test', full_name: 'Nuevo', phone: '123' }] }),
      'El teléfono debe tener 10 dígitos.',
    );
    assert.equal(await error({ company: { name: 'X', contact_email: 'mal' } }), 'Ingresa un correo de contacto válido.');
  });
});

describe('subscriptions function: adding a technician mid-year', () => {
  test('needs no payment and covers them until the company date', async () => {
    subscriptions[COMPANY] = { paidUntil: '2027-06-30', deactivatedTechnicians: [] };
    const result = await call({
      action: 'add_technician',
      company_id: COMPANY,
      email: 'Dani@Correo.test',
      full_name: 'Dani Nuevo',
      phone: '',
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.covers_until, '2027-06-30');
    assert.equal(result.body.email, 'sent');
    assert.equal(called('recordPayment').length, 0);
    assert.deepEqual(called('createTechnician')[0][1], {
      email: 'dani@correo.test',
      fullName: 'Dani Nuevo',
      phone: null,
      companyId: COMPANY,
    });
    const [, welcome] = called('sendEmail')[0];
    assert.equal(welcome.subject, 'Bienvenido a Nimzo: crea tu contraseña');
    assert.ok(welcome.text.includes('30 de junio de 2027'));
  });

  test('a company without payments, or deactivated for lack of payment, cannot add technicians', async () => {
    const body = { action: 'add_technician', company_id: COMPANY, email: 'dani@correo.test', full_name: 'Dani' };
    const none = await call(body);
    assert.equal(none.status, 409);
    assert.equal(none.body.error, 'Esta empresa no tiene pagos registrados. Registra su primer pago con el técnico.');
    subscriptions[COMPANY] = { paidUntil: '2026-12-10', deactivatedTechnicians: [] };
    const expired = await call(body);
    assert.equal(expired.status, 409);
    assert.equal(expired.body.error, 'La suscripción de esta empresa venció. Registra su pago con el técnico.');
    assert.equal(called('createTechnician').length, 0);
  });

  test('refuses an email that already has an account', async () => {
    subscriptions[COMPANY] = { paidUntil: '2027-06-30', deactivatedTechnicians: [] };
    const same = await call({ action: 'add_technician', company_id: COMPANY, email: 'ana@correo.test', full_name: 'Ana' });
    assert.equal(same.status, 409);
    assert.equal(same.body.error, 'ana@correo.test ya es técnico de esta empresa.');
    const other = await call({ action: 'add_technician', company_id: COMPANY, email: 'otro@correo.test', full_name: 'Otro' });
    assert.equal(other.body.error, 'otro@correo.test es de un técnico de otra empresa.');
  });
});

describe('subscriptions function: resending the email', () => {
  test('sends the payment email again with the date of the company', async () => {
    subscriptions[COMPANY] = { paidUntil: '2027-12-18', deactivatedTechnicians: [] };
    const result = await call({ action: 'resend_email', technician_id: ANA });
    assert.equal(result.status, 200);
    assert.equal(result.body.email, 'sent');
    assert.equal(called('sendEmail')[0][1].to, 'ana@correo.test');
    assert.ok(called('sendEmail')[0][1].text.includes('18 de diciembre de 2027'));
  });

  test('sends the password link to a technician who never signed in', async () => {
    subscriptions[COMPANY] = { paidUntil: '2027-12-18', deactivatedTechnicians: [] };
    accounts.find((a) => a.id === BETO).last_sign_in_at = null;
    const result = await call({ action: 'resend_email', technician_id: BETO });
    assert.equal(result.body.email, 'sent');
    assert.equal(called('sendEmail')[0][1].subject, 'Bienvenido a Nimzo: crea tu contraseña');
  });

  test('a technician whose company has no payments has nothing to resend', async () => {
    const result = await call({ action: 'resend_email', technician_id: ANA });
    assert.equal(result.status, 404);
  });
});
