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

before(async () => {
  db = await createTestDb();
  await createUser(db, ADMIN, { fullName: 'Admin Suscripciones', role: 'admin' });
  await createUser(db, TECH, { fullName: 'Tecnico Suscrito' });
  await createUser(db, OTHER, { fullName: 'Otro Tecnico' });
  await createUser(db, INACTIVE, { fullName: 'Tecnico Inactivo' });
  await db.query(`update public.profiles set is_active = false where id = $1`, [INACTIVE]);
  await db.query(
    `insert into public.subscriptions
       (technician_id, stripe_customer_id, stripe_subscription_id, status, current_period_end, status_at)
     values ($1, 'cus_fake_1', 'sub_fake_1', 'active', now() + interval '1 year', now())`,
    [TECH],
  );
});

describe('subscriptions', () => {
  test('a technician reads only their own subscription', async () => {
    const own = await asTech(`select stripe_subscription_id from public.subscriptions`);
    assert.deepEqual(own.rows, [{ stripe_subscription_id: 'sub_fake_1' }]);
    const other = await asOther(`select stripe_subscription_id from public.subscriptions`);
    assert.equal(other.rows.length, 0);
  });

  test('admins read every subscription', async () => {
    const result = await asAdmin(`select technician_id from public.subscriptions`);
    assert.equal(result.rows.length, 1);
  });

  test('nobody writes subscriptions through the api', async () => {
    const insert = await asOther(
      `insert into public.subscriptions (technician_id, stripe_customer_id, stripe_subscription_id, status, status_at)
       values ($1, 'cus_fake_2', 'sub_fake_2', 'active', now())`,
      [OTHER],
    );
    assert.equal(insert.ok, false);
    const update = await asTech(`update public.subscriptions set status = 'active'`);
    assert.equal(update.affected ?? 0, 0);
    const adminUpdate = await asAdmin(`update public.subscriptions set status = 'canceled'`);
    assert.equal(adminUpdate.affected ?? 0, 0);
    const adminDelete = await asAdmin(`delete from public.subscriptions`);
    assert.equal(adminDelete.affected ?? 0, 0);
  });

  test('anon cannot read subscriptions', async () => {
    const result = await runAs(db, 'anon', null, `select technician_id from public.subscriptions`);
    assert.equal(result.rows?.length ?? 0, 0);
  });

  test('only accepts the stripe status codes', async () => {
    const result = await asService(`update public.subscriptions set status = 'vencida' where technician_id = $1`, [
      TECH,
    ]);
    assert.equal(result.ok, false);
  });
});

describe('stripe webhook events', () => {
  test('the service role claims an event only once and can release it', async () => {
    const first = await asService(`select public.claim_stripe_event('evt_fake_1', 'checkout.session.completed') as claimed`);
    assert.ok(first.ok, first.error);
    assert.equal(first.rows[0].claimed, true);
    const again = await asService(`select public.claim_stripe_event('evt_fake_1', 'checkout.session.completed') as claimed`);
    assert.equal(again.rows[0].claimed, false);
    await asService(`select public.release_stripe_event('evt_fake_1')`);
    const afterRelease = await asService(
      `select public.claim_stripe_event('evt_fake_1', 'checkout.session.completed') as claimed`,
    );
    assert.equal(afterRelease.rows[0].claimed, true);
  });

  test('signed-in users cannot claim, release or read events', async () => {
    const claim = await asAdmin(`select public.claim_stripe_event('evt_fake_2', 'x')`);
    assert.equal(claim.ok, false);
    const release = await asAdmin(`select public.release_stripe_event('evt_fake_1')`);
    assert.equal(release.ok, false);
    const read = await asAdmin(`select id from public.stripe_webhook_events`);
    assert.equal(read.rows?.length ?? 0, 0);
  });
});

describe('app-releases bucket', () => {
  test('is private and accepts only android packages up to 150 MB', async () => {
    const { rows } = await db.query(
      `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'app-releases'`,
    );
    assert.deepEqual(rows[0], {
      public: false,
      file_size_limit: 157286400,
      allowed_mime_types: ['application/vnd.android.package-archive'],
    });
  });

  test('only admins upload, replace and remove releases', async () => {
    const techInsert = await asTech(`insert into storage.objects (bucket_id, name) values ('app-releases', 'android/x.apk')`);
    assert.equal(techInsert.ok, false);
    const adminInsert = await asAdmin(
      `insert into storage.objects (bucket_id, name) values ('app-releases', 'android/nimzo.apk') returning id`,
    );
    assert.ok(adminInsert.ok, adminInsert.error);
    const techUpdate = await asTech(`update storage.objects set name = name where bucket_id = 'app-releases'`);
    assert.equal(techUpdate.affected ?? 0, 0);
    const adminUpdate = await asAdmin(`update storage.objects set name = name where bucket_id = 'app-releases'`);
    assert.equal(adminUpdate.affected, 1);
    const techDelete = await asTech(`delete from storage.objects where bucket_id = 'app-releases'`);
    assert.equal(techDelete.affected ?? 0, 0);
  });

  test('active technicians and admins can read the release; inactive users and anon cannot', async () => {
    const select = `select name from storage.objects where bucket_id = 'app-releases'`;
    assert.equal((await asTech(select)).rows.length, 1);
    assert.equal((await asAdmin(select)).rows.length, 1);
    assert.equal((await asInactive(select)).rows?.length ?? 0, 0);
    assert.equal((await runAs(db, 'anon', null, select)).rows?.length ?? 0, 0);
  });

  test('admins can remove a release', async () => {
    const removed = await asAdmin(`delete from storage.objects where bucket_id = 'app-releases'`);
    assert.equal(removed.affected, 1);
  });
});
