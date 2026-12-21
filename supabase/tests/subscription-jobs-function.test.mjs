import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createHandler } from '../functions/subscription-jobs/handler.ts';

const SECRET = 'jobs-secret-fake';
const TODAY = '2027-12-21';

let rows;
let billing;
let calls;
let failEmailFor;

function row(id, paidUntil, overrides = {}) {
  return {
    technician_id: id,
    paid_until: paidUntil,
    notice: null,
    deactivated_at: null,
    email: `${id}@correo.test`,
    full_name: `Técnico ${id}`,
    is_active: true,
    ...overrides,
  };
}

function fakeBackend() {
  return {
    async listSubscriptions() {
      return rows.map((r) => ({ ...r }));
    },
    async getBilling() {
      return billing;
    },
    async saveNotice(technicianId, notice) {
      calls.push(['saveNotice', technicianId, notice]);
      rows.find((r) => r.technician_id === technicianId).notice = notice;
    },
    async markDeactivated(technicianId) {
      calls.push(['markDeactivated', technicianId]);
      const r = rows.find((x) => x.technician_id === technicianId);
      r.deactivated_at = 'now';
      r.is_active = false;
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
    rows = [row('a', '2027-12-25')];
    const result = await run();
    assert.equal(result.status, 503);
    assert.equal(calls.length, 0);
  });
});

describe('subscription-jobs function: notices', () => {
  test('sends the notice of each stage once', async () => {
    rows = [
      row('far', '2028-06-01'),
      row('month', '2028-01-10'),
      row('week', '2027-12-25'),
      row('expired', '2027-12-18'),
    ];
    const result = await run();
    assert.deepEqual(result.body, { processed: 4, notices: 3, deactivated: 0, failed: 0 });
    assert.deepEqual(
      calls.filter((c) => c[0] === 'saveNotice').map((c) => [c[1], c[2]]),
      [
        ['month', 'due_30'],
        ['week', 'due_7'],
        ['expired', 'expired'],
      ],
    );
    assert.ok(sent()[0].text.includes('https://wa.me/523312345678?text='));
    assert.ok(sent()[0].text.includes('https://panel.example.test/contratar'));
    calls = [];
    const again = await run();
    assert.deepEqual(again.body, { processed: 4, notices: 0, deactivated: 0, failed: 0 });
    assert.equal(calls.length, 0);
  });

  test('links to a united states whatsapp number with its own country code', async () => {
    billing = { ...billing, whatsapp: '13055551234' };
    rows = [row('week', '2027-12-25')];
    await run();
    assert.ok(sent()[0].text.includes('https://wa.me/13055551234?text='));
  });

  test('skips older notices and sends only the newest one that applies', async () => {
    rows = [row('late', '2027-12-23')];
    await run();
    assert.deepEqual(calls.filter((c) => c[0] === 'saveNotice').map((c) => c[2]), ['due_7']);
  });

  test('deactivates the account after the grace period and tells the technician', async () => {
    rows = [row('gone', '2027-12-13', { notice: 'expired' })];
    const result = await run();
    assert.deepEqual(result.body, { processed: 1, notices: 1, deactivated: 1, failed: 0 });
    assert.deepEqual(calls.map((c) => c[0]), ['markDeactivated', 'sendEmail', 'saveNotice']);
    assert.equal(sent()[0].subject, 'Tu cuenta de Nimzo se desactivó');
  });

  test('never touches an account an admin deactivated by hand', async () => {
    rows = [row('manual', '2027-12-13', { is_active: false })];
    const result = await run();
    assert.deepEqual(result.body, { processed: 1, notices: 0, deactivated: 0, failed: 0 });
    assert.equal(calls.length, 0);
  });

  test('a failed email is retried the next day', async () => {
    rows = [row('week', '2027-12-25')];
    failEmailFor = 'week@correo.test';
    const result = await run();
    assert.deepEqual(result.body, { processed: 1, notices: 0, deactivated: 0, failed: 1 });
    assert.equal(calls.filter((c) => c[0] === 'saveNotice').length, 0);
  });

  test('a deactivation whose email failed is not repeated, only the email', async () => {
    rows = [row('gone', '2027-12-13')];
    failEmailFor = 'gone@correo.test';
    await run();
    failEmailFor = null;
    calls = [];
    const result = await run();
    assert.deepEqual(result.body, { processed: 1, notices: 1, deactivated: 0, failed: 0 });
    assert.deepEqual(calls.map((c) => c[0]), ['sendEmail', 'saveNotice']);
  });

  test('fake demo domains get the notice saved without an email', async () => {
    rows = [row('demo', '2027-12-25', { email: 'demo@ejemplo.com' })];
    const result = await run();
    assert.equal(result.body.notices, 1);
    assert.equal(sent().length, 0);
  });
});
