/*
 * Migration: report files follow the company of their report
 *
 * Purpose:
 *   - the report-files read policy let a technician read the folder {technician_id}/ of every
 *     technician currently in their company. when an admin moves a technician to another
 *     company, the new company could list and download the photos, signatures and pdfs of the
 *     reports of the old company, and the old company lost them while still reading the reports.
 *   - a file is now read through its report: the folder {technician_id}/{report_id}/ belongs to
 *     the company of that report, the same rule public.reports uses.
 *
 * Affected objects:
 *   - new function private.can_read_report_file(text, text)
 *   - policy "Technicians can view the report files of their company" on storage.objects
 *   - dropped function private.is_company_technician(text)
 *
 * Notes:
 *   - while the report row has not arrived yet, only the technician who uploads reads their own
 *     folder: the app checks that a photo or signature already uploaded before retrying it.
 *   - the report must have been sent by the technician of the folder, so a file placed in the
 *     own folder under the id of a colleague's report stays private to whoever uploaded it.
 *   - a technician who moves to another company stops reading the files of the reports they sent
 *     for the old company, as they stop reading those reports.
 *   - uploads, the admin read policy and the paths do not change.
 */

create or replace function private.can_read_report_file(technician_folder text, report_folder text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_company uuid := private.current_company_id();
  report_company uuid;
begin
  if caller_company is null then
    return false;
  end if;

  if report_folder ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select r.company_id
    into report_company
    from public.reports r
    where r.id = report_folder::uuid
      and r.technician_id::text = technician_folder;

    if found then
      return report_company = caller_company;
    end if;
  end if;

  return technician_folder = (select auth.uid())::text;
end;
$$;

comment on function private.can_read_report_file(text, text) is 'True when the signed-in active technician may read a file of report-files: the report of the folder belongs to their company, or it has not arrived yet and the folder is their own.';

revoke execute on function private.can_read_report_file(text, text) from public, anon;
grant execute on function private.can_read_report_file(text, text) to authenticated;

drop policy "Technicians can view the report files of their company" on storage.objects;

create policy "Technicians can view the report files of their company"
on storage.objects for select to authenticated
using (
  bucket_id = 'report-files'
  and private.can_read_report_file((storage.foldername(name))[1], (storage.foldername(name))[2])
);

drop function private.is_company_technician(text);
