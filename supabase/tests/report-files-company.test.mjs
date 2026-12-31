import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, describe, test } from 'node:test';

import { createTechnicianCatalog, createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000000a7';
const ANA = '00000000-0000-0000-0000-0000000000d1';
const BETO = '00000000-0000-0000-0000-0000000000d2';
const CARLA = '00000000-0000-0000-0000-0000000000d3';
const IDLE = '00000000-0000-0000-0000-0000000000d4';

async function createCompany(db, name) {
  const { rows } = await db.query(`insert into public.companies (name) values ($1) returning id`, [name]);
  return rows[0].id;
}

async function createMember(db, id, fullName, companyId) {
  await db.query('insert into auth.users (id, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3)', [
    id,
    { full_name: fullName },
    { role: 'technician', company_id: companyId },
  ]);
}

async function sendReport(db, technicianId, catalog) {
  const { rows } = await db.query(`select id from public.service_forms where code = 'diesel_pump_monthly'`);
  const id = randomUUID();
  const sent = await runAs(
    db,
    'authenticated',
    technicianId,
    `insert into public.reports (id, technician_id, client_id, branch_id, system_id, service_form_id, form_code,
       form_version, answers, snapshot, supervisor_name, supervisor_signature_path, technician_signature_path,
       started_at, signed_at)
     values ($1, $2, $3, $4, $5, $6, 'diesel_pump_monthly', 1, '{}', '{}', 'Supervisor Ejemplo', $7, $8,
       '2026-12-31T15:00:00Z', '2026-12-31T16:00:00Z')`,
    [
      id,
      technicianId,
      catalog.client,
      catalog.branch,
      catalog.system,
      rows[0].id,
      `${technicianId}/${id}/supervisor.png`,
      `${technicianId}/${id}/technician.png`,
    ],
  );
  assert.ok(sent.ok, sent.error);
  return id;
}

async function storeFile(db, name) {
  await db.query(`insert into storage.objects (bucket_id, name) values ('report-files', $1)`, [name]);
  return name;
}

describe('report files follow the company of their report', () => {
  let db;
  let companyA;
  let companyB;
  let pdf;
  const reads = async (userId, name) =>
    (
      await runAs(
        db,
        'authenticated',
        userId,
        `select name from storage.objects where bucket_id = 'report-files' and name = $1`,
        [name],
      )
    ).rows.length === 1;

  before(async () => {
    db = await createTestDb();
    await createUser(db, ADMIN, { fullName: 'Admin Archivos', role: 'admin' });
    companyA = await createCompany(db, 'Extintores A (demo)');
    companyB = await createCompany(db, 'Extintores B (demo)');
    await createMember(db, ANA, 'Ana Archivos', companyA);
    await createMember(db, BETO, 'Beto Archivos', companyA);
    await createMember(db, IDLE, 'Inactivo Archivos', companyA);
    await createMember(db, CARLA, 'Carla Archivos', companyB);
    await db.query(`update public.profiles set is_active = false where id = $1`, [IDLE]);
    const catalog = await createTechnicianCatalog(db, ANA, { prefix: 'Archivos' });
    const report = await sendReport(db, ANA, catalog);
    pdf = await storeFile(db, `${ANA}/${report}/report.pdf`);
  });

  test('the sender and their colleagues read the files of a report of the company', async () => {
    assert.equal(await reads(ANA, pdf), true);
    assert.equal(await reads(BETO, pdf), true);
    assert.equal(await reads(CARLA, pdf), false);
    assert.equal(await reads(IDLE, pdf), false);
    assert.equal(await reads(ADMIN, pdf), true);
  });

  test('before the report arrives, only the technician who uploads reads their folder', async () => {
    const photo = await storeFile(db, `${ANA}/${randomUUID()}/photo.jpg`);
    assert.equal(await reads(ANA, photo), true);
    assert.equal(await reads(BETO, photo), false);
    assert.equal(await reads(CARLA, photo), false);
  });

  test('a file in the own folder named after a report of a colleague stays private', async () => {
    const anaReport = pdf.split('/')[1];
    const planted = await storeFile(db, `${BETO}/${anaReport}/photo.jpg`);
    assert.equal(await reads(BETO, planted), true);
    assert.equal(await reads(ANA, planted), false);
  });

  test('a folder name that is not an id gives nothing and no error', async () => {
    const odd = await storeFile(db, 'no-es-uuid/tampoco/report.pdf');
    const result = await runAs(
      db,
      'authenticated',
      BETO,
      `select name from storage.objects where bucket_id = 'report-files' and name = $1`,
      [odd],
    );
    assert.ok(result.ok, result.error);
    assert.equal(result.rows.length, 0);
  });

  test('when a technician moves to another company, the files stay with the company of the report', async () => {
    await db.query(`update public.profiles set company_id = $2 where id = $1`, [ANA, companyB]);
    assert.equal(await reads(BETO, pdf), true);
    assert.equal(await reads(CARLA, pdf), false);
    assert.equal(await reads(ANA, pdf), false);
    const listed = await runAs(
      db,
      'authenticated',
      CARLA,
      `select name from storage.objects where bucket_id = 'report-files' and name like $1`,
      [`${ANA}/%`],
    );
    assert.equal(listed.rows.length, 0);
  });
});
