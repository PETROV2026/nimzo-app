/*
 * Migration: company subscriptions
 *
 * Purpose:
 *   - the company pays the annual subscription, whatever the number of its technicians (issue
 *     #229). one paid-until date covers every technician of the company, and a technician added
 *     mid-year needs no new payment.
 *   - the price is editable per company: billing_settings.price stays the base price, and
 *     public.company_prices holds the price negotiated with a single company. it is a separate
 *     table because technicians can read their own company row.
 *
 * Affected objects:
 *   - new table public.company_prices (rls enabled; only admins read and write it)
 *   - public.subscriptions: keyed by company_id instead of technician_id; new column
 *     deactivated_technicians
 *   - public.subscription_payments: new column company_id; technician_id becomes optional
 *   - public.record_subscription_payment(...): takes the company instead of the technician
 *
 * Notes:
 *   - every subscription moves to the company of its technician with the same paid_until. if
 *     several technicians already shared a company, the date paid furthest ahead is kept.
 *   - deactivated_technicians lists the accounts the daily job deactivated for lack of payment,
 *     so the next payment reactivates them and not the ones an admin deactivated by hand.
 *   - payments keep the technician they were registered for; new payments leave it empty. only
 *     admins read payments now: their amounts reveal the price of the company.
 *   - changing a price never alters registered payments; it applies from the next one.
 */

-- ---------------------------------------------------------------------------
-- company_prices
-- ---------------------------------------------------------------------------
create table public.company_prices (
  company_id uuid primary key references public.companies (id) on delete restrict,
  price numeric(10, 2) not null check (price > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.company_prices is 'Annual subscription price negotiated with a company. Without a row the company pays billing_settings.price. Only admins read it.';

create trigger company_prices_set_updated_at
before update on public.company_prices
for each row
execute function private.set_updated_at();

alter table public.company_prices enable row level security;

create policy "Administrators can view company prices"
on public.company_prices for select to authenticated
using ((select private.is_admin()));

create policy "Administrators can set company prices"
on public.company_prices for insert to authenticated
with check ((select private.is_admin()));

create policy "Administrators can change company prices"
on public.company_prices for update to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

create policy "Administrators can clear company prices"
on public.company_prices for delete to authenticated
using ((select private.is_admin()));

revoke all on public.company_prices from anon;

-- ---------------------------------------------------------------------------
-- subscriptions: one per company
-- ---------------------------------------------------------------------------
alter table public.subscriptions
  add column company_id uuid references public.companies (id) on delete restrict,
  add column deactivated_technicians uuid[] not null default '{}';

update public.subscriptions s
set company_id = p.company_id,
  deactivated_technicians = case
    when s.deactivated_at is not null and not p.is_active then array[s.technician_id]
    else '{}'::uuid[]
  end
from public.profiles p
where p.id = s.technician_id;

-- technicians who already shared a company: the kept row remembers every account the job
-- deactivated, then the rows paid less far ahead are removed.
update public.subscriptions s
set deactivated_technicians = merged.ids
from (
  select company_id, array_agg(distinct technician) as ids
  from public.subscriptions, unnest(deactivated_technicians) as technician
  group by company_id
) merged
where merged.company_id = s.company_id;

delete from public.subscriptions s
using public.subscriptions kept
where kept.company_id = s.company_id
  and (
    kept.paid_until > s.paid_until
    or (kept.paid_until = s.paid_until and kept.technician_id > s.technician_id)
  );

drop policy "Technicians can view their own subscription" on public.subscriptions;

alter table public.subscriptions drop constraint subscriptions_pkey;
alter table public.subscriptions alter column company_id set not null;
alter table public.subscriptions add primary key (company_id);
alter table public.subscriptions drop column technician_id;

comment on table public.subscriptions is 'Annual subscription of each company that paid by transfer: one paid-until date for all its technicians. Written only by the subscriptions and subscription-jobs edge functions.';
comment on column public.subscriptions.deactivated_at is 'When the daily job deactivated the technicians of the company for lack of payment.';
comment on column public.subscriptions.deactivated_technicians is 'Technicians the daily job deactivated for lack of payment; the next payment reactivates them. Cleared when a payment is registered.';

create policy "Technicians can view the subscription of their company"
on public.subscriptions for select to authenticated
using (company_id = (select private.current_company_id()));

-- ---------------------------------------------------------------------------
-- subscription_payments: paid by the company
-- ---------------------------------------------------------------------------
alter table public.subscription_payments
  add column company_id uuid references public.companies (id) on delete restrict;

update public.subscription_payments sp
set company_id = p.company_id
from public.profiles p
where p.id = sp.technician_id;

alter table public.subscription_payments alter column company_id set not null;
alter table public.subscription_payments alter column technician_id drop not null;

alter table public.subscription_payments drop constraint subscription_payments_technician_id_fkey;
alter table public.subscription_payments
  add constraint subscription_payments_technician_id_fkey
  foreign key (technician_id) references public.profiles (id) on delete set null;

create index subscription_payments_company_id_idx on public.subscription_payments (company_id);

comment on column public.subscription_payments.company_id is 'Company whose subscription the payment extends.';
comment on column public.subscription_payments.technician_id is 'Technician the payment was registered for, before subscriptions belonged to companies. Empty for newer payments.';

drop policy "Technicians can view their own payments" on public.subscription_payments;

-- ---------------------------------------------------------------------------
-- record_subscription_payment: for a company
-- ---------------------------------------------------------------------------
drop function public.record_subscription_payment(uuid, numeric, date, text, date, date, date, uuid);

create function public.record_subscription_payment(
  target_company uuid,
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
        'company_id', existing.company_id,
        'covers_from', existing.covers_from,
        'covers_until', existing.covers_until
      );
    end if;
  end if;

  select s.paid_until into current_paid_until
  from public.subscriptions s
  where s.company_id = target_company
  for update;

  if current_paid_until is distinct from expected_paid_until then
    raise exception 'subscription changed: paid until % instead of %', current_paid_until, expected_paid_until;
  end if;

  insert into public.subscription_payments
    (company_id, amount, paid_on, tracking_key, covers_from, covers_until, recorded_by)
  values
    (target_company, payment_amount, payment_date, payment_tracking_key, year_from, year_until, admin_id)
  returning id into new_payment_id;

  insert into public.subscriptions (company_id, paid_until)
  values (target_company, year_until)
  on conflict (company_id) do update
    set paid_until = excluded.paid_until,
      notice = null,
      deactivated_at = null,
      deactivated_technicians = '{}';

  return jsonb_build_object(
    'payment_id', new_payment_id,
    'duplicate', false,
    'company_id', target_company,
    'covers_from', year_from,
    'covers_until', year_until
  );
end;
$$;

comment on function public.record_subscription_payment(uuid, numeric, date, text, date, date, date, uuid) is 'Records a payment of a company and moves its paid-until date, in one transaction. Returns the existing payment for a repeated tracking key, and fails if the paid-until date changed since the caller computed the year.';

revoke execute on function public.record_subscription_payment(uuid, numeric, date, text, date, date, date, uuid) from public, anon, authenticated;
grant execute on function public.record_subscription_payment(uuid, numeric, date, text, date, date, date, uuid) to service_role;
