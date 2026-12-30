import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, describe, test } from 'node:test';

import { applyMigrationsFrom, createTechnicianCatalog, createTestDb, createUser, runAs } from './harness.mjs';

const MIGRATION = '20261230180002_company_catalogs.sql';

const ADMIN = '00000000-0000-0000-0000-0000000001a1';
const TECH_A1 = '00000000-0000-0000-0000-0000000001a2';
const TECH_A2 = '00000000-0000-0000-0000-0000000001a3';
const TECH_A3 = '00000000-0000-0000-0000-0000000001a4';
const TECH_B = '00000000-0000-0000-0000-0000000001b1';
const TECH_C = '00000000-0000-0000-0000-0000000001c1';

const CLIENT_UPSERT = `
  insert into public.clients (id, technician_id, name, is_active, created_at)
  values ($1, $2, $3, true, now())
  on conflict (id) do update set
    technician_id = excluded.technician_id, name = excluded.name,
    is_active = excluded.is_active, created_at = excluded.created_at`;

const CLIENT_UPSERT_WITH_TIME = `
  insert into public.clients (id, technician_id, name, updated_at)
  values ($1, $2, $3, $4)
  on conflict (id) do update set
    technician_id = excluded.technician_id, name = excluded.name, updated_at = excluded.updated_at`;

let db;
let companyA;
let companyB;
let catalogA;
let packageA;
let packageFormA;
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);
const asA1 = (sql, params) => runAs(db, 'authenticated', TECH_A1, sql, params);
const asA2 = (sql, params) => runAs(db, 'authenticated', TECH_A2, sql, params);
const asB = (sql, params) => runAs(db, 'authenticated', TECH_B, sql, params);

async function companyOf(userId) {
  const { rows } = await db.query('select company_id from public.profiles where id = $1', [userId]);
  return rows[0].company_id;
}

async function formId(code) {
  const { rows } = await db.query('select id from public.service_forms where code = $1', [code]);
  return rows[0].id;
}

async function row(table, id) {
  const { rows } = await db.query(`select * from public.${table} where id = $1`, [id]);
  return rows[0];
}

async function joinCompany(userId, companyId) {
  const moved = await asAdmin('update public.profiles set company_id = $1 where id = $2', [companyId, userId]);
  assert.ok(moved.ok, moved.error);
}

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Catálogos', role: 'admin' });
  for (const [id, name] of [
    [TECH_A1, 'Técnico A1'],
    [TECH_A2, 'Técnico A2'],
    [TECH_A3, 'Técnico A3'],
    [TECH_B, 'Técnico B'],
    [TECH_C, 'Técnico C'],
  ]) {
    await createUser(db, id, { fullName: name });
  }
  companyA = await companyOf(TECH_A1);
  companyB = await companyOf(TECH_B);
  await joinCompany(TECH_A2, companyA);
  await joinCompany(TECH_A3, companyA);

  catalogA = await createTechnicianCatalog(db, TECH_A1, { prefix: 'A' });
  packageA = (
    await db.query(
      `insert into public.service_packages (branch_id, frequency, technician_id)
       values ($1, 'monthly', $2) returning id`,
      [catalogA.branch, TECH_A1],
    )
  ).rows[0].id;
  packageFormA = (
    await db.query(
      `insert into public.service_package_forms (package_id, service_form_id, system_id, technician_id)
       values ($1, $2, $3, $4) returning id`,
      [packageA, await formId('sprinklers_monthly'), catalogA.system, TECH_A1],
    )
  ).rows[0].id;
  await createTechnicianCatalog(db, TECH_B, { prefix: 'B' });
});

describe('catalogs shared by a company', () => {
  test('every catalog row carries the company of its creator', async () => {
    for (const [table, id] of [
      ['clients', catalogA.client],
      ['branches', catalogA.branch],
      ['systems', catalogA.system],
      ['service_packages', packageA],
      ['service_package_forms', packageFormA],
    ]) {
      assert.equal((await row(table, id)).company_id, companyA, table);
    }
  });

  test('a technician reads the catalogs of their colleagues, and nothing of other companies', async () => {
    for (const table of ['clients', 'branches', 'systems', 'service_packages', 'service_package_forms']) {
      const colleague = await asA2(`select company_id, technician_id from public.${table}`);
      assert.ok(colleague.ok, colleague.error);
      assert.ok(colleague.rows.length > 0, table);
      assert.ok(colleague.rows.every((r) => r.company_id === companyA), table);
      assert.ok(colleague.rows.some((r) => r.technician_id === TECH_A1), table);

      const other = await asB(`select company_id from public.${table}`);
      assert.ok(other.rows.every((r) => r.company_id === companyB), table);
    }
  });

  test("a technician edits a colleague's client and the creator stays the same", async () => {
    const result = await asA2(`update public.clients set name = 'Editado por A2' where id = $1`, [catalogA.client]);
    assert.equal(result.affected, 1);
    const client = await row('clients', catalogA.client);
    assert.equal(client.name, 'Editado por A2');
    assert.equal(client.technician_id, TECH_A1);
  });

  test("a technician adds a branch to a colleague's client and is recorded as its creator", async () => {
    const result = await asA2(
      `insert into public.branches (client_id, name) values ($1, 'Sucursal de A2') returning technician_id, company_id`,
      [catalogA.client],
    );
    assert.ok(result.ok, result.error);
    assert.equal(result.rows[0].technician_id, TECH_A2);
    assert.equal(result.rows[0].company_id, companyA);
  });

  test("a technician removes a form from a colleague's package", async () => {
    const id = (
      await db.query(
        `insert into public.service_package_forms (package_id, service_form_id, technician_id)
         values ($1, $2, $3) returning id`,
        [packageA, await formId('sprinklers_monthly'), TECH_A1],
      )
    ).rows[0].id;
    const result = await asA2('delete from public.service_package_forms where id = $1', [id]);
    assert.equal(result.affected, 1);
  });

  test('a technician cannot create rows in the name of a colleague', async () => {
    const result = await asA2(`insert into public.clients (name, technician_id) values ('Ajeno', $1)`, [TECH_A1]);
    assert.equal(result.ok, false);
  });

  test('another company cannot write anything of the company', async () => {
    const branch = await asB(`insert into public.branches (client_id, name) values ($1, 'Intrusa')`, [
      catalogA.client,
    ]);
    assert.equal(branch.ok, false);

    const update = await asB(`update public.clients set name = 'Tomado' where id = $1`, [catalogA.client]);
    assert.equal(update.affected, 0);

    const takeover = await asB(CLIENT_UPSERT, [catalogA.client, TECH_B, 'Tomado por B']);
    assert.equal(takeover.ok, false);

    const removal = await asB('delete from public.service_package_forms where id = $1', [packageFormA]);
    assert.equal(removal.affected, 0);
    assert.equal((await row('clients', catalogA.client)).company_id, companyA);
  });

  test('the company of a row never changes', async () => {
    const result = await asAdmin('update public.clients set company_id = $1 where id = $2', [
      companyB,
      catalogA.client,
    ]);
    assert.equal(result.ok, false);
    assert.equal(result.code, '42501');
  });

  test('a child must belong to the company of its parent', async () => {
    const result = await asAdmin(
      `insert into public.branches (client_id, name, technician_id, company_id) values ($1, 'Cruzada', $2, $3)`,
      [catalogA.client, TECH_A1, companyB],
    );
    assert.equal(result.ok, false);
    assert.equal(result.code, '23514');

    const foreignCreator = await asAdmin(
      `insert into public.branches (client_id, name, technician_id) values ($1, 'Creador ajeno', $2)`,
      [catalogA.client, TECH_B],
    );
    assert.equal(foreignCreator.ok, false);
    assert.equal(foreignCreator.code, '23514');
  });

  test('an admin creates a client for a technician and it joins their company', async () => {
    const result = await asAdmin(
      `insert into public.clients (name, technician_id) values ('Del admin', $1) returning company_id`,
      [TECH_A1],
    );
    assert.ok(result.ok, result.error);
    assert.equal(result.rows[0].company_id, companyA);
  });

  test('no catalog rows can be added to an inactive company', async () => {
    const companyC = await companyOf(TECH_C);
    await db.query('update public.companies set is_active = false where id = $1', [companyC]);
    const result = await asAdmin(`insert into public.clients (name, technician_id) values ('Inactiva', $1)`, [
      TECH_C,
    ]);
    assert.equal(result.ok, false);
    assert.equal(result.code, '23514');
  });

  test('colleagues keep editing the rows of a technician who was deactivated', async () => {
    const id = randomUUID();
    assert.ok((await runAs(db, 'authenticated', TECH_A3, CLIENT_UPSERT, [id, TECH_A3, 'Cliente de A3'])).ok);
    const deactivated = await asAdmin('update public.profiles set is_active = false where id = $1', [TECH_A3]);
    assert.ok(deactivated.ok, deactivated.error);

    const result = await asA2(CLIENT_UPSERT, [id, TECH_A3, 'Editado tras la baja']);
    assert.ok(result.ok, result.error);
    const client = await row('clients', id);
    assert.equal(client.name, 'Editado tras la baja');
    assert.equal(client.technician_id, TECH_A3);
  });

  test("an upload cannot take over a colleague's row as its creator", async () => {
    const result = await asA2(CLIENT_UPSERT, [catalogA.client, TECH_A2, 'Ahora es mío']);
    assert.equal(result.ok, false);
    assert.equal((await row('clients', catalogA.client)).technician_id, TECH_A1);
  });
});

describe('the most recent edit wins', () => {
  const id = randomUUID();

  before(async () => {
    const created = await asA1(CLIENT_UPSERT_WITH_TIME, [id, TECH_A1, 'Original', '2026-12-01T10:00:00Z']);
    assert.ok(created.ok, created.error);
  });

  test('an upload older than the stored edit is ignored', async () => {
    const result = await asA2(CLIENT_UPSERT_WITH_TIME, [id, TECH_A1, 'Vieja', '2026-12-01T09:00:00Z']);
    assert.ok(result.ok, result.error);
    const client = await row('clients', id);
    assert.equal(client.name, 'Original');
    assert.equal(new Date(client.updated_at).toISOString(), '2026-12-01T10:00:00.000Z');
  });

  test('a newer upload applies and keeps the time of the edit', async () => {
    const result = await asA2(CLIENT_UPSERT_WITH_TIME, [id, TECH_A1, 'Nueva', '2026-12-01T11:00:00Z']);
    assert.ok(result.ok, result.error);
    const client = await row('clients', id);
    assert.equal(client.name, 'Nueva');
    assert.equal(new Date(client.updated_at).toISOString(), '2026-12-01T11:00:00.000Z');
  });

  test('an edit time in the future is stored as the time it arrived', async () => {
    const result = await asA2(CLIENT_UPSERT_WITH_TIME, [id, TECH_A1, 'Del futuro', '2999-01-01T00:00:00Z']);
    assert.ok(result.ok, result.error);
    const client = await row('clients', id);
    assert.equal(client.name, 'Del futuro');
    assert.ok(new Date(client.updated_at) <= new Date(), client.updated_at);
  });

  test('an upload without an edit time applies and is stamped by the server', async () => {
    const before = (await row('clients', id)).updated_at;
    const result = await asA2(CLIENT_UPSERT, [id, TECH_A1, 'Sin hora']);
    assert.ok(result.ok, result.error);
    const client = await row('clients', id);
    assert.equal(client.name, 'Sin hora');
    assert.ok(new Date(client.updated_at) >= new Date(before));
  });
});

describe('existing catalogs', () => {
  test('existing rows get the company of their technician and keep their edit time', async () => {
    const old = await createTestDb({ before: MIGRATION });
    await createUser(old, TECH_A1, { fullName: 'Técnico Antiguo' });
    const catalog = await createTechnicianCatalog(old, TECH_A1);
    await old.query(`update public.clients set updated_at = '2026-11-01T00:00:00Z' where id = $1`, [catalog.client]);
    const stamped = (await old.query('select updated_at from public.clients where id = $1', [catalog.client])).rows[0]
      .updated_at;

    await applyMigrationsFrom(old, MIGRATION);

    const company = (await old.query('select company_id from public.profiles where id = $1', [TECH_A1])).rows[0]
      .company_id;
    for (const [table, id] of [
      ['clients', catalog.client],
      ['branches', catalog.branch],
      ['systems', catalog.system],
    ]) {
      const { rows } = await old.query(`select company_id from public.${table} where id = $1`, [id]);
      assert.equal(rows[0].company_id, company, table);
    }
    const client = (await old.query('select updated_at from public.clients where id = $1', [catalog.client])).rows[0];
    assert.equal(new Date(client.updated_at).toISOString(), new Date(stamped).toISOString());
  });
});
