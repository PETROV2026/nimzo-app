import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, describe, test } from 'node:test';

import { createTechnicianCatalog, createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000000ad';
const TECH_A = '00000000-0000-0000-0000-0000000000bd';
const TECH_B = '00000000-0000-0000-0000-0000000000cd';

let db;
let formId;
let reportA;
let reportB;
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);
const asTechA = (sql, params) => runAs(db, 'authenticated', TECH_A, sql, params);
const asTechB = (sql, params) => runAs(db, 'authenticated', TECH_B, sql, params);
const asService = (sql, params) => runAs(db, 'service_role', null, sql, params);

async function sendReport(technicianId, snapshot = {}) {
  const catalog = await createTechnicianCatalog(db, technicianId, { prefix: randomUUID().slice(0, 4) });
  const id = randomUUID();
  const result = await runAs(
    db,
    'authenticated',
    technicianId,
    `insert into public.reports (id, technician_id, client_id, branch_id, service_form_id, form_code,
       form_version, answers, snapshot, supervisor_name, supervisor_signature_path,
       technician_signature_path, started_at, signed_at)
     values ($1, $2, $3, $4, $5, 'diesel_pump_monthly', 1, '{}', $8, 'Supervisor Ejemplo',
       $6, $7, '2026-12-01T15:00:00Z', '2026-12-01T16:00:00Z')`,
    [
      id,
      technicianId,
      catalog.client,
      catalog.branch,
      formId,
      `${technicianId}/${id}/supervisor.png`,
      `${technicianId}/${id}/technician.png`,
      snapshot,
    ],
  );
  assert.ok(result.ok, result.error);
  return id;
}

const claim = (reportId, resend = false) =>
  asService('select outcome, attempt from public.claim_report_delivery($1, $2)', [reportId, resend]);

const finish = (reportId, attempt, failure = null) =>
  asService(
    `select public.finish_report_delivery($1, $2, $3, $4, $5, $6)`,
    [
      reportId,
      attempt,
      ['sucursal@ejemplo.com'],
      ['copia@ejemplo.com', 'tecnico@ejemplo.com'],
      failure ? null : 'resend-message-id',
      failure,
    ],
  );

const delivery = async (reportId) =>
  (await db.query('select * from public.report_deliveries where report_id = $1', [reportId])).rows[0];

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Entregas', role: 'admin' });
  await createUser(db, TECH_A, { fullName: 'Tecnico A' });
  await createUser(db, TECH_B, { fullName: 'Tecnico B' });
  formId = (await db.query(`select id from public.service_forms where code = 'diesel_pump_monthly'`)).rows[0].id;
  reportA = await sendReport(TECH_A);
  reportB = await sendReport(TECH_B);
});

describe('report deliveries', () => {
  test('the first claim starts attempt 1', async () => {
    const result = await claim(reportA);
    assert.ok(result.ok, result.error);
    assert.deepEqual(result.rows, [{ outcome: 'claimed', attempt: 1 }]);
    const row = await delivery(reportA);
    assert.equal(row.status, 'sending');
    assert.equal(row.attempts, 1);
  });

  test('a second claim while the first one is sending is busy', async () => {
    const result = await claim(reportA);
    assert.deepEqual(result.rows, [{ outcome: 'busy', attempt: 1 }]);
  });

  test('a failed attempt keeps the error and can be claimed again', async () => {
    assert.ok((await finish(reportA, 1, 'Resend no respondió.')).ok);
    let row = await delivery(reportA);
    assert.equal(row.status, 'failed');
    assert.equal(row.last_error, 'Resend no respondió.');
    assert.equal(row.sent_at, null);

    const result = await claim(reportA);
    assert.deepEqual(result.rows, [{ outcome: 'claimed', attempt: 2 }]);
    row = await delivery(reportA);
    assert.equal(row.status, 'sending');
    assert.equal(row.last_error, null);
  });

  test('a finished attempt that is not the current one changes nothing', async () => {
    assert.ok((await finish(reportA, 1)).ok);
    const row = await delivery(reportA);
    assert.equal(row.status, 'sending');
    assert.equal(row.attempts, 2);
  });

  test('a sent delivery keeps its recipients and is never sent again', async () => {
    assert.ok((await finish(reportA, 2)).ok);
    const row = await delivery(reportA);
    assert.equal(row.status, 'sent');
    assert.deepEqual(row.recipients, ['sucursal@ejemplo.com']);
    assert.deepEqual(row.copies, ['copia@ejemplo.com', 'tecnico@ejemplo.com']);
    assert.equal(row.message_id, 'resend-message-id');
    assert.ok(row.sent_at);

    const result = await claim(reportA);
    assert.deepEqual(result.rows, [{ outcome: 'sent', attempt: 2 }]);
  });

  test('a resend claims a new attempt for a report that was already emailed', async () => {
    assert.deepEqual((await claim(reportA, true)).rows, [{ outcome: 'claimed', attempt: 3 }]);
    const row = await delivery(reportA);
    assert.equal(row.status, 'sending');
    assert.ok(row.sent_at, 'the previous send time stays until the new attempt finishes');
    assert.deepEqual((await claim(reportA, true)).rows, [{ outcome: 'busy', attempt: 3 }]);
    assert.ok((await finish(reportA, 3)).ok);
    assert.equal((await delivery(reportA)).status, 'sent');
  });

  test('a failed resend keeps the time of the email that did go out', async () => {
    const before = (await delivery(reportA)).sent_at;
    assert.deepEqual((await claim(reportA, true)).rows, [{ outcome: 'claimed', attempt: 4 }]);
    assert.ok((await finish(reportA, 4, 'Resend no respondió.')).ok);
    const row = await delivery(reportA);
    assert.equal(row.status, 'failed');
    assert.deepEqual(row.sent_at, before);
  });

  test('the report files bucket accepts the report PDF', async () => {
    const bucket = (
      await db.query(`select allowed_mime_types, file_size_limit from storage.buckets where id = 'report-files'`)
    ).rows[0];
    assert.ok(bucket.allowed_mime_types.includes('application/pdf'));
    assert.ok(bucket.allowed_mime_types.includes('image/jpeg'));
    assert.equal(Number(bucket.file_size_limit), 26214400);
  });

  test('an attempt that stopped answering can be claimed again after two minutes', async () => {
    assert.deepEqual((await claim(reportB)).rows, [{ outcome: 'claimed', attempt: 1 }]);
    await db.query(
      `update public.report_deliveries set last_attempt_at = now() - interval '3 minutes' where report_id = $1`,
      [reportB],
    );
    assert.deepEqual((await claim(reportB)).rows, [{ outcome: 'claimed', attempt: 2 }]);
  });

  test('a delivery needs an existing report', async () => {
    const result = await claim(randomUUID());
    assert.equal(result.ok, false);
  });

  test('technicians see only the deliveries of their own reports', async () => {
    const own = await asTechA('select report_id from public.report_deliveries');
    assert.ok(own.ok, own.error);
    assert.deepEqual(own.rows.map((row) => row.report_id), [reportA]);
    const other = await asTechB('select report_id from public.report_deliveries');
    assert.deepEqual(other.rows.map((row) => row.report_id), [reportB]);
  });

  test('administrators see every delivery', async () => {
    const result = await asAdmin('select report_id from public.report_deliveries order by report_id');
    assert.ok(result.ok, result.error);
    assert.equal(result.rows.length, 2);
  });

  test('nobody but the service role writes deliveries', async () => {
    for (const as of [asTechA, asAdmin]) {
      const insert = await as(
        `insert into public.report_deliveries (report_id, status) values ($1, 'sent')`,
        [reportB],
      );
      assert.equal(insert.ok, false);
      const update = await as(`update public.report_deliveries set status = 'sent'`);
      assert.ok(!update.ok || update.affected === 0);
      const remove = await as('delete from public.report_deliveries');
      assert.ok(!remove.ok || remove.affected === 0);
    }
    assert.equal((await delivery(reportB)).status, 'sending');
  });

  test('a demo report can still be removed after it was emailed', async () => {
    const demo = await sendReport(TECH_A, { demo: true });
    assert.deepEqual((await claim(demo)).rows, [{ outcome: 'claimed', attempt: 1 }]);
    await db.query('delete from public.reports where id = $1', [demo]);
    assert.equal(await delivery(demo), undefined);
  });

  test('a real report keeps its delivery because it can never be deleted', async () => {
    const result = await asService('delete from public.reports where id = $1', [reportA]);
    assert.equal(result.ok, false);
    assert.ok(await delivery(reportA));
  });

  test('only the service role can claim and finish deliveries', async () => {
    for (const as of [asTechA, asAdmin]) {
      const claimed = await as('select * from public.claim_report_delivery($1, false)', [reportB]);
      assert.equal(claimed.ok, false);
      const finished = await as(
        `select public.finish_report_delivery($1, 1, '{}', '{}', null, null)`,
        [reportB],
      );
      assert.equal(finished.ok, false);
    }
    const anon = await runAs(db, 'anon', null, 'select * from public.claim_report_delivery($1, true)', [reportB]);
    assert.equal(anon.ok, false);
  });
});
