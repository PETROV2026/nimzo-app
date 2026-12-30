import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000000f1';
const OTHER_ADMIN = '00000000-0000-0000-0000-0000000000f2';
const TECH = '00000000-0000-0000-0000-0000000000f3';

let db;
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);

async function roleOf(userId) {
  const { rows } = await db.query('select role from public.profiles where id = $1', [userId]);
  return rows[0].role;
}

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Roles', role: 'admin' });
  await createUser(db, OTHER_ADMIN, { fullName: 'Otro Admin Roles', role: 'admin' });
  await createUser(db, TECH, { fullName: 'Técnico Roles' });
});

describe('fixed roles', () => {
  test('an admin cannot turn a technician into an admin', async () => {
    const result = await asAdmin(`update public.profiles set role = 'admin' where id = $1`, [TECH]);
    assert.equal(result.ok, false);
    assert.equal(result.code, '42501');
    assert.equal(await roleOf(TECH), 'technician');
  });

  test('an admin cannot turn another admin into a technician', async () => {
    const result = await asAdmin(`update public.profiles set role = 'technician' where id = $1`, [OTHER_ADMIN]);
    assert.equal(result.ok, false);
    assert.equal(result.code, '42501');
    assert.equal(await roleOf(OTHER_ADMIN), 'admin');
  });

  test('not even the service connection can change a role', async () => {
    await assert.rejects(
      db.query(`update public.profiles set role = 'admin' where id = $1`, [TECH]),
      /the role of an account cannot change/,
    );
  });

  test('the rest of the profile can still be edited with the same role', async () => {
    const result = await asAdmin(
      `update public.profiles set full_name = 'Técnico Renombrado', role = 'technician' where id = $1`,
      [TECH],
    );
    assert.ok(result.ok, result.error);
    assert.equal(result.affected, 1);
  });
});
