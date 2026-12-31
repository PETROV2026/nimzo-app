import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createHandler } from '../functions/subscription-jobs/handler.ts';

const SECRET = 'jobs-secret-fake';
const TODAY = '2027-12-21';

let rows;
let billing;
let calls;
let failEmailFor;

function person(id, overrides = {}) {
  return { id, email: `${id}@correo.test`, full_name: `Técnico ${id}`, is_active: true, ...overrides };
}

function company(id, paidUntil, overrides = {}) {
  return {
    company_id: id,
    company_name: `Empresa ${id}`,
    contact_email: `${id}@empresa.test`,
    price: null,
    paid_until: paidUntil,
    notice: null,
    deactivated_at: null,
    deactivated_technicians: [],
    technicians: [person(`${id}-1`)],
    ...overrides,
  };
}

function fakeBackend() {
  return {
    async listSubscriptions() {
      return rows.map((r) => ({ ...r, technicians: r.technicians.map((t) => ({ ...t })) }));
    },
    async getBilling() {
      return billing;
    },
    async saveNotice(companyId, notice) {
      calls.push(['saveNotice', companyId, notice]);
      rows.find((r) => r.company_id === companyId).notice = notice;
    },
    async markDeactivated(companyId, technicianIds) {
      calls.push(['markDeactivated', companyId, technicianIds]);
      const r = rows.find((x) => x.company_id === companyId);
      r.deactivated_at = 'now';
      r.deactivated_technicians = technicianIds;
      for (const t of r.technicians) if (technicianIds.includes(t.id)) t.is_active = false;
    },
    async sendEmail(email) {
      if (email.to === failEmailFor) throw new Error('resend failed');
      calls.push(['sendEmail', email]);
    },
    today() {
      return TODAY;
    },
  };
}

async function run({ token = SECRET, method = 'POST' } = {}) {
  const handle = createHandler(fakeBackend(), {
    jobSecret: SECRET,
    panelUrl: 'https://panel.example.test',
    fromAddress: 'Nimzo <cuentas@nimzo.test>',
  });
  const response = await handle(
    new Request('https://example.supabase.co/functions/v1/subscription-jobs', {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );
  return { status: response.status, body: await response.json() };
}

const sent = () => calls.filter((c) => c[0] === 'sendEmail').map((c) => c[1]);
const recipients = () => sent().map((email) => email.to).sort();
const notices = () => calls.filter((c) => c[0] === 'saveNotice').map((c) => [c[1], c[2]]);

beforeEach(() => {
  calls = [];
  failEmailFor = null;
  billing = {
    price: 3500,
    bank: 'Banco Ficticio',
    beneficiary: 'Empresa de Prueba',
    clabe: '032180000118359719',
    whatsapp: '523312345678',
  };
  rows = [];
});

describe('subscription-jobs function: who can run it', () => {
  test('only POST with the job secret', async () => {
    assert.equal((await run({ token: null })).status, 401);
    assert.equal((await run({ token: 'other' })).status, 401);
    assert.equal((await run({ method: 'GET' })).status, 405);
    assert.equal((await run()).status, 200);
  });

  test('does nothing while the bank data is not configured', async () => {
    billing = { ...billing, clabe: '' };
    rows = [company('a', '2027-12-25')];
    const result = await run();
    assert.equal(result.status, 503);
    assert.equal(calls.length, 0);
  });
});

describe('subscription-jobs function: notices', () => {
  test('sends the notice of each stage once per company', async () => {
    rows = [
      company('far', '2028-06-01'),
      company('month', '2028-01-10'),
      company('week', '2027-12-25'),
      company('expired', '2027-12-18'),
    ];
    const result = await run();
    assert.deepEqual(result.body, { processed: 4, notices: 3, deactivated: 0, failed: 0 });
    assert.deepEqual(notices(), [
      ['month', 'due_30'],
      ['week', 'due_7'],
      ['expired', 'expired'],
    ]);
    assert.ok(sent()[0].text.includes('https://wa.me/523312345678?text='));
    assert.ok(sent()[0].text.includes('https://panel.example.test/contratar'));
    calls = [];
    const again = await run();
    assert.deepEqual(again.body, { processed: 4, notices: 0, deactivated: 0, failed: 0 });
    assert.equal(calls.length, 0);
  });

  test('goes to the company contact and to every active technician, not to inactive ones', async () => {
    rows = [
      company('team', '2027-12-25', {
        technicians: [person('ana'), person('beto'), person('carla', { is_active: false })],
      }),
    ];
    await run();
    assert.deepEqual(recipients(), ['ana@correo.test', 'beto@correo.test', 'team@empresa.test']);
    const ana = sent().find((email) => email.to === 'ana@correo.test');
    assert.ok(ana.text.includes('Hola, Técnico ana:'));
    assert.ok(ana.text.includes('Empresa team'));
    assert.equal(ana.idempotencyKey, 'notice/team/2027-12-25/due_7/ana@correo.test');
  });

  test('a contact who is also a technician gets one email', async () => {
    rows = [company('solo', '2027-12-25', { contact_email: 'Solo-1@correo.test' })];
    await run();
    assert.deepEqual(recipients(), ['solo-1@correo.test']);
  });

  test('shows the price of the company, or the base price when it has none', async () => {
    rows = [company('custom', '2027-12-25', { price: 9000 }), company('base', '2027-12-25')];
    await run();
    const custom = sent().find((email) => email.to === 'custom@empresa.test');
    const base = sent().find((email) => email.to === 'base@empresa.test');
    assert.ok(custom.text.includes('$9,000.00'));
    assert.ok(!custom.text.includes('$3,500.00'));
    assert.ok(base.text.includes('$3,500.00'));
  });

  test('links to a united states whatsapp number with its own country code', async () => {
    billing = { ...billing, whatsapp: '13055551234' };
    rows = [company('week', '2027-12-25')];
    await run();
    assert.ok(sent()[0].text.includes('https://wa.me/13055551234?text='));
  });

  test('skips older notices and sends only the newest one that applies', async () => {
    rows = [company('late', '2027-12-23')];
    await run();
    assert.deepEqual(notices(), [['late', 'due_7']]);
  });

  test('deactivates every active technician of the company after the grace period, and nobody else', async () => {
    rows = [
      company('gone', '2027-12-13', {
        notice: 'expired',
        technicians: [person('ana'), person('beto'), person('manual', { is_active: false })],
      }),
      company('fine', '2028-06-01', { technicians: [person('dani')] }),
    ];
    const result = await run();
    assert.deepEqual(result.body, { processed: 2, notices: 1, deactivated: 2, failed: 0 });
    assert.deepEqual(
      calls.filter((c) => c[0] === 'markDeactivated'),
      [['markDeactivated', 'gone', ['ana', 'beto']]],
    );
    assert.deepEqual(recipients(), ['ana@correo.test', 'beto@correo.test', 'gone@empresa.test']);
    assert.equal(sent()[0].subject, 'Las cuentas de Nimzo de Empresa gone se desactivaron');
    assert.deepEqual(notices(), [['gone', 'deactivated']]);
  });

  test('never touches a company whose technicians an admin deactivated by hand', async () => {
    rows = [company('manual', '2027-12-13', { technicians: [person('m', { is_active: false })] })];
    const result = await run();
    assert.deepEqual(result.body, { processed: 1, notices: 0, deactivated: 0, failed: 0 });
    assert.equal(calls.length, 0);
  });

  test('a failed email is retried the next day', async () => {
    rows = [company('week', '2027-12-25')];
    failEmailFor = 'week-1@correo.test';
    const result = await run();
    assert.deepEqual(result.body, { processed: 1, notices: 0, deactivated: 0, failed: 1 });
    assert.equal(notices().length, 0);
  });

  test('a deactivation whose email failed is not repeated, only the emails', async () => {
    rows = [company('gone', '2027-12-13')];
    failEmailFor = 'gone-1@correo.test';
    await run();
    failEmailFor = null;
    calls = [];
    const result = await run();
    assert.deepEqual(result.body, { processed: 1, notices: 1, deactivated: 0, failed: 0 });
    assert.deepEqual(calls.map((c) => c[0]), ['sendEmail', 'sendEmail', 'saveNotice']);
    assert.deepEqual(recipients(), ['gone-1@correo.test', 'gone@empresa.test']);
  });

  test('fake demo domains get the notice saved without an email', async () => {
    rows = [
      company('demo', '2027-12-25', {
        contact_email: null,
        technicians: [person('demo', { email: 'demo@ejemplo.com' })],
      }),
    ];
    const result = await run();
    assert.equal(result.body.notices, 1);
    assert.equal(sent().length, 0);
  });
});
