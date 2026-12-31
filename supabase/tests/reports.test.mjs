import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, describe, test } from 'node:test';

import { createTechnicianCatalog, createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000000aa';
const TECH_A = '00000000-0000-0000-0000-0000000000ba';
const TECH_B = '00000000-0000-0000-0000-0000000000ca';

let db;
let catalogA;
let catalogB;
let dieselPumpMonthlyForm;
let sprinklersWeeklyForm;
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);
const asTechA = (sql, params) => runAs(db, 'authenticated', TECH_A, sql, params);
const asTechB = (sql, params) => runAs(db, 'authenticated', TECH_B, sql, params);

const COLUMNS = [
  'id',
  'technician_id',
  'client_id',
  'branch_id',
  'system_id',
  'service_form_id',
  'form_code',
  'form_version',
  'answers',
  'snapshot',
  'supervisor_name',
  'supervisor_signature_path',
  'technician_signature_path',
  'started_at',
  'signed_at',
];

function reportRow(technicianId, catalog, overrides = {}) {
  const id = overrides.id ?? randomUUID();
  return {
    id,
    technician_id: technicianId,
    client_id: catalog.client,
    branch_id: catalog.branch,
    system_id: catalog.system,
    service_form_id: dieselPumpMonthlyForm,
    form_code: 'diesel_pump_monthly',
    form_version: 1,
    answers: { vta: 'VTA-1' },
    snapshot: { client: { name: 'Cliente (demo)' }, branch: { name: 'Sucursal (demo)' } },
    supervisor_name: 'Supervisor Ejemplo',
    supervisor_signature_path: `${technicianId}/${id}/supervisor.png`,
    technician_signature_path: `${technicianId}/${id}/technician.png`,
    started_at: '2026-10-26T15:00:00Z',
    signed_at: '2026-10-26T16:00:00Z',
    ...overrides,
  };
}

function insertReport(as, row) {
  const values = COLUMNS.map((column) => row[column]);
  const placeholders = COLUMNS.map((_, index) => `$${index + 1}`).join(', ');
  return as(
    `insert into public.reports (${COLUMNS.join(', ')}) values (${placeholders}) returning folio, sent_at`,
    values,
  );
}

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Reportes', role: 'admin' });
  await createUser(db, TECH_A, { fullName: 'Tecnico A' });
  await createUser(db, TECH_B, { fullName: 'Tecnico B' });
  catalogA = await createTechnicianCatalog(db, TECH_A, { prefix: 'A' });
  catalogB = await createTechnicianCatalog(db, TECH_B, { prefix: 'B' });
  const forms = (await db.query(`select code, id from public.service_forms where code in ('diesel_pump_monthly', 'sprinklers_weekly')`))
    .rows;
  dieselPumpMonthlyForm = forms.find((form) => form.code === 'diesel_pump_monthly').id;
  sprinklersWeeklyForm = forms.find((form) => form.code === 'sprinklers_weekly').id;
});

describe('reports', () => {
  let firstReport;

  test('a technician sends a report and gets a folio', async () => {
    firstReport = reportRow(TECH_A, catalogA);
    const first = await insertReport(asTechA, firstReport);
    assert.ok(first.ok, first.error);
    assert.ok(first.rows[0].folio > 0);
    assert.ok(first.rows[0].sent_at);

    const second = await insertReport(asTechA, reportRow(TECH_A, catalogA));
    assert.ok(second.ok, second.error);
    assert.ok(Number(second.rows[0].folio) > Number(first.rows[0].folio));
  });

  test('retrying the same report does not duplicate it', async () => {
    const retry = await insertReport(asTechA, firstReport);
    assert.match(retry.error, /duplicate key/);
    const { rows } = await db.query('select count(*)::int as count from public.reports where id = $1', [
      firstReport.id,
    ]);
    assert.equal(rows[0].count, 1);
  });

  test('technicians only see their own reports', async () => {
    assert.equal((await asTechB('select id from public.reports')).rows.length, 0);
    assert.equal((await asTechA('select id from public.reports')).rows.length, 2);
    assert.equal((await asAdmin('select id from public.reports')).rows.length, 2);
  });

  test('report references must belong to the company of the technician', async () => {
    const foreignBranch = await insertReport(
      asTechA,
      reportRow(TECH_A, { ...catalogA, branch: catalogB.branch, system: null }),
    );
    assert.match(foreignBranch.error, /must belong to the company of the technician/);

    const otherBranch = (
      await db.query(`insert into public.branches (client_id, name) values ($1, 'Otra A') returning id`, [
        catalogA.client,
      ])
    ).rows[0].id;
    const systemFromAnotherBranch = await insertReport(asTechA, reportRow(TECH_A, { ...catalogA, branch: otherBranch }));
    assert.match(systemFromAnotherBranch.error, /system must belong to the branch/);

    const wrongCode = await insertReport(asTechA, reportRow(TECH_A, catalogA, { service_form_id: sprinklersWeeklyForm }));
    assert.match(wrongCode.error, /form_code must match/);

    const foreignPackage = (
      await db.query(`insert into public.service_packages (branch_id, frequency) values ($1, 'weekly') returning id`, [
        catalogB.branch,
      ])
    ).rows[0].id;
    const row = reportRow(TECH_A, catalogA);
    const withForeignPackage = await asTechA(
      `insert into public.reports (${COLUMNS.join(', ')}, service_package_id)
       values (${COLUMNS.map((_, index) => `$${index + 1}`).join(', ')}, $${COLUMNS.length + 1})`,
      [...COLUMNS.map((column) => row[column]), foreignPackage],
    );
    assert.match(withForeignPackage.error, /service package must belong to the branch/);
  });

  test('a report of a package visit is accepted with a package of its own branch', async () => {
    const ownPackage = (
      await db.query(`insert into public.service_packages (branch_id, frequency) values ($1, 'quarterly') returning id`, [
        catalogA.branch,
      ])
    ).rows[0].id;
    const row = reportRow(TECH_A, catalogA);
    const result = await asTechA(
      `insert into public.reports (${COLUMNS.join(', ')}, service_package_id)
       values (${COLUMNS.map((_, index) => `$${index + 1}`).join(', ')}, $${COLUMNS.length + 1})
       returning folio, service_package_id`,
      [...COLUMNS.map((column) => row[column]), ownPackage],
    );
    assert.ok(result.ok, result.error);
    assert.equal(result.rows[0].service_package_id, ownPackage);
    assert.ok(result.rows[0].folio > 0);
  });

  test('reports are sent by their own technician only', async () => {
    const forSomeoneElse = await insertReport(asTechA, reportRow(TECH_B, catalogB));
    assert.match(forSomeoneElse.error, /row-level security/);
    const byAdmin = await insertReport(asAdmin, reportRow(TECH_A, catalogA));
    assert.match(byAdmin.error, /row-level security/);
  });

  test("signatures must live in the report's folder", async () => {
    const id = randomUUID();
    const otherReport = await insertReport(
      asTechA,
      reportRow(TECH_A, catalogA, { id, supervisor_signature_path: `${TECH_A}/${randomUUID()}/supervisor.png` }),
    );
    assert.match(otherReport.error, /folder of the report/);
    const otherTechnician = await insertReport(
      asTechA,
      reportRow(TECH_A, catalogA, { id, technician_signature_path: `${TECH_B}/${id}/technician.png` }),
    );
    assert.match(otherTechnician.error, /folder of the report/);
  });

  test('sent reports cannot change, even for the service role', async () => {
    const update = await asTechA(`update public.reports set supervisor_name = 'Otro' where id = $1`, [firstReport.id]);
    assert.equal(update.affected ?? 0, 0);
    const remove = await asTechA('delete from public.reports where id = $1', [firstReport.id]);
    assert.equal(remove.affected ?? 0, 0);
    const adminUpdate = await asAdmin(`update public.reports set supervisor_name = 'Otro' where id = $1`, [
      firstReport.id,
    ]);
    assert.equal(adminUpdate.affected ?? 0, 0);
    await assert.rejects(
      db.query(`update public.reports set answers = '{}' where id = $1`, [firstReport.id]),
      /Sent reports cannot be changed/,
    );
  });

  test('the app cannot backdate a report', async () => {
    const row = reportRow(TECH_A, catalogA);
    const values = [...COLUMNS.map((column) => row[column]), '2026-01-15T10:00:00Z'];
    const result = await asTechA(
      `insert into public.reports (${COLUMNS.join(', ')}, sent_at)
       values (${COLUMNS.map((_, index) => `$${index + 1}`).join(', ')}, $${COLUMNS.length + 1})
       returning sent_at`,
      values,
    );
    assert.ok(result.ok, result.error);
    assert.ok(new Date(result.rows[0].sent_at) > new Date('2026-02-01T00:00:00Z'));
  });

  test('server scripts can set the send date of demo reports', async () => {
    const row = reportRow(TECH_A, catalogA, { snapshot: { demo: true } });
    const { rows } = await db.query(
      `insert into public.reports (${COLUMNS.join(', ')}, sent_at)
       values (${COLUMNS.map((_, index) => `$${index + 1}`).join(', ')}, $${COLUMNS.length + 1})
       returning id, sent_at`,
      [...COLUMNS.map((column) => row[column]), '2026-03-15T10:00:00Z'],
    );
    assert.equal(new Date(rows[0].sent_at).toISOString(), '2026-03-15T10:00:00.000Z');
  });

  test('only demo reports can be removed, and only by the server', async () => {
    const demo = reportRow(TECH_A, catalogA, { snapshot: { demo: true } });
    await db.query(
      `insert into public.reports (${COLUMNS.join(', ')}) values (${COLUMNS.map((_, index) => `$${index + 1}`).join(', ')})`,
      COLUMNS.map((column) => demo[column]),
    );
    const byTechnician = await asTechA('delete from public.reports where id = $1', [demo.id]);
    assert.equal(byTechnician.affected ?? 0, 0);

    await assert.rejects(
      db.query('delete from public.reports where id = $1', [firstReport.id]),
      /Sent reports cannot be deleted/,
    );
    const removed = await db.query('delete from public.reports where id = $1', [demo.id]);
    assert.equal(removed.affectedRows, 1);
  });

  test('anon cannot read reports', async () => {
    assert.equal((await runAs(db, 'anon', null, 'select id from public.reports')).ok, false);
  });
});

describe('report files', () => {
  test('a deactivated technician cannot read or upload report files', async () => {
    const LEAVING = '00000000-0000-0000-0000-0000000000ea';
    await createUser(db, LEAVING, { fullName: 'Tecnico Saliente' });
    await db.query(`insert into storage.objects (bucket_id, name) values ('report-files', $1)`, [
      `${LEAVING}/${randomUUID()}/photo-1.jpg`,
    ]);
    await db.query('update public.profiles set is_active = false where id = $1', [LEAVING]);
    const asLeaving = (sql, params) => runAs(db, 'authenticated', LEAVING, sql, params);

    assert.equal((await asLeaving(`select name from storage.objects where bucket_id = 'report-files'`)).rows.length, 0);
    const upload = await asLeaving(`insert into storage.objects (bucket_id, name) values ('report-files', $1)`, [
      `${LEAVING}/${randomUUID()}/photo-2.jpg`,
    ]);
    assert.equal(upload.ok, false);
  });

  const reportId = randomUUID();
  const ownPath = `${TECH_A}/${reportId}/photo-1.jpg`;

  test('the report-files bucket is private', async () => {
    const { rows } = await db.query(`select public from storage.buckets where id = 'report-files'`);
    assert.equal(rows[0].public, false);
  });

  test('technicians only touch their own report files', async () => {
    const upload = await asTechA(`insert into storage.objects (bucket_id, name) values ('report-files', $1)`, [ownPath]);
    assert.ok(upload.ok, upload.error);
    const foreign = await asTechA(`insert into storage.objects (bucket_id, name) values ('report-files', $1)`, [
      `${TECH_B}/${reportId}/photo-1.jpg`,
    ]);
    assert.match(foreign.error, /row-level security/);

    assert.equal((await asTechB(`select name from storage.objects where bucket_id = 'report-files'`)).rows.length, 0);
    assert.equal((await asTechA(`select name from storage.objects where bucket_id = 'report-files'`)).rows.length, 1);
    assert.equal((await asAdmin('select name from storage.objects where name = $1', [ownPath])).rows.length,
      1,);

    const overwrite = await asTechA(`update storage.objects set name = $1 where name = $2`, [
      `${TECH_A}/${reportId}/photo-2.jpg`,
      ownPath,
    ]);
    assert.equal(overwrite.affected ?? 0, 0);
    const remove = await asTechA('delete from storage.objects where name = $1', [ownPath]);
    assert.equal(remove.affected ?? 0, 0);
  });
});
