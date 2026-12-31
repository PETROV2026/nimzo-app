import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, describe, test } from 'node:test';

import { applyMigrationsFrom, createTechnicianCatalog, createTestDb, createUser, runAs } from './harness.mjs';

const MIGRATION = '20261231160000_company_reports.sql';

const ADMIN = '00000000-0000-0000-0000-0000000000a2';
const ANA = '00000000-0000-0000-0000-0000000000b4';
const BETO = '00000000-0000-0000-0000-0000000000b5';
const IDLE = '00000000-0000-0000-0000-0000000000b6';
const OUTSIDER = '00000000-0000-0000-0000-0000000000c2';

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

async function formId(db) {
  const { rows } = await db.query(`select id from public.service_forms where code = 'diesel_pump_monthly'`);
  return rows[0].id;
}

function reportRow(technicianId, catalog, form, overrides = {}) {
  const id = overrides.id ?? randomUUID();
  return {
    id,
    technician_id: technicianId,
    client_id: catalog.client,
    branch_id: catalog.branch,
    system_id: catalog.system,
    service_form_id: form,
    form_code: 'diesel_pump_monthly',
    form_version: 1,
    answers: { vta: 'VTA-1' },
    snapshot: { client: { name: 'Cliente (demo)' } },
    supervisor_name: 'Supervisor Ejemplo',
    supervisor_signature_path: `${technicianId}/${id}/supervisor.png`,
    technician_signature_path: `${technicianId}/${id}/technician.png`,
    started_at: '2026-12-31T15:00:00Z',
    signed_at: '2026-12-31T16:00:00Z',
    ...overrides,
  };
}

function insertReport(as, row, extraColumns = []) {
  const columns = [...COLUMNS, ...extraColumns];
  const values = columns.map((column) => row[column]);
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
  return as(`insert into public.reports (${columns.join(', ')}) values (${placeholders}) returning id`, values);
}

async function createCompany(db, name) {
  const { rows } = await db.query(`insert into public.companies (name) values ($1) returning id`, [name]);
  return rows[0].id;
}

async function createMember(db, id, fullName, companyId) {
  await db.query(
    'insert into auth.users (id, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3)',
    [id, { full_name: fullName }, { role: 'technician', company_id: companyId }],
  );
}

const companyOf = async (db, id) =>
  (await db.query(`select company_id from public.profiles where id = $1`, [id])).rows[0].company_id;

describe('company reports: existing reports', () => {
  test('each report gets the company and the name of the technician who sent it', async () => {
    const db = await createTestDb({ before: MIGRATION });
    await createUser(db, ANA, { fullName: 'Ana Migracion' });
    const catalog = await createTechnicianCatalog(db, ANA, { prefix: 'Migracion' });
    const row = reportRow(ANA, catalog, await formId(db));
    const sent = await insertReport((sql, params) => runAs(db, 'authenticated', ANA, sql, params), row);
    assert.ok(sent.ok, sent.error);
    await applyMigrationsFrom(db, MIGRATION);
    const { rows } = await db.query(`select company_id, technician_name from public.reports where id = $1`, [
      row.id,
    ]);
    assert.deepEqual(rows, [{ company_id: await companyOf(db, ANA), technician_name: 'Ana Migracion' }]);
  });
});

describe('company reports', () => {
  let db;
  let company;
  let catalog;
  let outsiderCatalog;
  let form;
  let anaReport;
  const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);
  const asAna = (sql, params) => runAs(db, 'authenticated', ANA, sql, params);
  const asBeto = (sql, params) => runAs(db, 'authenticated', BETO, sql, params);
  const asIdle = (sql, params) => runAs(db, 'authenticated', IDLE, sql, params);
  const asOutsider = (sql, params) => runAs(db, 'authenticated', OUTSIDER, sql, params);

  before(async () => {
    db = await createTestDb();
    await createUser(db, ADMIN, { fullName: 'Admin Reportes', role: 'admin' });
    company = await createCompany(db, 'Extintores Compartidos (demo)');
    await createMember(db, ANA, 'Ana Prueba', company);
    await createMember(db, BETO, 'Beto Prueba', company);
    await createMember(db, IDLE, 'Tecnico Inactivo', company);
    await createUser(db, OUTSIDER, { fullName: 'Tecnico de Otra Empresa' });
    catalog = await createTechnicianCatalog(db, ANA, { prefix: 'Compartido' });
    outsiderCatalog = await createTechnicianCatalog(db, OUTSIDER, { prefix: 'Otro' });
    form = await formId(db);
    anaReport = reportRow(ANA, catalog, form);
    const sent = await insertReport(asAna, anaReport);
    assert.ok(sent.ok, sent.error);
    await db.query(`update public.profiles set is_active = false where id = $1`, [IDLE]);
  });

  describe('sending', () => {
    test('a report takes the company of its technician, whatever the device sends', async () => {
      const row = reportRow(ANA, catalog, form, { company_id: await companyOf(db, OUTSIDER) });
      const sent = await insertReport(asAna, row, ['company_id']);
      assert.ok(sent.ok, sent.error);
      const { rows } = await db.query(`select company_id from public.reports where id = $1`, [row.id]);
      assert.deepEqual(rows, [{ company_id: company }]);
    });

    test('a report keeps the name of its technician, whatever the device sends', async () => {
      const row = reportRow(ANA, catalog, form, { technician_name: 'Otro Nombre' });
      const sent = await insertReport(asAna, row, ['technician_name']);
      assert.ok(sent.ok, sent.error);
      const { rows } = await db.query(`select technician_name from public.reports where id = $1`, [row.id]);
      assert.deepEqual(rows, [{ technician_name: 'Ana Prueba' }]);
    });

    test('a colleague sends a report for a client another technician of the company created', async () => {
      const sent = await insertReport(asBeto, reportRow(BETO, catalog, form));
      assert.ok(sent.ok, sent.error);
    });

    test('nobody sends a report in the name of a colleague', async () => {
      const sent = await insertReport(asBeto, reportRow(ANA, catalog, form));
      assert.equal(sent.ok, false);
    });

    test('a technician of another company cannot send a report for the client', async () => {
      const sent = await insertReport(asOutsider, reportRow(OUTSIDER, catalog, form));
      assert.equal(sent.ok, false);
      assert.match(sent.error, /client and branch must belong to the company/);
      const own = await insertReport(asOutsider, reportRow(OUTSIDER, outsiderCatalog, form));
      assert.ok(own.ok, own.error);
    });

    test('the company of a report never changes', async () => {
      const result = await asAdmin(`update public.reports set company_id = $2 where id = $1`, [
        anaReport.id,
        await companyOf(db, OUTSIDER),
      ]);
      assert.equal(result.affected ?? 0, 0);
      await assert.rejects(
        db.query(`update public.reports set company_id = $2 where id = $1`, [
          anaReport.id,
          await companyOf(db, OUTSIDER),
        ]),
        /cannot be changed/,
      );
      await assert.rejects(
        db.query(`update public.reports set technician_name = 'Cambiado' where id = $1`, [anaReport.id]),
        /cannot be changed/,
      );
    });
  });

  describe('reading reports', () => {
    test('every active technician of the company reads the reports of their colleagues', async () => {
      const select = `select id from public.reports where id = $1`;
      assert.equal((await asBeto(select, [anaReport.id])).rows.length, 1);
      assert.equal((await asAna(select, [anaReport.id])).rows.length, 1);
      assert.equal((await asIdle(select, [anaReport.id])).rows.length, 0);
    });

    test('a colleague sees who sent the report, even after the sender changes their name', async () => {
      await db.query(`update public.profiles set full_name = 'Ana Renombrada' where id = $1`, [ANA]);
      const result = await asBeto(`select technician_name from public.reports where id = $1`, [anaReport.id]);
      assert.deepEqual(result.rows, [{ technician_name: 'Ana Prueba' }]);
      assert.equal((await asBeto(`select full_name from public.profiles where id = $1`, [ANA])).rows.length, 0);
      await db.query(`update public.profiles set full_name = 'Ana Prueba' where id = $1`, [ANA]);
    });

    test('technicians of other companies read none of them; admins read all', async () => {
      assert.equal((await asOutsider(`select id from public.reports where company_id = $1`, [company])).rows.length, 0);
      assert.equal((await asOutsider(`select id from public.reports`)).rows.length, 1);
      assert.equal((await asAdmin(`select id from public.reports`)).rows.length, 5);
    });
  });

  describe('email deliveries', () => {
    before(async () => {
      await db.query(
        `insert into public.report_deliveries (report_id, status, recipients) values ($1, 'sent', array['cliente@ejemplo.com'])`,
        [anaReport.id],
      );
    });

    test('colleagues read the email state of the reports of their company', async () => {
      const select = `select status from public.report_deliveries where report_id = $1`;
      assert.deepEqual((await asBeto(select, [anaReport.id])).rows, [{ status: 'sent' }]);
      assert.equal((await asOutsider(select, [anaReport.id])).rows.length, 0);
      assert.equal((await asIdle(select, [anaReport.id])).rows.length, 0);
    });

    test('nobody writes deliveries through the api', async () => {
      assert.equal((await asBeto(`update public.report_deliveries set status = 'failed'`)).affected ?? 0, 0);
    });
  });

  describe('report files', () => {
    let pdf;

    before(async () => {
      pdf = `${ANA}/${anaReport.id}/report.pdf`;
      await db.query(`insert into storage.objects (bucket_id, name) values ('report-files', $1)`, [pdf]);
      await db.query(`insert into storage.objects (bucket_id, name) values ('report-files', $1)`, [
        `${OUTSIDER}/${randomUUID()}/report.pdf`,
      ]);
    });

    const select = `select name from storage.objects where bucket_id = 'report-files' and name = $1`;

    test('a colleague reads the pdf and photos of a report of the company', async () => {
      assert.equal((await asBeto(select, [pdf])).rows.length, 1);
      assert.equal((await asAna(select, [pdf])).rows.length, 1);
    });

    test('technicians of other companies and inactive colleagues cannot read them', async () => {
      assert.equal((await asOutsider(select, [pdf])).rows.length, 0);
      assert.equal((await asIdle(select, [pdf])).rows.length, 0);
      const theirs = await asBeto(
        `select name from storage.objects where bucket_id = 'report-files' and name like $1`,
        [`${OUTSIDER}/%`],
      );
      assert.equal(theirs.rows.length, 0);
    });

    test('a folder name that is not a technician gives nothing', async () => {
      await db.query(`insert into storage.objects (bucket_id, name) values ('report-files', 'no-es-uuid/x/report.pdf')`);
      const result = await asBeto(`select name from storage.objects where bucket_id = 'report-files' and name like 'no-es-uuid/%'`);
      assert.ok(result.ok, result.error);
      assert.equal(result.rows.length, 0);
    });

    test('uploading stays limited to the own folder', async () => {
      const colleague = await asBeto(`insert into storage.objects (bucket_id, name) values ('report-files', $1)`, [
        `${ANA}/${randomUUID()}/photo.jpg`,
      ]);
      assert.equal(colleague.ok, false);
      const own = await asBeto(`insert into storage.objects (bucket_id, name) values ('report-files', $1)`, [
        `${BETO}/${randomUUID()}/photo.jpg`,
      ]);
      assert.ok(own.ok, own.error);
    });

    test('nobody overwrites or deletes report files', async () => {
      assert.equal((await asBeto(`delete from storage.objects where name = $1`, [pdf])).affected ?? 0, 0);
      assert.equal((await asAna(`delete from storage.objects where name = $1`, [pdf])).affected ?? 0, 0);
      assert.equal((await asBeto(`update storage.objects set name = 'x' where name = $1`, [pdf])).affected ?? 0, 0);
    });
  });
});
