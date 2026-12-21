/*
 * Migration: bank transfer subscriptions
 *
 * Purpose:
 *   - technicians pay the annual subscription by spei transfer to the company account, with no
 *     provider fees. an admin registers each payment from the panel through the subscriptions edge
 *     function, which creates or extends the account.
 *   - public.billing_settings holds the price and the bank data shown on the public /contratar page
 *     and in the reminder emails.
 *   - public.subscriptions keeps the paid-until date of each technician and the last notice the
 *     daily job sent.
 *   - public.subscription_payments records every registered payment and never changes.
 *   - a daily pg_cron job calls the subscription-jobs edge function, which sends the reminders and
 *     deactivates accounts after the grace period.
 *
 * Affected objects:
 *   - new types: public.subscription_notice
 *   - new tables: public.billing_settings, public.subscriptions, public.subscription_payments
 *   - new function: public.record_subscription_payment(...)
 *   - new cron job: subscription-jobs (only where pg_cron and pg_net exist)
 *
 * Notes:
 *   - billing_settings has exactly one row. anyone can read it, anon included, because /contratar is
 *     public. only admins update it. empty bank fields mean "not configured yet".
 *   - subscriptions and payments are read by admins and by their own technician. only the service
 *     role writes them, through record_subscription_payment and the daily job.
 *   - payments cannot be updated or deleted by anyone, the service role included.
 *   - the cron job reads the project url and the job secret from supabase vault (secrets named
 *     project_url and subscription_jobs_secret), created once by the software lead.
 */

create type public.subscription_notice as enum ('due_30', 'due_7', 'expired', 'deactivated');

comment on type public.subscription_notice is 'Last subscription notice emailed to a technician by the daily job.';

create table public.billing_settings (
  id boolean primary key default true check (id),
  price numeric(10, 2) not null check (price > 0),
  bank text not null default '',
  beneficiary text not null default '',
  clabe text not null default '' check (clabe = '' or clabe ~ '^[0-9]{18}$'),
  whatsapp text not null default '' check (whatsapp = '' or whatsapp ~ '^[0-9]{10}$'),
  updated_at timestamptz not null default now()
);

comment on table public.billing_settings is 'Price and bank data for the annual subscription. Exactly one row.';
comment on column public.billing_settings.clabe is 'CLABE of the company account that receives the transfers (18 digits).';
comment on column public.billing_settings.whatsapp is 'WhatsApp number (10 digits, Mexico) where technicians send their payment receipt.';

insert into public.billing_settings (price) values (3500);

create trigger billing_settings_set_updated_at
before update on public.billing_settings
for each row
execute function private.set_updated_at();

alter table public.billing_settings enable row level security;

create policy "Anyone can view the billing settings"
on public.billing_settings for select to anon, authenticated
using (true);

create policy "Administrators can update the billing settings"
on public.billing_settings for update to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

revoke insert, delete on public.billing_settings from anon, authenticated;
revoke update on public.billing_settings from anon;

create table public.subscriptions (
  technician_id uuid primary key references public.profiles (id) on delete cascade,
  paid_until date not null,
  notice public.subscription_notice,
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.subscriptions is 'Annual subscription of each technician who paid by transfer. Written only by the subscriptions and subscription-jobs edge functions.';
comment on column public.subscriptions.paid_until is 'Last day covered by the registered payments (Mexico City date).';
comment on column public.subscriptions.notice is 'Last notice the daily job emailed; cleared when a payment is registered.';
comment on column public.subscriptions.deactivated_at is 'When the daily job deactivated the account for lack of payment.';

create trigger subscriptions_set_updated_at
before update on public.subscriptions
for each row
execute function private.set_updated_at();

alter table public.subscriptions enable row level security;

create policy "Technicians can view their own subscription"
on public.subscriptions for select to authenticated
using (
  (select private.current_user_role()) = 'technician'
  and technician_id = (select auth.uid())
);

create policy "Administrators can view all subscriptions"
on public.subscriptions for select to authenticated
using ((select private.is_admin()));

revoke all on public.subscriptions from anon;
revoke insert, update, delete on public.subscriptions from authenticated;

create table public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references public.profiles (id) on delete cascade,
  amount numeric(10, 2) not null check (amount > 0),
  paid_on date not null,
  tracking_key text unique,
  covers_from date not null,
  covers_until date not null,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (covers_until > covers_from)
);

comment on table public.subscription_payments is 'Every subscription payment registered by an admin. Never updated or deleted.';
comment on column public.subscription_payments.tracking_key is 'SPEI tracking key (clave de rastreo), when the admin entered it. Prevents registering a payment twice.';
comment on column public.subscription_payments.recorded_by is 'Admin who registered the payment.';

create index subscription_payments_technician_id_idx on public.subscription_payments (technician_id);
create index subscription_payments_recorded_by_idx on public.subscription_payments (recorded_by);

alter table public.subscription_payments enable row level security;

create policy "Technicians can view their own payments"
on public.subscription_payments for select to authenticated
using (
  (select private.current_user_role()) = 'technician'
  and technician_id = (select auth.uid())
);

create policy "Administrators can view all payments"
on public.subscription_payments for select to authenticated
using ((select private.is_admin()));

revoke all on public.subscription_payments from anon;
revoke insert, update, delete on public.subscription_payments from authenticated;
revoke update, delete on public.subscription_payments from service_role;

create or replace function public.record_subscription_payment(
  target_technician uuid,
  payment_amount numeric,
  payment_date date,
  payment_tracking_key text,
  year_from date,
  year_until date,
  expected_paid_until date,
  admin_id uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  existing public.subscription_payments;
  current_paid_until date;
  new_payment_id uuid;
begin
  if payment_tracking_key is not null then
    select * into existing
    from public.subscription_payments p
    where p.tracking_key = payment_tracking_key;
    if found then
      return jsonb_build_object(
        'payment_id', existing.id,
        'duplicate', true,
        'technician_id', existing.technician_id,
        'covers_from', existing.covers_from,
        'covers_until', existing.covers_until
      );
    end if;
  end if;

  select s.paid_until into current_paid_until
  from public.subscriptions s
  where s.technician_id = target_technician
  for update;

  if current_paid_until is distinct from expected_paid_until then
    raise exception 'subscription changed: paid until % instead of %', current_paid_until, expected_paid_until;
  end if;

  insert into public.subscription_payments
    (technician_id, amount, paid_on, tracking_key, covers_from, covers_until, recorded_by)
  values
    (target_technician, payment_amount, payment_date, payment_tracking_key, year_from, year_until, admin_id)
  returning id into new_payment_id;

  insert into public.subscriptions (technician_id, paid_until)
  values (target_technician, year_until)
  on conflict (technician_id) do update
    set paid_until = excluded.paid_until, notice = null, deactivated_at = null;

  return jsonb_build_object(
    'payment_id', new_payment_id,
    'duplicate', false,
    'technician_id', target_technician,
    'covers_from', year_from,
    'covers_until', year_until
  );
end;
$$;

comment on function public.record_subscription_payment(uuid, numeric, date, text, date, date, date, uuid) is 'Records a payment and moves the paid-until date, in one transaction. Returns the existing payment for a repeated tracking key, and fails if the paid-until date changed since the caller computed the year.';

revoke execute on function public.record_subscription_payment(uuid, numeric, date, text, date, date, date, uuid) from public, anon, authenticated;
grant execute on function public.record_subscription_payment(uuid, numeric, date, text, date, date, date, uuid) to service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
    and exists (select 1 from pg_available_extensions where name = 'pg_net')
  then
    create extension if not exists pg_cron;
    create extension if not exists pg_net with schema extensions;
    perform cron.schedule(
      'subscription-jobs',
      '0 14 * * *',
      $job$
        select net.http_post(
          url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
            || '/functions/v1/subscription-jobs',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || (
              select decrypted_secret from vault.decrypted_secrets where name = 'subscription_jobs_secret'
            )
          ),
          body := '{}'::jsonb,
          timeout_milliseconds := 60000
        );
      $job$
    );
  end if;
end;
$$;
