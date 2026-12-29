/*
 * Migration: companies
 *
 * Purpose:
 *   - nimzo is sold to companies: teams of technicians that will share clients, reports and
 *     observations. this migration adds the company and makes every technician belong to exactly
 *     one. it does not change what anyone can see yet: catalogs and reports keep their
 *     technician-based policies until the next migrations (issues #226 and #227).
 *   - the independent technician is a company of one. every existing technician gets their own
 *     company, so nobody gains or loses access.
 *
 * Affected objects:
 *   - new table public.companies (rls enabled; technicians read their own, admins read and write all)
 *   - new column public.profiles.company_id, required for technicians and null for admins
 *   - new function private.new_company_for_profile(text, text)
 *   - new function + trigger private.assign_profile_company() on public.profiles
 *   - function private.handle_new_user() now reads app_metadata.company_id
 *   - function private.protect_profile_privileges() now also guards company_id
 *   - new function private.current_company_id(), for the policies of the next migrations
 *
 * Notes:
 *   - the account-creation paths (admin-users and subscriptions edge functions) keep working
 *     unchanged: a technician created without app_metadata.company_id gets a new company of one.
 *   - a technician created with app_metadata.company_id joins that company; an unknown id makes
 *     the account creation fail on the foreign key instead of creating a company silently.
 *   - companies are never deleted through the api; deactivate them with is_active.
 *   - the company price is not stored here: technicians and admins query as the same role, so it
 *     lives in an admin-only billing table (issue #229).
 */

-- ---------------------------------------------------------------------------
-- companies
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  contact_email text,
  contact_phone text,
  logo_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.companies is 'A company whose technicians share clients, reports and observations. An independent technician is a company of one.';
comment on column public.companies.contact_email is 'Where billing and subscription notices for the company go.';
comment on column public.companies.logo_path is 'Path of the company logo inside the private company-logos bucket, printed in the report pdf header.';
comment on column public.companies.is_active is 'Inactive companies are kept for history; companies are never deleted.';

create trigger companies_set_updated_at
before update on public.companies
for each row
execute function private.set_updated_at();

alter table public.companies enable row level security;

-- ---------------------------------------------------------------------------
-- company of one: created for a technician who arrives without a company.
-- ---------------------------------------------------------------------------
create or replace function private.new_company_for_profile(full_name text, email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  company_id uuid;
begin
  insert into public.companies (name, contact_email)
  values (
    coalesce(nullif(trim(full_name), ''), nullif(trim(email), ''), 'Empresa sin nombre'),
    email
  )
  returning id into company_id;
  return company_id;
end;
$$;

comment on function private.new_company_for_profile(text, text) is 'Creates a company of one for a technician, named after them, and returns its id.';

revoke execute on function private.new_company_for_profile(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- profiles.company_id
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column company_id uuid references public.companies (id) on delete restrict;

comment on column public.profiles.company_id is 'Company the technician belongs to. Required for technicians, null for admins. Only admins change it.';

create index profiles_company_id_idx on public.profiles (company_id);

-- keeps company_id consistent with the role on every insert and role change:
-- admins never have a company, and a technician without one gets a company of one.
-- the trigger name sorts before profiles_protect_privileges, so it runs first.
create or replace function private.assign_profile_company()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'admin' then
    new.company_id := null;
  elsif new.company_id is null then
    new.company_id := private.new_company_for_profile(new.full_name, new.email);
  end if;
  return new;
end;
$$;

revoke execute on function private.assign_profile_company() from public, anon, authenticated;

create trigger profiles_assign_company
before insert or update of role, company_id on public.profiles
for each row
execute function private.assign_profile_company();

-- backfill: every existing technician, active or not, gets their own company.
update public.profiles
set company_id = private.new_company_for_profile(full_name, email)
where role = 'technician' and company_id is null;

alter table public.profiles
  add constraint profiles_company_matches_role check ((role = 'technician') = (company_id is not null));

-- ---------------------------------------------------------------------------
-- new accounts: app_metadata.company_id joins an existing company.
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role, email, company_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'technician'),
    new.email,
    (new.raw_app_meta_data ->> 'company_id')::uuid
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- only administrators change a profile's company.
-- ---------------------------------------------------------------------------
create or replace function private.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
    and (new.email is distinct from old.email or new.last_sign_in_at is distinct from old.last_sign_in_at)
  then
    raise exception 'email and last_sign_in_at come from auth.users and cannot be edited'
      using errcode = '42501';
  end if;
  if (select auth.uid()) is not null
    and not private.is_admin()
    and (
      new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.company_id is distinct from old.company_id
    )
  then
    raise exception 'only administrators can change role, is_active or company_id'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- helper for policies: the company of the signed-in technician.
-- ---------------------------------------------------------------------------
create or replace function private.current_company_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select profiles.company_id
  from public.profiles
  where profiles.id = (select auth.uid()) and profiles.is_active;
$$;

comment on function private.current_company_id() is 'Company of the signed-in user, or null for admins and users without an active profile.';

revoke execute on function private.current_company_id() from public, anon;
grant execute on function private.current_company_id() to authenticated;

-- ---------------------------------------------------------------------------
-- policies
-- ---------------------------------------------------------------------------
-- a technician reads only the company they belong to.
create policy "Technicians can view their own company"
on public.companies for select to authenticated
using (id = (select private.current_company_id()));

create policy "Administrators can view all companies"
on public.companies for select to authenticated
using ((select private.is_admin()));

create policy "Administrators can create companies"
on public.companies for insert to authenticated
with check ((select private.is_admin()));

create policy "Administrators can update companies"
on public.companies for update to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

-- no delete policy: deactivate companies with is_active.

revoke all on public.companies from anon;
