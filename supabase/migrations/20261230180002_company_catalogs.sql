/*
 * Migration: company catalogs
 *
 * Purpose:
 *   - technicians of the same company read and edit the same clients, branches, systems and service
 *     packages (issue #226). the company decides access; technician_id now records who created the row.
 *   - when two devices edit the same row offline, the most recent edit wins.
 *
 * Affected objects:
 *   - new column company_id on public.clients, public.branches, public.systems,
 *     public.service_packages and public.service_package_forms, with an index each
 *   - redefined function private.set_catalog_owner()
 *   - new function private.set_catalog_updated_at(), replacing private.set_updated_at() on the
 *     catalog tables that have updated_at
 *   - technician policies on the five tables, rewritten around the company
 *
 * Notes:
 *   - existing rows get the company of their technician. the backfill runs with the catalog triggers
 *     disabled so updated_at keeps its value.
 *   - company_id comes from the parent row (children) or from the creator (clients) and never changes.
 *   - the mobile app uploads with an upsert. its before insert triggers and the insert policy run on
 *     the proposed row even when the row already exists, so for an existing id the trigger only copies
 *     the stored company_id and skips the creator checks; the update checks and policies apply. a
 *     colleague can still edit the rows of a technician who was deactivated or moved, and the rule
 *     that technicians create rows in their own name lives in the trigger, not in the policy.
 *   - an upload that sets updated_at keeps it as the time of the edit (never later than now) and is
 *     ignored when it is older than the stored one. an upload without it is stamped with now(), as
 *     before; the app starts sending it in issue #231.
 *   - the mobile app keeps downloading by technician_id until issue #231.
 */

-- ---------------------------------------------------------------------------
-- company_id, backfilled from the technician who created each row
-- ---------------------------------------------------------------------------
alter table public.clients add column company_id uuid;
alter table public.branches add column company_id uuid;
alter table public.systems add column company_id uuid;
alter table public.service_packages add column company_id uuid;
alter table public.service_package_forms add column company_id uuid;

alter table public.clients disable trigger clients_set_owner;
alter table public.clients disable trigger clients_set_updated_at;
alter table public.branches disable trigger branches_set_owner;
alter table public.branches disable trigger branches_set_updated_at;
alter table public.systems disable trigger systems_set_owner;
alter table public.systems disable trigger systems_set_updated_at;
alter table public.service_packages disable trigger service_packages_set_owner;
alter table public.service_packages disable trigger service_packages_set_updated_at;
alter table public.service_package_forms disable trigger service_package_forms_set_owner;
alter table public.service_package_forms disable trigger service_package_forms_check_system;

update public.clients c set company_id = p.company_id from public.profiles p where p.id = c.technician_id;
update public.branches c set company_id = p.company_id from public.profiles p where p.id = c.technician_id;
update public.systems c set company_id = p.company_id from public.profiles p where p.id = c.technician_id;
update public.service_packages c set company_id = p.company_id from public.profiles p where p.id = c.technician_id;
update public.service_package_forms c set company_id = p.company_id from public.profiles p where p.id = c.technician_id;

alter table public.clients enable trigger clients_set_owner;
alter table public.clients enable trigger clients_set_updated_at;
alter table public.branches enable trigger branches_set_owner;
alter table public.branches enable trigger branches_set_updated_at;
alter table public.systems enable trigger systems_set_owner;
alter table public.systems enable trigger systems_set_updated_at;
alter table public.service_packages enable trigger service_packages_set_owner;
alter table public.service_packages enable trigger service_packages_set_updated_at;
alter table public.service_package_forms enable trigger service_package_forms_set_owner;
alter table public.service_package_forms enable trigger service_package_forms_check_system;

alter table public.clients
  alter column company_id set not null,
  add constraint clients_company_id_fkey foreign key (company_id) references public.companies (id) on delete restrict;
alter table public.branches
  alter column company_id set not null,
  add constraint branches_company_id_fkey foreign key (company_id) references public.companies (id) on delete restrict;
alter table public.systems
  alter column company_id set not null,
  add constraint systems_company_id_fkey foreign key (company_id) references public.companies (id) on delete restrict;
alter table public.service_packages
  alter column company_id set not null,
  add constraint service_packages_company_id_fkey foreign key (company_id) references public.companies (id) on delete restrict;
alter table public.service_package_forms
  alter column company_id set not null,
  add constraint service_package_forms_company_id_fkey foreign key (company_id) references public.companies (id) on delete restrict;

create index clients_company_id_idx on public.clients (company_id);
create index branches_company_id_idx on public.branches (company_id);
create index systems_company_id_idx on public.systems (company_id);
create index service_packages_company_id_idx on public.service_packages (company_id);
create index service_package_forms_company_id_idx on public.service_package_forms (company_id);

comment on column public.clients.company_id is 'Company whose technicians can see and edit the row. Children copy it from their parent. It never changes.';
comment on column public.clients.technician_id is 'Technician who created the row. Access is decided by company_id.';

-- ---------------------------------------------------------------------------
-- owner trigger
-- ---------------------------------------------------------------------------
create or replace function private.set_catalog_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_company uuid;
  parent_technician uuid;
  existing_company uuid;
  target_company uuid;
begin
  if tg_table_name = 'branches' then
    select company_id, technician_id into parent_company, parent_technician
    from public.clients where id = new.client_id;
  elsif tg_table_name in ('systems', 'service_packages') then
    select company_id, technician_id into parent_company, parent_technician
    from public.branches where id = new.branch_id;
  elsif tg_table_name = 'service_package_forms' then
    select company_id, technician_id into parent_company, parent_technician
    from public.service_packages where id = new.package_id;
  end if;

  if tg_op = 'UPDATE' then
    if new.technician_id is distinct from old.technician_id
      or new.company_id is distinct from old.company_id
    then
      raise exception 'the creator and the company of a catalog row cannot change'
        using errcode = '42501';
    end if;
    if tg_table_name <> 'clients' and parent_company is distinct from new.company_id then
      raise exception 'a catalog row must belong to the company of its parent'
        using errcode = '23514';
    end if;
    return new;
  end if;

  execute format('select company_id from %I.%I where id = $1', tg_table_schema, tg_table_name)
    into existing_company
    using new.id;
  if existing_company is not null then
    new.company_id := coalesce(new.company_id, existing_company);
    return new;
  end if;

  if private.current_company_id() is not null then
    if new.technician_id is null then
      new.technician_id := auth.uid();
    elsif new.technician_id is distinct from auth.uid() then
      raise exception 'technicians create catalog rows in their own name'
        using errcode = '42501';
    end if;
  elsif new.technician_id is null and tg_table_name <> 'clients' then
    new.technician_id := parent_technician;
  end if;

  if tg_table_name = 'clients' then
    select company_id into target_company from public.profiles where id = new.technician_id;
  else
    target_company := parent_company;
  end if;

  if new.company_id is null then
    new.company_id := target_company;
  elsif new.company_id is distinct from target_company then
    raise exception 'a catalog row must belong to the company of its parent or creator'
      using errcode = '23514';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = new.technician_id
      and p.role = 'technician'
      and p.is_active
      and p.company_id = new.company_id
  ) then
    raise exception 'catalog rows must be created by an active technician of their company'
      using errcode = '23514';
  end if;

  if not exists (select 1 from public.companies c where c.id = new.company_id and c.is_active) then
    raise exception 'cannot add catalog rows to an inactive company'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function private.set_catalog_owner() is 'Fills the creator and the company of a new catalog row, checks them and keeps them from changing.';

revoke execute on function private.set_catalog_owner() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- the most recent edit wins
-- ---------------------------------------------------------------------------
create or replace function private.set_catalog_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.updated_at := least(coalesce(new.updated_at, now()), now());
  elsif new.updated_at is not distinct from old.updated_at then
    new.updated_at := now();
  elsif new.updated_at < old.updated_at then
    return null;
  else
    new.updated_at := least(new.updated_at, now());
  end if;
  return new;
end;
$$;

comment on function private.set_catalog_updated_at() is 'Keeps the time of the latest edit of a catalog row and ignores an upload of an older edit.';

revoke execute on function private.set_catalog_updated_at() from public, anon, authenticated;

drop trigger clients_set_updated_at on public.clients;
drop trigger branches_set_updated_at on public.branches;
drop trigger systems_set_updated_at on public.systems;
drop trigger service_packages_set_updated_at on public.service_packages;

create trigger clients_set_updated_at
before insert or update on public.clients
for each row
execute function private.set_catalog_updated_at();

create trigger branches_set_updated_at
before insert or update on public.branches
for each row
execute function private.set_catalog_updated_at();

create trigger systems_set_updated_at
before insert or update on public.systems
for each row
execute function private.set_catalog_updated_at();

create trigger service_packages_set_updated_at
before insert or update on public.service_packages
for each row
execute function private.set_catalog_updated_at();

-- ---------------------------------------------------------------------------
-- policies: technicians work with the rows of their company.
-- administrator policies are unchanged.
-- ---------------------------------------------------------------------------
drop policy "Technicians can view their own clients" on public.clients;
drop policy "Technicians can create their own clients" on public.clients;
drop policy "Technicians can update their own clients" on public.clients;
drop policy "Technicians can view their own branches" on public.branches;
drop policy "Technicians can create their own branches" on public.branches;
drop policy "Technicians can update their own branches" on public.branches;
drop policy "Technicians can view their own systems" on public.systems;
drop policy "Technicians can create their own systems" on public.systems;
drop policy "Technicians can update their own systems" on public.systems;
drop policy "Technicians can view their own service packages" on public.service_packages;
drop policy "Technicians can create their own service packages" on public.service_packages;
drop policy "Technicians can update their own service packages" on public.service_packages;
drop policy "Technicians can view the forms of their packages" on public.service_package_forms;
drop policy "Technicians can add forms to their packages" on public.service_package_forms;
drop policy "Technicians can update forms in their packages" on public.service_package_forms;
drop policy "Technicians can remove forms from their packages" on public.service_package_forms;

create policy "Technicians can view the clients of their company"
on public.clients for select to authenticated
using (company_id = (select private.current_company_id()));

create policy "Technicians can create clients in their company"
on public.clients for insert to authenticated
with check (company_id = (select private.current_company_id()));

create policy "Technicians can update the clients of their company"
on public.clients for update to authenticated
using (company_id = (select private.current_company_id()))
with check (company_id = (select private.current_company_id()));

create policy "Technicians can view the branches of their company"
on public.branches for select to authenticated
using (company_id = (select private.current_company_id()));

create policy "Technicians can create branches in their company"
on public.branches for insert to authenticated
with check (company_id = (select private.current_company_id()));

create policy "Technicians can update the branches of their company"
on public.branches for update to authenticated
using (company_id = (select private.current_company_id()))
with check (company_id = (select private.current_company_id()));

create policy "Technicians can view the systems of their company"
on public.systems for select to authenticated
using (company_id = (select private.current_company_id()));

create policy "Technicians can create systems in their company"
on public.systems for insert to authenticated
with check (company_id = (select private.current_company_id()));

create policy "Technicians can update the systems of their company"
on public.systems for update to authenticated
using (company_id = (select private.current_company_id()))
with check (company_id = (select private.current_company_id()));

create policy "Technicians can view the service packages of their company"
on public.service_packages for select to authenticated
using (company_id = (select private.current_company_id()));

create policy "Technicians can create service packages in their company"
on public.service_packages for insert to authenticated
with check (company_id = (select private.current_company_id()));

create policy "Technicians can update the service packages of their company"
on public.service_packages for update to authenticated
using (company_id = (select private.current_company_id()))
with check (company_id = (select private.current_company_id()));

create policy "Technicians can view the package forms of their company"
on public.service_package_forms for select to authenticated
using (company_id = (select private.current_company_id()));

create policy "Technicians can add forms to the packages of their company"
on public.service_package_forms for insert to authenticated
with check (company_id = (select private.current_company_id()));

create policy "Technicians can update forms in the packages of their company"
on public.service_package_forms for update to authenticated
using (company_id = (select private.current_company_id()))
with check (company_id = (select private.current_company_id()));

create policy "Technicians can remove forms from the packages of their company"
on public.service_package_forms for delete to authenticated
using (company_id = (select private.current_company_id()));
