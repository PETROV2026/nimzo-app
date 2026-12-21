import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { createTestDb, createUser, runAs } from './harness.mjs';

const ADMIN = '00000000-0000-0000-0000-0000000000a7';
const TECH = '00000000-0000-0000-0000-0000000000b7';
const OTHER = '00000000-0000-0000-0000-0000000000c7';
const INACTIVE = '00000000-0000-0000-0000-0000000000d7';

let db;
const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);
const asTech = (sql, params) => runAs(db, 'authenticated', TECH, sql, params);
const asOther = (sql, params) => runAs(db, 'authenticated', OTHER, sql, params);
const asInactive = (sql, params) => runAs(db, 'authenticated', INACTIVE, sql, params);
const asService = (sql, params) => runAs(db, 'service_role', null, sql, params);
const asAnon = (sql, params) => runAs(db, 'anon', null, sql, params);

const record = (params) =>
  asService(
    `select public.record_subscription_payment($1, $2, $3, $4, $5, $6, $7, $8) as result`,
    params,
  );

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Cobro', role: 'admin' });
  await createUser(db, TECH, { fullName: 'Tecnico Suscrito' });
  await createUser(db, OTHER, { fullName: 'Otro Tecnico' });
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

describe('recording payments', () => {
  test('the first payment creates the subscription with its covered year', async () => {
    const result = await record([TECH, 3500, '2026-12-21', 'TRK-FAKE-1', '2026-12-21', '2027-12-20', null, ADMIN]);
    assert.ok(result.ok, result.error);
    assert.equal(result.rows[0].result.duplicate, false);
    const { rows } = await db.query(
      `select paid_until::text, notice, deactivated_at from public.subscriptions where technician_id = $1`,
      [TECH],
    );
    assert.deepEqual(rows, [{ paid_until: '2027-12-20', notice: null, deactivated_at: null }]);
  });

  test('the same tracking key is not recorded twice', async () => {
    const again = await record([TECH, 3500, '2026-12-21', 'TRK-FAKE-1', '2026-12-21', '2027-12-20', null, ADMIN]);
    assert.ok(again.ok, again.error);
    assert.equal(again.rows[0].result.duplicate, true);
    const { rows } = await db.query(`select count(*)::int as n from public.subscription_payments`);
    assert.equal(rows[0].n, 1);
  });

  test('a renewal extends the year and clears the notices', async () => {
    await db.query(
      `update public.subscriptions set notice = 'expired', deactivated_at = now() where technician_id = $1`,
      [TECH],
    );
    const result = await record([TECH, 3500, '2027-12-22', null, '2027-12-21', '2028-12-20', '2027-12-20', ADMIN]);
    assert.ok(result.ok, result.error);
    const { rows } = await db.query(
      `select paid_until::text, notice, deactivated_at from public.subscriptions where technician_id = $1`,
      [TECH],
    );
    assert.deepEqual(rows, [{ paid_until: '2028-12-20', notice: null, deactivated_at: null }]);
  });

  test('refuses a payment computed from an outdated paid-until date', async () => {
    const result = await record([TECH, 3500, '2027-12-22', null, '2027-12-21', '2028-12-20', '2027-12-20', ADMIN]);
    assert.equal(result.ok, false);
    assert.match(result.error, /subscription changed/);
  });

  test('only the service role records payments', async () => {
    const result = await asAdmin(
      `select public.record_subscription_payment($1, 3500, '2026-12-21', null, '2026-12-21', '2027-12-20', null, $2)`,
      [OTHER, ADMIN],
    );
    assert.equal(result.ok, false);
  });

  test('payments can never be changed or removed, even by the service role', async () => {
    assert.equal((await asService(`update public.subscription_payments set amount = 1`)).ok, false);
    assert.equal((await asService(`delete from public.subscription_payments`)).ok, false);
  });
});

describe('who reads subscriptions and payments', () => {
  test('a technician reads only their own', async () => {
    assert.equal((await asTech(`select technician_id from public.subscriptions`)).rows.length, 1);
    assert.equal((await asTech(`select id from public.subscription_payments`)).rows.length, 2);
    assert.equal((await asOther(`select technician_id from public.subscriptions`)).rows.length, 0);
    assert.equal((await asOther(`select id from public.subscription_payments`)).rows.length, 0);
  });

  test('admins read all of them; inactive users and anon read none', async () => {
    assert.equal((await asAdmin(`select technician_id from public.subscriptions`)).rows.length, 1);
    assert.equal((await asAdmin(`select id from public.subscription_payments`)).rows.length, 2);
    assert.equal((await asInactive(`select technician_id from public.subscriptions`)).rows?.length ?? 0, 0);
    assert.equal((await asAnon(`select technician_id from public.subscriptions`)).rows?.length ?? 0, 0);
    assert.equal((await asAnon(`select id from public.subscription_payments`)).rows?.length ?? 0, 0);
  });

  test('nobody writes them through the api', async () => {
    assert.equal((await asAdmin(`update public.subscriptions set notice = null`)).affected ?? 0, 0);
    assert.equal((await asAdmin(`delete from public.subscriptions`)).affected ?? 0, 0);
    const insert = await asAdmin(
      `insert into public.subscription_payments (technician_id, amount, paid_on, covers_from, covers_until)
       values ($1, 1, '2026-01-01', '2026-01-01', '2026-12-31')`,
      [OTHER],
    );
    assert.equal(insert.ok, false);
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
