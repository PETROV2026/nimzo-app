/*
 * Demo email deliveries for the demo reports in supabase/seeds/demo-reports.sql, so the panel
 * shows every email state in Reportes: sent, failed and not sent yet. Run it after demo-reports.sql:
 *
 *   pnpm supabase db query --linked -f supabase/seeds/demo-deliveries.sql
 *
 * It only touches reports whose snapshot has "demo": true, never sends an email, and skips reports
 * that already have a delivery. The removal script deletes these rows with their reports.
 */

with demo as (
  select
    r.id,
    r.folio,
    r.sent_at,
    coalesce(
      nullif(trim(r.snapshot -> 'branch' ->> 'contact_email'), ''),
      nullif(trim(r.snapshot -> 'client' ->> 'contact_email'), '')
    ) as contact
  from public.reports r
  where r.snapshot @> '{"demo": true}'
    and r.folio % 7 <> 0
),
inserted as (
  insert into public.report_deliveries (
    report_id, status, attempts, recipients, copies, message_id, last_error, last_attempt_at, sent_at
  )
  select
    id,
    case when folio % 9 = 0 then 'failed' else 'sent' end::public.report_delivery_status,
    case when folio % 9 = 0 then 2 else 1 end,
    case when contact is null then array['copias.nimzo@ejemplo.com'] else array[contact] end,
    case when contact is null then '{}'::text[] else array['copias.nimzo@ejemplo.com'] end,
    case when folio % 9 = 0 then null else 'demo-' || id end,
    case
      when folio % 9 = 0 then 'Resend 422 validation_error: demo failure (datos de ejemplo).'
    end,
    sent_at + interval '2 minutes',
    case when folio % 9 = 0 then null else sent_at + interval '1 minute' end
  from demo
  on conflict (report_id) do nothing
  returning report_id
)
select count(*) as deliveries from inserted;
