/*
 * Migration: report deliveries
 *
 * Purpose:
 *   - public.report_deliveries records the email of each sent report: who it went to, how many
 *     attempts it took, the last error and the id the email provider (Resend) returned.
 *   - the send-report-email edge function is the only writer. it claims a delivery before sending
 *     and finishes it afterwards, so two calls for the same report never send at the same time
 *     and a sent report is never emailed again.
 *   - the report row itself never changes: delivery data lives here.
 *
 * Affected objects:
 *   - new type: public.report_delivery_status
 *   - new table: public.report_deliveries
 *   - new functions: public.claim_report_delivery(uuid), public.finish_report_delivery(...)
 *
 * Notes:
 *   - technicians read the deliveries of their own reports; administrators read all of them.
 *   - nobody writes through the api: only the service role runs the claim and finish functions.
 *   - an attempt that stays in sending for more than two minutes is treated as lost and can be
 *     claimed again.
 *   - deliveries cascade with their report: real reports can never be deleted, so this only lets
 *     supabase/seeds/remove-demo-catalogs.sql remove demo reports that were emailed.
 */

create type public.report_delivery_status as enum ('sending', 'sent', 'failed');

comment on type public.report_delivery_status is 'State of the email of a sent report.';

create table public.report_deliveries (
  report_id uuid primary key references public.reports (id) on delete cascade,
  status public.report_delivery_status not null default 'sending',
  attempts int not null default 1 check (attempts >= 1),
  recipients text[] not null default '{}',
  copies text[] not null default '{}',
  message_id text,
  last_error text,
  last_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.report_deliveries is 'Email delivery of each sent report. Written only by the send-report-email edge function.';
comment on column public.report_deliveries.recipients is 'Addresses the report was emailed to (the branch or client contact, or the copies when there is none).';
comment on column public.report_deliveries.copies is 'Addresses copied on the email: the Nimzo copy address and the technician.';
comment on column public.report_deliveries.message_id is 'Id of the email returned by Resend.';
comment on column public.report_deliveries.last_attempt_at is 'When the current or last attempt started.';

create index report_deliveries_status_idx on public.report_deliveries (status);

alter table public.report_deliveries enable row level security;

create policy "Technicians can view the deliveries of their own reports"
on public.report_deliveries for select to authenticated
using (
  (select private.current_user_role()) = 'technician'
  and exists (
    select 1 from public.reports r
    where r.id = report_id and r.technician_id = (select auth.uid())
  )
);

create policy "Administrators can view all deliveries"
on public.report_deliveries for select to authenticated
using ((select private.is_admin()));

revoke all on public.report_deliveries from anon;
revoke insert, update, delete on public.report_deliveries from authenticated;

create or replace function public.claim_report_delivery(target_report uuid)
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

  if current_delivery.status = 'sent' then
    return query select 'sent'::text, current_delivery.attempts;
    return;
  end if;

  if current_delivery.status = 'sending'
    and current_delivery.last_attempt_at > now() - interval '2 minutes'
  then
    return query select 'busy'::text, current_delivery.attempts;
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

comment on function public.claim_report_delivery(uuid) is 'Starts an email attempt for a sent report. Returns claimed with the attempt number, busy while another attempt is running, or sent when it was already delivered.';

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
      message_id = provider_message_id,
      last_error = failure,
      sent_at = case when failure is null then now() end
  where d.report_id = target_report
    and d.attempts = attempt_number
    and d.status = 'sending';
end;
$$;

comment on function public.finish_report_delivery(uuid, int, text[], text[], text, text) is 'Records the result of an email attempt. Ignored when the attempt is no longer the current one.';

revoke execute on function public.claim_report_delivery(uuid) from public, anon, authenticated;
revoke execute on function public.finish_report_delivery(uuid, int, text[], text[], text, text) from public, anon, authenticated;
grant execute on function public.claim_report_delivery(uuid) to service_role;
grant execute on function public.finish_report_delivery(uuid, int, text[], text[], text, text) to service_role;
