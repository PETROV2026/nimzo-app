import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000000a7';
const TECH = '00000000-0000-0000-0000-0000000000b7';
const INACTIVE = '00000000-0000-0000-0000-0000000000d7';

let db;
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);
const asTech = (sql, params) => runAs(db, 'authenticated', TECH, sql, params);
const asInactive = (sql, params) => runAs(db, 'authenticated', INACTIVE, sql, params);
const asAnon = (sql, params) => runAs(db, 'anon', null, sql, params);

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Cobro', role: 'admin' });
  await createUser(db, TECH, { fullName: 'Tecnico Suscrito' });
  await createUser(db, INACTIVE, { fullName: 'Tecnico Inactivo' });
  await db.query(`update public.profiles set is_active = false where id = $1`, [INACTIVE]);
});

describe('stripe objects are gone', () => {
  test('no stripe tables, functions or types remain', async () => {
    const { rows } = await db.query(
      `select
         to_regclass('public.stripe_webhook_events') as events,
         to_regprocedure('public.claim_stripe_event(text, text)') as claim,
         to_regprocedure('public.release_stripe_event(text)') as release,
         to_regtype('public.subscription_status') as status_type`,
    );
    assert.deepEqual(rows[0], { events: null, claim: null, release: null, status_type: null });
  });
});

describe('billing settings', () => {
  test('there is exactly one row, with the price and empty bank data', async () => {
    const { rows } = await db.query(
      `select price::text, bank, beneficiary, clabe, whatsapp from public.billing_settings`,
    );
    assert.deepEqual(rows, [{ price: '3500.00', bank: '', beneficiary: '', clabe: '', whatsapp: '' }]);
  });

  test('anyone can read them, signed in or not', async () => {
    assert.equal((await asAnon(`select price from public.billing_settings`)).rows.length, 1);
    assert.equal((await asTech(`select price from public.billing_settings`)).rows.length, 1);
  });

  test('only admins change them, and nobody adds or removes rows', async () => {
    const tech = await asTech(`update public.billing_settings set price = 1`);
    assert.equal(tech.affected ?? 0, 0);
    const anon = await asAnon(`update public.billing_settings set price = 1`);
    assert.equal(anon.affected ?? 0, 0);
    const admin = await asAdmin(
      `update public.billing_settings
       set bank = 'Banco Ficticio', beneficiary = 'Empresa de Prueba', clabe = '032180000118359719', whatsapp = '523312345678'`,
    );
    assert.equal(admin.affected, 1);
    assert.equal((await asAdmin(`insert into public.billing_settings (id, price) values (false, 1)`)).ok, false);
    assert.equal((await asAdmin(`delete from public.billing_settings`)).affected ?? 0, 0);
  });

  test('rejects a bad clabe, a whatsapp number without a mexico or us country code, and a price of zero', async () => {
    assert.equal((await asAdmin(`update public.billing_settings set clabe = '123'`)).ok, false);
    assert.equal((await asAdmin(`update public.billing_settings set whatsapp = '33'`)).ok, false);
    assert.equal((await asAdmin(`update public.billing_settings set whatsapp = '3312345678'`)).ok, false);
    assert.equal((await asAdmin(`update public.billing_settings set whatsapp = '443312345678'`)).ok, false);
    assert.equal((await asAdmin(`update public.billing_settings set whatsapp = '13055551234'`)).affected, 1);
    assert.equal((await asAdmin(`update public.billing_settings set price = 0`)).ok, false);
  });
});

describe('app-releases bucket', () => {
  test('is still private and accepts android packages up to 150 MB', async () => {
    const { rows } = await db.query(
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'app-releases'`,
    );
    assert.deepEqual(rows[0], {
      public: false,
      file_size_limit: 157286400,
      allowed_mime_types: ['application/vnd.android.package-archive'],
    });
  });

  test('only admins upload releases; active technicians and admins read them', async () => {
    assert.equal(
      (await asTech(`insert into storage.objects (bucket_id, name) values ('app-releases', 'android/x.apk')`)).ok,
      false,
    );
    const insert = await asAdmin(
      `insert into storage.objects (bucket_id, name) values ('app-releases', 'android/nimzo.apk') returning id`,
    );
    assert.ok(insert.ok, insert.error);
    const select = `select name from storage.objects where bucket_id = 'app-releases'`;
    assert.equal((await asTech(select)).rows.length, 1);
    assert.equal((await asInactive(select)).rows?.length ?? 0, 0);
    assert.equal((await asAnon(select)).rows?.length ?? 0, 0);
    assert.equal((await asAdmin(`delete from storage.objects where bucket_id = 'app-releases'`)).affected, 1);
  });
});
