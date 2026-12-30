/*
 * Migration: company search
 *
 * Purpose:
 *   - administrators search companies in the panel without typing accents or capitals, like clients
 *     and users (issue #230).
 *
 * Affected objects:
 *   - new generated column: public.companies.search_text, with a trigram index
 *   - redefined function private.protect_company_fields(): it ignores search_text
 *
 * Notes:
 *   - the column is calculated from the name and the contact email of the same row, so the existing
 *     policies on public.companies already cover it.
 *   - postgres calculates generated columns after the before triggers, so protect_company_fields()
 *     always sees search_text as changed. without ignoring it, technicians could not change the
 *     logo of their company. they still cannot write search_text: postgres rejects it.
 */

alter table public.companies
  add column search_text text generated always as (
    private.search_text(name || ' ' || coalesce(contact_email, ''))
  ) stored;

comment on column public.companies.search_text is 'Name and contact email without accents and in lower case, for the panel search.';

create index companies_search_text_idx on public.companies using gin (search_text extensions.gin_trgm_ops);

create or replace function private.protect_company_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
    and not private.is_admin()
    and to_jsonb(new) - array['logo_path', 'updated_at', 'search_text']
      is distinct from to_jsonb(old) - array['logo_path', 'updated_at', 'search_text']
  then
    raise exception 'technicians can only change the logo of their company'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function private.protect_company_fields() from public, anon, authenticated;
