import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000000a9';
const TECH = '00000000-0000-0000-0000-0000000000b9';
const OTHER = '00000000-0000-0000-0000-0000000000c9';

let db;
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);
const asTech = (sql, params) => runAs(db, 'authenticated', TECH, sql, params);
const asOther = (sql, params) => runAs(db, 'authenticated', OTHER, sql, params);

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Logo', role: 'admin' });
  await createUser(db, TECH, { fullName: 'Tecnico Logo' });
  await createUser(db, OTHER, { fullName: 'Otro Tecnico Logo' });
});

describe('technician company logo', () => {
  test('a technician can set their own logo', async () => {
    const result = await asTech(
      `update public.profiles set logo_path = $1 || '/logo-1.png' where id = $1`,
      [TECH],
    );
    assert.ok(result.ok, result.error);
    assert.equal(result.affected, 1);
  });

  test('the logo must be stored in the folder of its own profile', async () => {
    const result = await asTech(`update public.profiles set logo_path = $2 || '/logo.png' where id = $1`, [
      TECH,
      OTHER,
    ]);
    assert.equal(result.ok, false);
  });

  test('admins can set the logo of any technician', async () => {
    const result = await asAdmin(`update public.profiles set logo_path = $1 || '/logo-2.webp' where id = $1`, [
      TECH,
    ]);
    assert.equal(result.affected, 1);
  });
});

describe('company-logos bucket', () => {
  test('is private and only accepts png or webp up to 512 KB', async () => {
    const { rows } = await db.query(
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'company-logos'`,
    );
    assert.deepEqual(rows[0], {
      public: false,
      file_size_limit: 524288,
      allowed_mime_types: ['image/png', 'image/webp'],
    });
  });

  test('a technician can upload, view and remove only their own logo', async () => {
    const insert = await asTech(
      `insert into storage.objects (bucket_id, name) values ('company-logos', $1 || '/logo-3.png') returning id`,
      [TECH],
    );
    assert.ok(insert.ok, insert.error);
    const foreign = await asTech(
      `insert into storage.objects (bucket_id, name) values ('company-logos', $1 || '/logo.png')`,
      [OTHER],
    );
    assert.equal(foreign.ok, false);
    assert.equal((await asTech(`select id from storage.objects where bucket_id = 'company-logos'`)).rows.length, 1);
    assert.equal((await asOther(`select id from storage.objects where bucket_id = 'company-logos'`)).rows.length, 0);
    const otherDelete = await asOther(`delete from storage.objects where bucket_id = 'company-logos'`);
    assert.equal(otherDelete.affected ?? 0, 0);
    const ownDelete = await asTech(
      `delete from storage.objects where bucket_id = 'company-logos' and name = $1 || '/logo-3.png'`,
      [TECH],
    );
    assert.equal(ownDelete.affected, 1);
  });

  test('admins can upload, view and remove the logo of any technician', async () => {
    const insert = await asAdmin(
      `insert into storage.objects (bucket_id, name) values ('company-logos', $1 || '/logo-4.png') returning id`,
      [OTHER],
    );
    assert.ok(insert.ok, insert.error);
    assert.equal((await asAdmin(`select id from storage.objects where bucket_id = 'company-logos'`)).rows.length, 1);
    const removed = await asAdmin(`delete from storage.objects where bucket_id = 'company-logos'`);
    assert.equal(removed.affected, 1);
  });

  test('anon cannot read company logos', async () => {
    const result = await runAs(db, 'anon', null, `select id from storage.objects where bucket_id = 'company-logos'`);
    assert.equal(result.rows?.length ?? 0, 0);
  });
});