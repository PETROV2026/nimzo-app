/*
 * Migration: company logo
 *
 * Purpose:
 *   - the logo printed in the report pdf belongs to the company, the same for all its technicians
 *     (issue #228). it is stored in the company-logos bucket, under {company_id}/.
 *   - any technician of the company can change it from Perfil, and admins from the panel.
 *
 * Affected objects:
 *   - new check constraint: companies_logo_path_check
 *   - new function + trigger private.protect_company_fields() on public.companies
 *   - new update policy on public.companies for technicians
 *   - new policies on storage.objects for the company folder
 *
 * Notes:
 *   - technicians can change only logo_path of their own company; the trigger rejects any other
 *     column, including the ones added later.
 *   - profiles.logo_path and the {user_id}/ policies stay until every device has the app version
 *     that reads the company logo.
 *   - sql cannot copy storage files: the existing logos are copied separately.
 */

alter table public.companies
  add constraint companies_logo_path_check check (
    logo_path is null or logo_path like id::text || '/%'
  );

comment on column public.companies.logo_path is 'Path of the company logo inside the private company-logos bucket, under {company_id}/. Printed in the report pdf header.';

create or replace function private.protect_company_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
    and not private.is_admin()
    and to_jsonb(new) - array['logo_path', 'updated_at']
      is distinct from to_jsonb(old) - array['logo_path', 'updated_at']
  then
    raise exception 'technicians can only change the logo of their company'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function private.protect_company_fields() from public, anon, authenticated;

create trigger companies_protect_fields
before update on public.companies
for each row
execute function private.protect_company_fields();

create policy "Technicians can update their own company"
on public.companies for update to authenticated
using (id = (select private.current_company_id()))
with check (id = (select private.current_company_id()));

create policy "Technicians can upload the logo of their company"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = (select private.current_company_id())::text
);

create policy "Technicians can view the logo of their company"
on storage.objects for select to authenticated
using (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = (select private.current_company_id())::text
);

create policy "Technicians can remove the logo of their company"
on storage.objects for delete to authenticated
using (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = (select private.current_company_id())::text
);