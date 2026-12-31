import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { applyMigrationsFrom, createTestDb, createUser } from './harness.mjs';

const MIGRATION = '20261231180000_new_user_metadata.sql';

const providerOnly = { provider: 'email', providers: ['email'] };

async function createCompany(db, name) {
  const { rows } = await db.query(`insert into public.companies (name) values ($1) returning id`, [name]);
  return rows[0].id;
}

async function createLikeAuth(db, id, fullName, appMetadata) {
  await db.exec('begin');
  await db.query(
    'insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3, $4)',
    [id, `${id.slice(-4)}@correo.test`, { full_name: fullName }, providerOnly],
  );
  await db.query('update auth.users set raw_app_meta_data = raw_app_meta_data || $2 where id = $1', [
    id,
    appMetadata,
  ]);
  await db.exec('commit');
}

const profile = async (db, id) =>
  (await db.query(`select role::text, company_id from public.profiles where id = $1`, [id])).rows[0];

const companies = async (db) => (await db.query(`select count(*)::int as n from public.companies`)).rows[0].n;

describe('new users whose app metadata arrives after the insert, as supabase auth does', () => {
  let db;
  let team;

  before(async () => {
    db = await createTestDb();
    team = await createCompany(db, 'Equipo de Prueba (demo)');
  });

  test('a technician created for a company joins it, and no company of one is left behind', async () => {
    const before = await companies(db);
    const id = '00000000-0000-0000-0000-0000000001a1';
    await createLikeAuth(db, id, 'Tecnico del Equipo', { role: 'technician', company_id: team });
    assert.deepEqual(await profile(db, id), { role: 'technician', company_id: team });
    assert.equal(await companies(db), before);
  });

  test('an admin created through auth is an admin without a company', async () => {
    const before = await companies(db);
    const id = '00000000-0000-0000-0000-0000000001a2';
    await createLikeAuth(db, id, 'Admin Nuevo', { role: 'admin' });
    assert.deepEqual(await profile(db, id), { role: 'admin', company_id: null });
    assert.equal(await companies(db), before);
  });

  test('a technician created without a company keeps their company of one', async () => {
    const id = '00000000-0000-0000-0000-0000000001a3';
    await createLikeAuth(db, id, 'Tecnico Independiente', { role: 'technician' });
    const created = await profile(db, id);
    assert.equal(created.role, 'technician');
    assert.notEqual(created.company_id, null);
    assert.notEqual(created.company_id, team);
  });

  test('changing the app metadata later moves neither the role nor the company', async () => {
    const id = '00000000-0000-0000-0000-0000000001a3';
    const original = await profile(db, id);
    await db.query('update auth.users set raw_app_meta_data = raw_app_meta_data || $2 where id = $1', [
      id,
      { role: 'admin', company_id: team },
    ]);
    assert.deepEqual(await profile(db, id), original);
  });

  test('the role still never changes after the account is created', async () => {
    await assert.rejects(
      db.query(`update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000001a1'`),
      /role of an account cannot change/,
    );
  });
});

describe('technicians that already landed in a company of one by mistake', () => {
  const MOVED = '00000000-0000-0000-0000-0000000001b1';
  const BUSY = '00000000-0000-0000-0000-0000000001b2';
  const SOLO = '00000000-0000-0000-0000-0000000001b3';
  let db;
  let team;

  before(async () => {
    db = await createTestDb({ before: MIGRATION });
    team = await createCompany(db, 'Equipo Reparado (demo)');
    await createUser(db, MOVED, { fullName: 'Tecnico Movido' });
    await createUser(db, BUSY, { fullName: 'Tecnico Con Clientes' });
    await createUser(db, SOLO, { fullName: 'Tecnico Solo' });
    await db.query(
      `update auth.users set raw_app_meta_data = raw_app_meta_data || jsonb_build_object('company_id', $2::text)
       where id = any($1::uuid[])`,
      [[MOVED, BUSY], team],
    );
    await db.query(`insert into public.clients (name, technician_id) values ('Cliente Propio (demo)', $1)`, [BUSY]);
    await applyMigrationsFrom(db, MIGRATION);
  });

  test('a technician whose company of one is empty moves to the company asked for, and it is removed', async () => {
    assert.equal((await profile(db, MOVED)).company_id, team);
    const { rows } = await db.query(`select count(*)::int as n from public.companies where name = 'Tecnico Movido'`);
    assert.equal(rows[0].n, 0);
  });

  test('a technician whose company already has data stays where they are', async () => {
    assert.notEqual((await profile(db, BUSY)).company_id, team);
  });

  test('a technician created without a company is untouched', async () => {
    const { rows } = await db.query(`select count(*)::int as n from public.companies where name = 'Tecnico Solo'`);
    assert.equal(rows[0].n, 1);
  });
});
