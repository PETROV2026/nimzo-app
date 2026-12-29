import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { applyMigrationsFrom, createTestDb, createUser, runAs } from './harness.mjs';

const MIGRATION = '20261229201708_companies.sql';

const ADMIN = '00000000-0000-0000-0000-0000000000d1';
const TECH = '00000000-0000-0000-0000-0000000000d2';
const OTHER = '00000000-0000-0000-0000-0000000000d3';
const BLANK = '00000000-0000-0000-0000-0000000000d4';
const JOINER = '00000000-0000-0000-0000-0000000000d5';
const SWITCHER = '00000000-0000-0000-0000-0000000000d6';
const INACTIVE = '00000000-0000-0000-0000-0000000000d7';
const MOVED = '00000000-0000-0000-0000-0000000000d8';

let db;
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);
const asTech = (sql, params) => runAs(db, 'authenticated', TECH, sql, params);

async function companyOf(userId) {
  const { rows } = await db.query('select company_id from public.profiles where id = $1', [userId]);
  return rows[0].company_id;
}

async function companyCount() {
  const { rows } = await db.query('select count(*)::int as count from public.companies');
  return rows[0].count;
}

async function insertCompany(name) {
  const { rows } = await db.query('insert into public.companies (name) values ($1) returning id', [name]);
  return rows[0].id;
}

function createUserWithAppMetadata(id, appMetadata, fullName = '') {
  return db.query(
    'insert into auth.users (id, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3)',
    [id, { full_name: fullName }, appMetadata],
  );
}

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Empresas', role: 'admin' });
  await createUser(db, TECH, { fullName: 'Técnica Demo' });
  await createUser(db, OTHER, { fullName: 'Otro Técnico Demo' });
});

describe('company assignment', () => {
  test('a new technician gets a company of one named after them', async () => {
    const companyId = await companyOf(TECH);
    assert.ok(companyId);
    const { rows } = await db.query('select name from public.companies where id = $1', [companyId]);
    assert.equal(rows[0].name, 'Técnica Demo');
    assert.notEqual(await companyOf(OTHER), companyId);
  });

  test('a technician with no name or email still gets a company with a name', async () => {
    await createUser(db, BLANK, { fullName: '' });
    const { rows } = await db.query('select name from public.companies where id = $1', [await companyOf(BLANK)]);
    assert.equal(rows[0].name, 'Empresa sin nombre');
  });

  test('a technician created with app_metadata.company_id joins that company', async () => {
    const companyId = await insertCompany('Empresa Demo Compartida');
    const count = await companyCount();
    await createUserWithAppMetadata(JOINER, { role: 'technician', company_id: companyId }, 'Técnico Invitado');
    assert.equal(await companyOf(JOINER), companyId);
    assert.equal(await companyCount(), count);
  });

  test('account creation fails when app_metadata.company_id does not exist', async () => {
    await assert.rejects(
      createUserWithAppMetadata('00000000-0000-0000-0000-0000000000d9', {
        role: 'technician',
        company_id: '00000000-0000-0000-0000-00000000dead',
      }),
    );
  });

  test('a new admin has no company', async () => {
    assert.equal(await companyOf(ADMIN), null);
  });

  test('changing a technician to admin clears the company, and back to technician creates a new one', async () => {
    await createUser(db, SWITCHER, { fullName: 'Técnico Cambiante' });
    const first = await companyOf(SWITCHER);
    await db.query(`update public.profiles set role = 'admin' where id = $1`, [SWITCHER]);
    assert.equal(await companyOf(SWITCHER), null);
    await db.query(`update public.profiles set role = 'technician' where id = $1`, [SWITCHER]);
    const second = await companyOf(SWITCHER);
    assert.ok(second);
    assert.notEqual(second, first);
  });
});

describe('existing technicians', () => {
  test('existing technicians get one company each, deactivated ones included, and admins none', async () => {
    const old = await createTestDb({ before: MIGRATION });
    const ids = ['00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2'];
    await createUser(old, ids[0], { fullName: 'Técnico Activo' });
    await createUser(old, ids[1], { fullName: 'Técnico Inactivo' });
    await createUser(old, '00000000-0000-0000-0000-0000000000e3', { fullName: 'Admin', role: 'admin' });
    await old.query('update public.profiles set is_active = false where id = $1', [ids[1]]);
    await applyMigrationsFrom(old, MIGRATION);
    const { rows } = await old.query('select id, role, company_id from public.profiles order by id');
    const technicians = rows.filter((row) => row.role === 'technician');
    assert.equal(technicians.length, 2);
    assert.ok(technicians.every((row) => row.company_id));
    assert.notEqual(technicians[0].company_id, technicians[1].company_id);
    assert.equal(rows.find((row) => row.role === 'admin').company_id, null);
    const { rows: companies } = await old.query('select name from public.companies order by name');
    assert.deepEqual(
      companies.map((row) => row.name),
      ['Técnico Activo', 'Técnico Inactivo'],
    );
  });
});

describe('access to companies', () => {
  test('a technician reads only their own company', async () => {
    const result = await asTech('select id from public.companies');
    assert.ok(result.ok, result.error);
    assert.deepEqual(
      result.rows.map((row) => row.id),
      [await companyOf(TECH)],
    );
  });

  test('a technician cannot create, update or delete companies', async () => {
    const insert = await asTech(`insert into public.companies (name) values ('Empresa Pirata Demo')`);
    assert.equal(insert.ok, false);
    const update = await asTech(`update public.companies set name = 'Cambiada'`);
    assert.equal(update.affected ?? 0, 0);
    const remove = await asTech('delete from public.companies');
    assert.equal(remove.affected ?? 0, 0);
  });

  test('a technician cannot change their own company_id', async () => {
    const result = await asTech('update public.profiles set company_id = $1 where id = $2', [
      await companyOf(OTHER),
      TECH,
    ]);
    assert.equal(result.ok, false);
    assert.equal(result.code, '42501');
  });

  test('an admin creates a company and moves a technician into it', async () => {
    await createUser(db, MOVED, { fullName: 'Técnico Movido' });
    const created = await asAdmin(`insert into public.companies (name) values ('Empresa Demo Nueva') returning id`);
    assert.ok(created.ok, created.error);
    const moved = await asAdmin('update public.profiles set company_id = $1 where id = $2', [
      created.rows[0].id,
      MOVED,
    ]);
    assert.ok(moved.ok, moved.error);
    assert.equal(moved.affected, 1);
    assert.equal(await companyOf(MOVED), created.rows[0].id);
  });

  test('an admin at aal1 and anon cannot read companies', async () => {
    const aal1 = await runAs(db, 'authenticated', ADMIN, 'select id from public.companies', [], { aal: 'aal1' });
    assert.equal(aal1.rows?.length ?? 0, 0);
    const anon = await runAs(db, 'anon', null, 'select id from public.companies');
    assert.ok(!anon.ok || anon.rows.length === 0);
  });

  test('private.current_company_id() returns the caller company, and null for admins and inactive technicians', async () => {
    const own = await asTech('select private.current_company_id() as id');
    assert.ok(own.ok, own.error);
    assert.equal(own.rows[0].id, await companyOf(TECH));
    const admin = await asAdmin('select private.current_company_id() as id');
    assert.equal(admin.rows[0].id, null);
    await createUser(db, INACTIVE, { fullName: 'Técnico Inactivo Demo' });
    await db.query('update public.profiles set is_active = false where id = $1', [INACTIVE]);
    const inactive = await runAs(db, 'authenticated', INACTIVE, 'select private.current_company_id() as id');
    assert.equal(inactive.rows[0].id, null);
  });

  test('a company name cannot be blank', async () => {
    const result = await asAdmin(`insert into public.companies (name) values ('   ')`);
    assert.equal(result.ok, false);
  });
});
