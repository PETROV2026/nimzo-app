import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createHandler, reportEmailEnabled } from '../functions/send-report-email/handler.ts';

const TECH = '00000000-0000-0000-0000-0000000000e1';
const OTHER_TECH = '00000000-0000-0000-0000-0000000000e2';
const ADMIN = '00000000-0000-0000-0000-0000000000e3';
const REPORT = '11111111-1111-4111-8111-111111111111';

const tokens = {
  'tech-token': { id: TECH, aal: 'aal1' },
  'other-token': { id: OTHER_TECH, aal: 'aal1' },
  'admin-aal1': { id: ADMIN, aal: 'aal1' },
  'admin-aal2': { id: ADMIN, aal: 'aal2' },
};

let profiles;
let claim;
let pdf;
let sendResult;
let sendThrows;
let reportThrows;
let calls;

const report = {
  id: REPORT,
  folio: 42,
  technicianId: TECH,
  formName: 'Rociadores',
  formSubtitle: 'Semanal',
  signedAt: '2026-12-01T16:00:00Z',
  snapshot: {
    client: { name: 'Cliente (demo)', contact_email: 'cliente@cliente.test' },
    branch: { name: 'Sucursal Norte', contact_email: 'sucursal@cliente.test' },
  },
  technician: { name: 'Técnico Ejemplo', email: 'tecnico@nimzo.test', phone: null },
};

function fakeBackend() {
  return {
    async getCaller(token) {
      return tokens[token] ?? null;
    },
    async getProfile(userId) {
      return profiles[userId] ?? null;
    },
    async getReport(reportId) {
      if (reportThrows) throw new Error('database down');
      return reportId === REPORT ? report : null;
    },
    async claimDelivery(reportId, resend) {
      calls.push(['claim', reportId, resend]);
      return claim;
    },
    async finishDelivery(reportId, attempt, result) {
      calls.push(['finish', reportId, attempt, result]);
    },
    async renderPdf(target) {
      calls.push(['renderPdf', target.id]);
      return pdf;
    },
    async sendEmail(email) {
      calls.push(['send', email]);
      if (sendThrows) throw new Error('network down');
      return sendResult;
    },
  };
}

const settings = { fromAddress: 'reportes@nimzo.test', copyAddress: 'copias@nimzo.test' };

async function call(body, { token = 'tech-token', method = 'POST', options = settings } = {}) {
  const handle = createHandler(fakeBackend(), options);
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await handle(
    new Request('https://example.supabase.co/functions/v1/send-report-email', {
      method,
      headers,
      body: method === 'POST' ? JSON.stringify(body) : undefined,
    }),
  );
  return { status: response.status, body: response.status === 204 ? null : await response.json() };
}

const sent = () => calls.filter(([name]) => name === 'send').map(([, email]) => email);
const finished = () => calls.filter(([name]) => name === 'finish').map(([, ...rest]) => rest);

beforeEach(() => {
  profiles = {
    [TECH]: { role: 'technician', is_active: true },
    [OTHER_TECH]: { role: 'technician', is_active: true },
    [ADMIN]: { role: 'admin', is_active: true },
  };
  claim = { outcome: 'claimed', attempt: 1 };
  pdf = 'UERGLWJ5dGVz';
  sendResult = { ok: true, id: 'resend-id-1' };
  sendThrows = false;
  reportThrows = false;
  calls = [];
});

describe('send-report-email', () => {
  test('only accepts POST', async () => {
    assert.equal((await call(null, { method: 'GET' })).status, 405);
  });

  test('needs a signed-in caller', async () => {
    assert.equal((await call({ report_id: REPORT }, { token: null })).status, 401);
    assert.equal((await call({ report_id: REPORT }, { token: 'expired' })).status, 401);
  });

  test('needs a report id', async () => {
    assert.equal((await call({ report_id: 'nope' })).status, 400);
    assert.equal((await call({})).status, 400);
  });

  test('an unknown report is not found', async () => {
    assert.equal((await call({ report_id: '22222222-2222-4222-8222-222222222222' })).status, 404);
  });

  test("a technician cannot send another technician's report", async () => {
    assert.equal((await call({ report_id: REPORT }, { token: 'other-token' })).status, 404);
    assert.deepEqual(calls, []);
  });

  test('an inactive technician cannot send', async () => {
    profiles[TECH].is_active = false;
    assert.equal((await call({ report_id: REPORT })).status, 403);
    assert.deepEqual(calls, []);
  });

  test('an administrator needs the second factor', async () => {
    assert.equal((await call({ report_id: REPORT }, { token: 'admin-aal1' })).status, 403);
    const result = await call({ report_id: REPORT }, { token: 'admin-aal2' });
    assert.equal(result.status, 200);
    assert.equal(sent().length, 1);
  });

  test('without a sending address nothing is claimed', async () => {
    const result = await call({ report_id: REPORT }, { options: { fromAddress: null, copyAddress: null } });
    assert.equal(result.status, 503);
    assert.deepEqual(calls, []);
  });

  test('the owner sends the report to the branch with copies and the PDF attached', async () => {
    const result = await call({ report_id: REPORT });
    assert.deepEqual(result, { status: 200, body: { status: 'sent' } });

    const [email] = sent();
    assert.equal(email.from, '"Técnico Ejemplo vía Nimzo" <reportes@nimzo.test>');
    assert.deepEqual(email.to, ['sucursal@cliente.test']);
    assert.deepEqual(email.cc, ['copias@nimzo.test']);
    assert.equal(email.replyTo, 'tecnico@nimzo.test');
    assert.equal(email.subject, 'Reporte de servicio 000042 · Rociadores · Semanal · Sucursal Norte');
    assert.deepEqual(email.attachment, {
      filename: 'Reporte de servicio 000042 - Rociadores (Semanal) - Cliente (demo).pdf',
      content: 'UERGLWJ5dGVz',
    });
    assert.equal(email.idempotencyKey, `report-email/${REPORT}/1`);
    assert.ok(email.html.includes('Sucursal Norte'));
    assert.ok(email.text.includes('000042'));

    assert.deepEqual(finished(), [
      [
        REPORT,
        1,
        {
          recipients: ['sucursal@cliente.test'],
          copies: ['copias@nimzo.test'],
          messageId: 'resend-id-1',
          error: null,
        },
      ],
    ]);
  });

  test('a normal call never forces a resend', async () => {
    await call({ report_id: REPORT });
    assert.deepEqual(calls[0], ['claim', REPORT, false]);
  });

  test('an administrator can resend a report that was already emailed', async () => {
    const result = await call({ report_id: REPORT, resend: true }, { token: 'admin-aal2' });
    assert.equal(result.status, 200);
    assert.deepEqual(calls[0], ['claim', REPORT, true]);
    assert.equal(sent().length, 1);
  });

  test('a technician cannot force a resend', async () => {
    const result = await call({ report_id: REPORT, resend: true });
    assert.equal(result.status, 403);
    assert.deepEqual(calls, []);
  });

  test('each attempt uses its own idempotency key', async () => {
    claim = { outcome: 'claimed', attempt: 3 };
    await call({ report_id: REPORT });
    assert.equal(sent()[0].idempotencyKey, `report-email/${REPORT}/3`);
  });

  test('a report already emailed is not sent again', async () => {
    claim = { outcome: 'sent', attempt: 1 };
    assert.deepEqual(await call({ report_id: REPORT }), { status: 200, body: { status: 'sent' } });
    assert.deepEqual(sent(), []);
    assert.deepEqual(finished(), []);
  });

  test('a report being emailed right now is not sent twice', async () => {
    claim = { outcome: 'busy', attempt: 1 };
    const result = await call({ report_id: REPORT });
    assert.equal(result.status, 409);
    assert.equal(result.body.status, 'sending');
    assert.match(result.body.error, /se está enviando/);
    assert.deepEqual(sent(), []);
  });

  test('without a PDF the attempt fails and nothing is emailed', async () => {
    pdf = null;
    const result = await call({ report_id: REPORT });
    assert.equal(result.status, 503);
    assert.equal(result.body.status, 'failed');
    assert.deepEqual(sent(), []);
    const [[, attempt, outcome]] = finished();
    assert.equal(attempt, 1);
    assert.equal(outcome.messageId, null);
    assert.match(outcome.error, /PDF/);
  });

  test('a provider error is recorded so the email can be retried', async () => {
    sendResult = { ok: false, error: 'Resend 403 validation_error: The domain is not verified.' };
    const result = await call({ report_id: REPORT });
    assert.equal(result.status, 502);
    assert.equal(result.body.status, 'failed');
    assert.equal(finished()[0][2].error, 'Resend 403 validation_error: The domain is not verified.');
  });

  test('an unexpected error still closes the attempt', async () => {
    sendThrows = true;
    const result = await call({ report_id: REPORT });
    assert.equal(result.status, 500);
    assert.match(finished()[0][2].error, /network down/);
  });

  test('a database error before the claim answers with an error and claims nothing', async () => {
    reportThrows = true;
    const result = await call({ report_id: REPORT });
    assert.equal(result.status, 500);
    assert.deepEqual(calls, []);
  });

  test('with sending paused the attempt is recorded and nobody is emailed', async () => {
    const result = await call({ report_id: REPORT }, { options: { ...settings, enabled: false } });
    assert.equal(result.status, 503);
    assert.equal(result.body.status, 'paused');
    assert.match(result.body.error, /en pausa/);
    assert.deepEqual(sent(), []);
    const [[, attempt, outcome]] = finished();
    assert.equal(attempt, 1);
    assert.equal(outcome.messageId, null);
    assert.deepEqual(outcome.recipients, ['sucursal@cliente.test']);
    assert.match(outcome.error, /paused/);
  });

  test('with sending paused a missing PDF is still reported', async () => {
    pdf = null;
    const result = await call({ report_id: REPORT }, { options: { ...settings, enabled: false } });
    assert.equal(result.status, 503);
    assert.match(finished()[0][2].error, /PDF/);
  });

  test('with nobody to send to the attempt fails', async () => {
    const originalSnapshot = report.snapshot;
    report.snapshot = { client: { name: 'Sin correo' }, branch: { name: 'Sucursal' } };
    try {
      const result = await call({ report_id: REPORT }, { options: { fromAddress: 'reportes@nimzo.test', copyAddress: null } });
      assert.equal(result.status, 422);
      assert.deepEqual(sent(), []);
      assert.ok(finished()[0][2].error);
    } finally {
      report.snapshot = originalSnapshot;
    }
  });
});

test('emails are sent unless REPORT_EMAIL_ENABLED turns them off', () => {
  assert.equal(reportEmailEnabled(undefined), true);
  assert.equal(reportEmailEnabled(''), true);
  assert.equal(reportEmailEnabled('true'), true);
  for (const value of ['false', 'FALSE', ' 0 ', 'off', 'no']) assert.equal(reportEmailEnabled(value), false);
});
