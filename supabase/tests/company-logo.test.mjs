import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000000f1';
const TECH = '00000000-0000-0000-0000-0000000000f2';
const COLLEAGUE = '00000000-0000-0000-0000-0000000000f3';
const OUTSIDER = '00000000-0000-0000-0000-0000000000f4';
const INACTIVE = '00000000-0000-0000-0000-0000000000f5';

let db;
let company;
let otherCompany;
const as = (userId) => (sql, params) => runAs(db, 'authenticated', userId, sql, params);
const asAdmin = as(ADMIN);
const asTech = as(TECH);
const asColleague = as(COLLEAGUE);
const asOutsider = as(OUTSIDER);
const withoutAccess = {
  'a deactivated technician': as(INACTIVE),
  'an admin without the second factor': (sql, params) =>
    runAs(db, 'authenticated', ADMIN, sql, params, { aal: 'aal1' }),
};

const setLogo = 'update public.companies set logo_path = $2 where id = $1';
const readLogo = 'select logo_path from public.companies where id = $1';
const uploadFile = `insert into storage.objects (bucket_id, name) values ('company-logos', $1)`;
const readFile = `select name from storage.objects where bucket_id = 'company-logos' and name = $1`;
const removeFile = `delete from storage.objects where bucket_id = 'company-logos' and name = $1`;

async function companyOf(userId) {
  const { rows } = await db.query('select company_id from public.profiles where id = $1', [userId]);
  return rows[0].company_id;
}

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Logo Empresa', role: 'admin' });
  await createUser(db, TECH, { fullName: 'Técnica Logo Empresa' });
  await createUser(db, COLLEAGUE, { fullName: 'Colega Logo Empresa' });
  await createUser(db, OUTSIDER, { fullName: 'Técnico De Otra Empresa' });
  await createUser(db, INACTIVE, { fullName: 'Técnica Desactivada' });
  company = await companyOf(TECH);
  otherCompany = await companyOf(OUTSIDER);
  await db.query('update public.profiles set company_id = $1 where id = $2', [company, COLLEAGUE]);
  await db.query('update public.profiles set company_id = $1, is_active = false where id = $2', [
    company,
    INACTIVE,
  ]);
});

describe('company logo path', () => {
  test('a technician changes the logo and a colleague sees it', async () => {
    const path = `${company}/logo-1.webp`;
    const result = await asTech(setLogo, [company, path]);
    assert.ok(result.ok, result.error);
    assert.equal(result.affected, 1);
    assert.equal((await asColleague(readLogo, [company])).rows[0].logo_path, path);
  });

  test('a technician of another company cannot read or change it', async () => {
    assert.equal((await asOutsider(readLogo, [company])).rows.length, 0);
    const result = await asOutsider(setLogo, [company, null]);
    assert.equal(result.affected ?? 0, 0);
  });

  test('a technician cannot change anything else of their company', async () => {
    for (const change of [
      `name = 'Otra'`,
      `contact_email = 'otro@ejemplo.com'`,
      'is_active = false',
      'id = gen_random_uuid()',
    ]) {
      const result = await asTech(`update public.companies set ${change} where id = $1`, [company]);
      assert.equal(result.code, '42501', change);
    }
  });

  test('the logo must be in the folder of its own company', async () => {
    const result = await asTech(setLogo, [company, `${otherCompany}/logo.webp`]);
    assert.equal(result.code, '23514');
  });

  test('an admin changes the logo of any company', async () => {
    const result = await asAdmin(setLogo, [otherCompany, `${otherCompany}/logo-2.webp`]);
    assert.ok(result.ok, result.error);
    assert.equal(result.affected, 1);
  });
});

describe('company-logos files', () => {
  test('technicians of the same company share the file', async () => {
    const path = `${company}/logo-3.webp`;
    const upload = await asTech(uploadFile, [path]);
    assert.ok(upload.ok, upload.error);
    assert.equal((await asColleague(readFile, [path])).rows.length, 1);
    assert.equal((await asColleague(removeFile, [path])).affected, 1);
  });

  test('a technician of another company cannot upload, read or remove it', async () => {
    const path = `${company}/logo-4.webp`;
    assert.ok((await asTech(uploadFile, [path])).ok);
    assert.equal((await asOutsider(uploadFile, [`${company}/logo-5.webp`])).ok, false);
    assert.equal((await asOutsider(readFile, [path])).rows.length, 0);
    assert.equal((await asOutsider(removeFile, [path])).affected ?? 0, 0);
  });
});

for (const [who, run] of Object.entries(withoutAccess)) {
  test(`${who} cannot change the logo or its files`, async () => {
    const path = `${company}/logo-6.webp`;
    await db.query(uploadFile, [path]);
    assert.equal((await run(setLogo, [company, path])).affected ?? 0, 0);
    assert.equal((await run(uploadFile, [`${company}/logo-7.webp`])).ok, false);
    assert.equal((await run(readFile, [path])).rows.length, 0);
    assert.equal((await run(removeFile, [path])).affected ?? 0, 0);
  });
}
