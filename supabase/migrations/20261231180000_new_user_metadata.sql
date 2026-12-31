/*
 * Migration: new user metadata
 *
 * Purpose:
 *   - supabase auth creates a user in two steps inside one transaction: it inserts the row with
 *     only the provider in raw_app_meta_data, then updates it with the app_metadata the caller
 *     sent. private.handle_new_user() runs on the insert, so it never saw app_metadata.role or
 *     app_metadata.company_id: technicians registered for a company got a company of one, and an
 *     admin created through auth would have become a technician.
 *   - a new trigger applies the role and the company when that update arrives, only while the
 *     profile is being created, and removes the company of one it no longer needs.
 *   - technicians who already landed in a company of one this way move to the company they were
 *     registered for.
 *
 * Affected objects:
 *   - new function + trigger private.apply_new_user_metadata() on auth.users
 *   - private.keep_profile_role(): the role can be set while the profile is being created
 *
 * Notes:
 *   - "while the profile is being created" means in the same transaction: profiles.created_at is
 *     now(). any later change of app_metadata moves neither the role nor the company.
 *   - only a company of one created in that same transaction is removed.
 *   - the repair moves a technician only when their current company has nobody else and no
 *     clients, reports, subscription, payments, price or logo.
 */

-- ---------------------------------------------------------------------------
-- the role can be set only while the profile is being created
-- ---------------------------------------------------------------------------
create or replace function private.keep_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and old.created_at is distinct from now() then
    raise exception 'the role of an account cannot change; create another account'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function private.keep_profile_role() is 'Keeps the role of a profile from changing after the transaction that created it.';

revoke execute on function private.keep_profile_role() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- app_metadata that supabase auth writes after the insert
-- ---------------------------------------------------------------------------
create or replace function private.apply_new_user_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  created public.profiles;
  wanted_role public.user_role;
  wanted_company uuid;
begin
  select * into created
  from public.profiles p
  where p.id = new.id and p.created_at = now();

  if not found then
    return new;
  end if;

  wanted_role := coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, created.role);
  wanted_company := case
    when wanted_role = 'admin' then null
    else coalesce((new.raw_app_meta_data ->> 'company_id')::uuid, created.company_id)
  end;

  if wanted_role is distinct from created.role or wanted_company is distinct from created.company_id then
    update public.profiles
    set role = wanted_role, company_id = wanted_company
    where id = new.id;

    delete from public.companies c
    where c.id = created.company_id
      and c.id is distinct from wanted_company
      and c.created_at = now()
      and not exists (select 1 from public.profiles p where p.company_id = c.id);
  end if;

  return new;
end;
$$;

comment on function private.apply_new_user_metadata() is 'Applies app_metadata.role and app_metadata.company_id, which supabase auth writes after inserting a user, to the profile created in the same transaction.';

revoke execute on function private.apply_new_user_metadata() from public, anon, authenticated;

create trigger on_auth_user_metadata_updated
after update of raw_app_meta_data on auth.users
for each row
when (old.raw_app_meta_data is distinct from new.raw_app_meta_data)
execute function private.apply_new_user_metadata();

-- ---------------------------------------------------------------------------
-- repair: technicians who got a company of one instead of the company asked for
-- ---------------------------------------------------------------------------
create temporary table misplaced_technicians as
select p.id as profile_id, p.company_id as old_company, (u.raw_app_meta_data ->> 'company_id')::uuid as wanted_company
from public.profiles p
join auth.users u on u.id = p.id
where p.role = 'technician'
  and u.raw_app_meta_data ? 'company_id'
  and (u.raw_app_meta_data ->> 'company_id')::uuid is distinct from p.company_id
  and exists (select 1 from public.companies c where c.id = (u.raw_app_meta_data ->> 'company_id')::uuid)
  and not exists (select 1 from public.profiles other where other.company_id = p.company_id and other.id <> p.id)
  and not exists (select 1 from public.clients x where x.company_id = p.company_id)
  and not exists (select 1 from public.reports x where x.company_id = p.company_id)
  and not exists (select 1 from public.subscriptions x where x.company_id = p.company_id)
  and not exists (select 1 from public.subscription_payments x where x.company_id = p.company_id)
  and not exists (select 1 from public.company_prices x where x.company_id = p.company_id)
  and not exists (select 1 from public.companies c where c.id = p.company_id and c.logo_path is not null);

update public.profiles p
set company_id = m.wanted_company
from misplaced_technicians m
where p.id = m.profile_id;

delete from public.companies c
using misplaced_technicians m
where c.id = m.old_company;

drop table misplaced_technicians;
