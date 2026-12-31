/*
 * Migration: inherited catalog creator
 *
 * Purpose:
 *   - administrators can add branches, systems, packages and package forms to a client whose creator
 *     was deactivated or moved to another company (issue #230). the new row inherits that creator
 *     from its parent, and until now it was rejected because the creator had to be active in the
 *     company.
 *
 * Affected objects:
 *   - redefined function private.set_catalog_owner()
 *
 * Notes:
 *   - only a creator inherited from the parent skips the check. a creator sent in the row must still
 *     be an active technician of the company, and technicians still create rows in their own name.
 *   - the company always comes from the parent, so the row stays in the company of the client.
 */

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
  inherited boolean := false;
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
    inherited := true;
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

  if not inherited and not exists (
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

revoke execute on function private.set_catalog_owner() from public, anon, authenticated;
