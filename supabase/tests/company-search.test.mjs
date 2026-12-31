import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000000f1';

let db;
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);

async function search(term) {
  const result = await asAdmin(
    'select name from public.companies where search_text ilike $1 order by name',
    [`%${term}%`],
  );
  assert.ok(result.ok, result.error);
  return result.rows.map((row) => row.name);
}

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Empresas', role: 'admin' });
  await db.query(
    `insert into public.companies (name, contact_email)
     values ('Protección Demo', 'Contacto@ejemplo.com'), ('Hidrantes Demo', null)`,
  );
});

describe('company search', () => {
  test('finds a company by name without accents or capitals', async () => {
    assert.deepEqual(await search('proteccion'), ['Protección Demo']);
  });

  test('finds a company by its contact email', async () => {
    assert.deepEqual(await search('contacto@ejemplo'), ['Protección Demo']);
  });

  test('a company without contact email is searchable by name', async () => {
    assert.deepEqual(await search('hidrantes'), ['Hidrantes Demo']);
  });

  test('the search text follows a change of name', async () => {
    const renamed = await asAdmin(
      `update public.companies set name = 'Rociadores Demo' where name = 'Hidrantes Demo'`,
    );
    assert.ok(renamed.ok, renamed.error);
    assert.deepEqual(await search('hidrantes'), []);
    assert.deepEqual(await search('rociadores'), ['Rociadores Demo']);
  });
});
