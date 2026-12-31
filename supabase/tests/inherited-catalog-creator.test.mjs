import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { createTechnicianCatalog, createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000002a1';
const MOVED = '00000000-0000-0000-0000-0000000002a2';
const INACTIVE = '00000000-0000-0000-0000-0000000002a3';
const OTHER = '00000000-0000-0000-0000-0000000002a4';

let db;
let otherCompany;
const catalogs = {};
const companies = {};
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);

async function companyOf(userId) {
  const { rows } = await db.query('select company_id from public.profiles where id = $1', [userId]);
  return rows[0].company_id;
}

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Creador', role: 'admin' });
  await createUser(db, OTHER, { fullName: 'Técnico Otra Empresa' });
  otherCompany = await companyOf(OTHER);
  for (const [id, prefix] of [
    [MOVED, 'Movido'],
    [INACTIVE, 'Inactivo'],
  ]) {
    await createUser(db, id, { fullName: `Técnico ${prefix}` });
    companies[id] = await companyOf(id);
    catalogs[id] = await createTechnicianCatalog(db, id, { prefix });
  }
  await db.query('update public.profiles set company_id = $1 where id = $2', [otherCompany, MOVED]);
  await db.query('update public.profiles set is_active = false where id = $1', [INACTIVE]);
});

describe('an admin adds rows to a client whose creator left', () => {
  for (const [name, creator] of [
    ['moved to another company', MOVED],
    ['was deactivated', INACTIVE],
  ]) {
    test(`the creator ${name}`, async () => {
      const { client, branch } = catalogs[creator];
      for (const [sql, parent] of [
        [`insert into public.branches (client_id, name) values ($1, 'Sucursal nueva')`, client],
        [
          `insert into public.systems (branch_id, name, system_type) values ($1, 'Bomba nueva', 'fire_pump')`,
          branch,
        ],
        [`insert into public.service_packages (branch_id, frequency) values ($1, 'annual')`, branch],
      ]) {
        const result = await asAdmin(`${sql} returning technician_id, company_id`, [parent]);
        assert.ok(result.ok, result.error);
        assert.equal(result.rows[0].technician_id, creator);
        assert.equal(result.rows[0].company_id, companies[creator]);
      }
    });
  }

  test('a creator sent in the row must still be active in the company', async () => {
    const result = await asAdmin(
      `insert into public.branches (client_id, technician_id, name) values ($1, $2, 'Sucursal')`,
      [catalogs[MOVED].client, MOVED],
    );
    assert.equal(result.code, '23514');
  });

  test('a new client still needs an active technician', async () => {
    const result = await asAdmin(
      `insert into public.clients (technician_id, name) values ($1, 'Cliente')`,
      [INACTIVE],
    );
    assert.equal(result.code, '23514');
  });

  test('no rows can be added to an inactive company', async () => {
    await db.query('update public.companies set is_active = false where id = $1', [companies[MOVED]]);
    const result = await asAdmin(
      `insert into public.branches (client_id, name) values ($1, 'Sucursal')`,
      [catalogs[MOVED].client],
    );
    assert.equal(result.code, '23514');
  });
});
