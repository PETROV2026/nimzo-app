/*
 * Migration: fixed roles
 *
 * Purpose:
 *   - the role of an account never changes. technicians belong to a company and own its catalogs,
 *     reports and paid time, so turning one into an admin and back would leave them in a new,
 *     empty company. someone who needs the other role gets a separate account.
 *
 * Affected objects:
 *   - new function + trigger private.keep_profile_role() on public.profiles
 *
 * Notes:
 *   - applies to everyone, the service role included. the admin-users edge function and the panel
 *     no longer offer the change.
 */

create or replace function private.keep_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    raise exception 'the role of an account cannot change; create another account'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function private.keep_profile_role() is 'Keeps the role of a profile from changing after it is created.';

revoke execute on function private.keep_profile_role() from public, anon, authenticated;

create trigger profiles_keep_role
before update of role on public.profiles
for each row
execute function private.keep_profile_role();
