/*
 * Migration: report pdf and resend
 *
 * Purpose:
 *   - the tablet builds the report PDF when it sends a report and uploads it to the report folder
 *     ({technician_id}/{report_id}/report.pdf), so the send-report-email edge function can attach
 *     it. the report-files bucket now accepts application/pdf, up to 25 MB per file.
 *   - administrators can resend the email of a report that was already delivered:
 *     claim_report_delivery gets a resend flag that opens a new attempt for a sent delivery.
 *
 * Affected objects:
 *   - storage bucket report-files: allowed_mime_types and file_size_limit
 *   - function public.claim_report_delivery(uuid) replaced by public.claim_report_delivery(uuid, boolean)
 *   - function public.finish_report_delivery(...): a failed attempt keeps the time of the last
 *     email that did go out
 *
 * Notes:
 *   - the existing storage policies already let technicians upload to their own report folders,
 *     and files are still never overwritten or deleted through the api.
 *   - a resend still waits while another attempt is running.
 */

update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    file_size_limit = 26214400
where id = 'report-files';

drop function public.claim_report_delivery(uuid);

create function public.claim_report_delivery(target_report uuid, resend boolean default false)
returns table (outcome text, attempt int)
language plpgsql
set search_path = ''
as $$
declare
  current_delivery public.report_deliveries;
  inserted int;
begin
  insert into public.report_deliveries (report_id)
  values (target_report)
  on conflict (report_id) do nothing;
  get diagnostics inserted = row_count;

  if inserted = 1 then
    return query select 'claimed'::text, 1;
    return;
  end if;

  select * into current_delivery
  from public.report_deliveries d
  where d.report_id = target_report
  for update;

  if current_delivery.status = 'sending'
    and current_delivery.last_attempt_at > now() - interval '2 minutes'
  then
    return query select 'busy'::text, current_delivery.attempts;
    return;
  end if;

  if current_delivery.status = 'sent' and not resend then
    return query select 'sent'::text, current_delivery.attempts;
    return;
  end if;

  update public.report_deliveries d
  set status = 'sending',
      attempts = d.attempts + 1,
      last_attempt_at = now(),
      last_error = null
  where d.report_id = target_report
  returning d.attempts into current_delivery.attempts;

  return query select 'claimed'::text, current_delivery.attempts;
end;
$$;

comment on function public.claim_report_delivery(uuid, boolean) is 'Starts an email attempt for a sent report. Returns claimed with the attempt number, busy while another attempt is running, or sent when it was already delivered and resend is false.';

revoke execute on function public.claim_report_delivery(uuid, boolean) from public, anon, authenticated;
grant execute on function public.claim_report_delivery(uuid, boolean) to service_role;

create or replace function public.finish_report_delivery(
  target_report uuid,
  attempt_number int,
  sent_to text[],
  copied_to text[],
  provider_message_id text,
  failure text
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.report_deliveries d
  set status = case when failure is null then 'sent' else 'failed' end::public.report_delivery_status,
      recipients = coalesce(sent_to, '{}'),
      copies = coalesce(copied_to, '{}'),
      message_id = case when failure is null then provider_message_id else d.message_id end,
      last_error = failure,
      sent_at = case when failure is null then now() else d.sent_at end
  where d.report_id = target_report
    and d.attempts = attempt_number
    and d.status = 'sending';
end;
$$;

comment on function public.finish_report_delivery(uuid, int, text[], text[], text, text) is 'Records the result of an email attempt. Ignored when the attempt is no longer the current one. A failed attempt keeps the time and id of the last email that did go out.';
