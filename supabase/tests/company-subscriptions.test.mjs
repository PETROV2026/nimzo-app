import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { applyMigrationsFrom, createTestDb, createUser, runAs } from './harness.mjs';

const MIGRATION = '20261230233000_company_subscriptions.sql';

const ADMIN = '00000000-0000-0000-0000-0000000000a1';
const ANA = '00000000-0000-0000-0000-0000000000b1';
const BETO = '00000000-0000-0000-0000-0000000000b2';
const CARLA = '00000000-0000-0000-0000-0000000000b3';
const OUTSIDER = '00000000-0000-0000-0000-0000000000c1';

async function createCompany(db, name) {
  const { rows } = await db.query(`insert into public.companies (name) values ($1) returning id`, [name]);
  return rows[0].id;
}

async function createMember(db, id, fullName, companyId) {
  await db.query(
    'insert into auth.users (id, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3)',
    [id, { full_name: fullName }, { role: 'technician', company_id: companyId }],
  );
}

describe('company subscriptions: existing data', () => {
  const SOLO = '00000000-0000-0000-0000-0000000000d1';
  const GONE = '00000000-0000-0000-0000-0000000000d2';
  const FIRST = '00000000-0000-0000-0000-0000000000d3';
  const SECOND = '00000000-0000-0000-0000-0000000000d4';
  let db;
  let shared;

  before(async () => {
    db = await createTestDb({ before: MIGRATION });
    await createUser(db, ADMIN, { fullName: 'Admin Migracion', role: 'admin' });
    await createUser(db, SOLO, { fullName: 'Tecnico Solo' });
    await createUser(db, GONE, { fullName: 'Tecnico Vencido' });
    shared = await createCompany(db, 'Empresa Compartida (demo)');
    await createMember(db, FIRST, 'Primero Compartido', shared);
    await createMember(db, SECOND, 'Segundo Compartido', shared);
    await db.query(`update public.profiles set is_active = false where id = $1`, [GONE]);
    await db.query(
      `insert into public.subscriptions (technician_id, paid_until, notice, deactivated_at) values
         ($1, '2027-06-30', 'due_30', null),
         ($2, '2026-11-30', 'deactivated', now()),
         ($3, '2027-03-31', null, null),
         ($4, '2027-09-30', null, null)`,
      [SOLO, GONE, FIRST, SECOND],
    );
    await db.query(
      `insert into public.subscription_payments
         (technician_id, amount, paid_on, tracking_key, covers_from, covers_until, recorded_by) values
         ($1, 3500, '2026-07-01', 'TRK-MIG-1', '2026-07-01', '2027-06-30', $3),
         ($2, 3500, '2025-12-01', null, '2025-12-01', '2026-11-30', $3)`,
      [SOLO, GONE, ADMIN],
    );
    await applyMigrationsFrom(db, MIGRATION);
  });

  const companyOf = async (id) =>
    (await db.query(`select company_id from public.profiles where id = $1`, [id])).rows[0].company_id;

  test('each subscription moves to the company of its technician with the same date and notice', async () => {
    const { rows } = await db.query(
      `select paid_until::text, notice from public.subscriptions where company_id = $1`,
      [await companyOf(SOLO)],
    );
    assert.deepEqual(rows, [{ paid_until: '2027-06-30', notice: 'due_30' }]);
  });

  test('a technician the job deactivated is remembered, so the next payment reactivates them', async () => {
    const { rows } = await db.query(
      `select deactivated_at is not null as deactivated, deactivated_technicians
       from public.subscriptions where company_id = $1`,
      [await companyOf(GONE)],
    );
    assert.deepEqual(rows, [{ deactivated: true, deactivated_technicians: [GONE] }]);
  });

  test('technicians who already shared a company keep the date paid furthest ahead', async () => {
    const { rows } = await db.query(
      `select paid_until::text from public.subscriptions where company_id = $1`,
      [shared],
    );
    assert.deepEqual(rows, [{ paid_until: '2027-09-30' }]);
  });

  test('payments keep their technician and gain their company', async () => {
    const { rows } = await db.query(
      `select technician_id, company_id from public.subscription_payments order by paid_on`,
    );
    assert.deepEqual(rows, [
      { technician_id: GONE, company_id: await companyOf(GONE) },
      { technician_id: SOLO, company_id: await companyOf(SOLO) },
    ]);
  });
});

describe('company subscriptions', () => {
  let db;
  let company;
  let other;
  const asAdmin = (sql, params) => runAs(db, 'authenticated', ADMIN, sql, params);
  const asAna = (sql, params) => runAs(db, 'authenticated', ANA, sql, params);
  const asBeto = (sql, params) => runAs(db, 'authenticated', BETO, sql, params);
  const asOutsider = (sql, params) => runAs(db, 'authenticated', OUTSIDER, sql, params);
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
    company = await createCompany(db, 'Extintores de Prueba (demo)');
    await createMember(db, ANA, 'Ana Prueba', company);
    await createMember(db, BETO, 'Beto Prueba', company);
    await createMember(db, CARLA, 'Carla Prueba', company);
    await createUser(db, OUTSIDER, { fullName: 'Tecnico de Otra Empresa' });
    other = (await db.query(`select company_id from public.profiles where id = $1`, [OUTSIDER])).rows[0]
      .company_id;
  });

  describe('company price', () => {
    test('admins set, change and clear the price of a company', async () => {
      const insert = await asAdmin(
        `insert into public.company_prices (company_id, price) values ($1, 9000) returning price::text`,
        [company],
      );
      assert.ok(insert.ok, insert.error);
      const update = await asAdmin(`update public.company_prices set price = 8500 where company_id = $1`, [company]);
      assert.equal(update.affected, 1);
      assert.equal((await asAdmin(`select price::text from public.company_prices`)).rows[0].price, '8500.00');
      await asAdmin(`insert into public.company_prices (company_id, price) values ($1, 2000)`, [other]);
      assert.equal((await asAdmin(`delete from public.company_prices where company_id = $1`, [other])).affected, 1);
    });

    test('the price must be more than zero', async () => {
      const result = await asAdmin(`update public.company_prices set price = 0 where company_id = $1`, [company]);
      assert.equal(result.ok, false);
    });

    test('a technician can neither read nor change the price of their company', async () => {
      assert.equal((await asAna(`select price from public.company_prices`)).rows.length, 0);
      assert.equal((await asAna(`update public.company_prices set price = 1`)).affected ?? 0, 0);
      assert.equal((await asAna(`delete from public.company_prices`)).affected ?? 0, 0);
      const insert = await asOutsider(
        `insert into public.company_prices (company_id, price) values ($1, 1)`,
        [other],
      );
      assert.equal(insert.ok, false);
      assert.equal((await asAnon(`select price from public.company_prices`)).ok, false);
    });

    test('an admin without the second factor reads nothing', async () => {
      const result = await runAs(db, 'authenticated', ADMIN, `select price from public.company_prices`, [], {
        aal: 'aal1',
      });
      assert.equal(result.rows.length, 0);
    });
  });

  describe('recording a payment', () => {
    test('one payment covers the whole company', async () => {
      const result = await record([company, 8500, '2026-12-30', 'TRK-EMP-1', '2026-12-30', '2027-12-29', null, ADMIN]);
      assert.ok(result.ok, result.error);
      assert.deepEqual(result.rows[0].result, {
        payment_id: result.rows[0].result.payment_id,
        duplicate: false,
        company_id: company,
        covers_from: '2026-12-30',
        covers_until: '2027-12-29',
      });
      const { rows } = await db.query(
        `select company_id, paid_until::text from public.subscriptions where company_id = $1`,
        [company],
      );
      assert.deepEqual(rows, [{ company_id: company, paid_until: '2027-12-29' }]);
      const payment = await db.query(
        `select technician_id, company_id, recorded_by from public.subscription_payments where tracking_key = 'TRK-EMP-1'`,
      );
      assert.deepEqual(payment.rows, [{ technician_id: null, company_id: company, recorded_by: ADMIN }]);
    });

    test('a repeated tracking key returns the payment and its company', async () => {
      const again = await record([other, 3500, '2026-12-30', 'TRK-EMP-1', '2026-12-30', '2027-12-29', null, ADMIN]);
      assert.ok(again.ok, again.error);
      assert.equal(again.rows[0].result.duplicate, true);
      assert.equal(again.rows[0].result.company_id, company);
      assert.equal((await db.query(`select count(*)::int as n from public.subscription_payments`)).rows[0].n, 1);
    });

    test('a renewal clears the notice and the technicians the job deactivated', async () => {
      await db.query(
        `update public.subscriptions
         set notice = 'deactivated', deactivated_at = now(), deactivated_technicians = array[$2::uuid]
         where company_id = $1`,
        [company, CARLA],
      );
      const result = await record([company, 8500, '2027-12-30', null, '2027-12-30', '2028-12-29', '2027-12-29', ADMIN]);
      assert.ok(result.ok, result.error);
      const { rows } = await db.query(
        `select paid_until::text, notice, deactivated_at, deactivated_technicians
         from public.subscriptions where company_id = $1`,
        [company],
      );
      assert.deepEqual(rows, [
        { paid_until: '2028-12-29', notice: null, deactivated_at: null, deactivated_technicians: [] },
      ]);
    });

    test('refuses a year computed from an outdated paid-until date', async () => {
      const result = await record([company, 8500, '2027-12-30', null, '2027-12-30', '2028-12-29', '2027-12-29', ADMIN]);
      assert.equal(result.ok, false);
      assert.match(result.error, /subscription changed/);
    });

    test('only the service role records payments', async () => {
      const result = await asAdmin(
        `select public.record_subscription_payment($1, 3500, '2026-12-30', null, '2026-12-30', '2027-12-29', null, $2)`,
        [other, ADMIN],
      );
      assert.equal(result.ok, false);
    });

    test('the old per-technician signature is gone', async () => {
      const { rows } = await db.query(
        `select count(*)::int as n from pg_proc where proname = 'record_subscription_payment'`,
      );
      assert.equal(rows[0].n, 1);
    });
  });

  describe('who reads subscriptions and payments', () => {
    test('every technician of the company reads its subscription; other companies do not', async () => {
      const select = `select company_id from public.subscriptions`;
      assert.deepEqual((await asAna(select)).rows, [{ company_id: company }]);
      assert.deepEqual((await asBeto(select)).rows, [{ company_id: company }]);
      assert.equal((await asOutsider(select)).rows.length, 0);
      assert.equal((await asAnon(select)).ok, false);
    });

    test('payments, with their amounts, are only for admins', async () => {
      assert.equal((await asAna(`select id from public.subscription_payments`)).rows.length, 0);
      assert.equal((await asAdmin(`select id from public.subscription_payments`)).rows.length, 2);
    });

    test('nobody writes subscriptions or payments through the api', async () => {
      assert.equal((await asAdmin(`update public.subscriptions set notice = null`)).affected ?? 0, 0);
      assert.equal((await asAna(`update public.subscriptions set paid_until = '2099-01-01'`)).affected ?? 0, 0);
      const insert = await asAdmin(
        `insert into public.subscription_payments (company_id, amount, paid_on, covers_from, covers_until)
         values ($1, 1, '2026-01-01', '2026-01-01', '2026-12-31')`,
        [other],
      );
      assert.equal(insert.ok, false);
      assert.equal((await asService(`update public.subscription_payments set amount = 1`)).ok, false);
      assert.equal((await asService(`delete from public.subscription_payments`)).ok, false);
    });
  });
});
