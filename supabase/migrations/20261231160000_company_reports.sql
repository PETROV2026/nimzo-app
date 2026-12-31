/*
 * Migration: company reports
 *
 * Purpose:
 *   - technicians of the same company read the reports their colleagues sent, with their email
 *     state and their files (issue #227), to check previous visits and observations in the field.
 *   - sending stays personal: a technician sends reports only in their own name, uploads files
 *     only to their own folder, and asks for the email again only for their own reports.
 *
 * Affected objects:
 *   - public.reports: new columns company_id and technician_name, set by the server and covered by
 *     keep_report()
 *   - private.check_report(): sets company_id and technician_name, and checks the client against
 *     the company
 *   - private.keep_report(): company_id never changes either
 *   - new function private.is_company_technician(text), for the storage policy
 *   - policies on public.reports, public.report_deliveries and storage.objects (report-files)
 *
 * Notes:
 *   - existing reports get the company and the current name of the technician who sent them.
 *     keep_report() did not cover the new columns yet, so the backfill is a plain update before it
 *     is redefined.
 *   - the report-files paths do not change: {technician_id}/{report_id}/. a technician reads the
 *     folder of any active or inactive technician of their own company.
 *   - send-report-email keeps letting only the sender ask for the email; admins resend.
 *   - technicians still read only their own profile: a report of a colleague shows who sent it
 *     through technician_name, the name of the sender when the report arrived, which also works
 *     offline once the app downloads the report.
 */

-- ---------------------------------------------------------------------------
-- reports.company_id
-- ---------------------------------------------------------------------------
alter table public.reports
  add column company_id uuid references public.companies (id) on delete restrict,
  add column technician_name text not null default '';

update public.reports r
set company_id = p.company_id,
  technician_name = coalesce(nullif(trim(p.full_name), ''), p.email, '')
from public.profiles p
where p.id = r.technician_id;

alter table public.reports alter column company_id set not null;

create index reports_company_id_idx on public.reports (company_id);

comment on column public.reports.company_id is 'Company of the technician who sent the report, set by the server. Its technicians can read the report. Never changes.';
comment on column public.reports.technician_id is 'Technician who sent the report.';
comment on column public.reports.technician_name is 'Name of the technician when the report arrived, set by the server, so their colleagues see who sent it. Never changes.';

-- ---------------------------------------------------------------------------
-- check_report: the client belongs to the company of the sender
-- ---------------------------------------------------------------------------
create or replace function private.check_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  folder text := new.technician_id::text || '/' || new.id::text || '/';
  sender_company uuid;
  sender_name text;
begin
  if auth.uid() is not null then
    new.sent_at := now();
    new.created_at := now();
  end if;

  select p.company_id, coalesce(nullif(trim(p.full_name), ''), p.email, '')
  into sender_company, sender_name
  from public.profiles p
  where p.id = new.technician_id and p.role = 'technician' and p.is_active;

  if sender_company is null then
    raise exception 'reports must be sent by an active technician' using errcode = '23514';
  end if;

  new.company_id := sender_company;
  new.technician_name := sender_name;

  if not exists (
    select 1
    from public.branches b
    join public.clients c on c.id = b.client_id
    where b.id = new.branch_id and c.id = new.client_id and c.company_id = sender_company
  ) then
    raise exception 'the client and branch must belong to the company of the technician' using errcode = '23514';
  end if;

  if new.system_id is not null and not exists (
    select 1 from public.systems s where s.id = new.system_id and s.branch_id = new.branch_id
  ) then
    raise exception 'the system must belong to the branch of the report' using errcode = '23514';
  end if;

  if new.service_package_id is not null and not exists (
    select 1 from public.service_packages p
    where p.id = new.service_package_id and p.branch_id = new.branch_id
  ) then
    raise exception 'the service package must belong to the branch of the report' using errcode = '23514';
  end if;

  if not exists (
    select 1 from public.service_forms f where f.id = new.service_form_id and f.code = new.form_code
  ) then
    raise exception 'form_code must match the service form' using errcode = '23514';
  end if;

  if left(new.supervisor_signature_path, length(folder)) <> folder
    or left(new.technician_signature_path, length(folder)) <> folder
  then
    raise exception 'signatures must be stored in the folder of the report' using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function private.check_report() is 'Checks that a sent report fits together and belongs to the company of its technician, and sets its company, the name of its technician and the server times.';

revoke execute on function private.check_report() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- keep_report: the company never changes either
-- ---------------------------------------------------------------------------
create or replace function private.keep_report()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.snapshot @> '{"demo": true}' then
      return old;
    end if;
    raise exception 'Sent reports cannot be deleted.' using errcode = '42501';
  end if;

  if (
    new.id, new.folio, new.technician_id, new.technician_name, new.company_id, new.client_id, new.branch_id,
    new.system_id, new.service_package_id, new.service_form_id, new.form_code, new.form_version,
    new.answers, new.snapshot, new.supervisor_name, new.supervisor_signature_path,
    new.technician_signature_path, new.started_at, new.signed_at, new.sent_at, new.created_at
  ) is distinct from (
    old.id, old.folio, old.technician_id, old.technician_name, old.company_id, old.client_id, old.branch_id,
    old.system_id, old.service_package_id, old.service_form_id, old.form_code, old.form_version,
    old.answers, old.snapshot, old.supervisor_name, old.supervisor_signature_path,
    old.technician_signature_path, old.started_at, old.signed_at, old.sent_at, old.created_at
  ) then
    raise exception 'Sent reports cannot be changed.' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke execute on function private.keep_report() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- reports and deliveries: readable by the company
-- ---------------------------------------------------------------------------
drop policy "Technicians can view their own reports" on public.reports;

create policy "Technicians can view the reports of their company"
on public.reports for select to authenticated
using (company_id = (select private.current_company_id()));

drop policy "Technicians can view the deliveries of their own reports" on public.report_deliveries;

create policy "Technicians can view the deliveries of the reports of their company"
on public.report_deliveries for select to authenticated
using (
  exists (
    select 1 from public.reports r
    where r.id = report_id and r.company_id = (select private.current_company_id())
  )
);

-- ---------------------------------------------------------------------------
-- report-files: the folders of every technician of the company
-- ---------------------------------------------------------------------------
create or replace function private.is_company_technician(folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id::text = folder
      and p.role = 'technician'
      and p.company_id = private.current_company_id()
  );
$$;

comment on function private.is_company_technician(text) is 'True when folder is the id of a technician of the company of the signed-in user. Used by the report-files storage policy.';

revoke execute on function private.is_company_technician(text) from public, anon;
grant execute on function private.is_company_technician(text) to authenticated;

drop policy "Technicians can view their own report files" on storage.objects;

create policy "Technicians can view the report files of their company"
on storage.objects for select to authenticated
using (
  bucket_id = 'report-files'
  and private.is_company_technician((storage.foldername(name))[1])
);
