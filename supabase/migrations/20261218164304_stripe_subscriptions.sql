/*
 * Migration: stripe subscriptions
 *
 * Purpose:
 *   - technicians pay an annual subscription through a stripe payment link. the stripe-webhook
 *     edge function creates or reactivates their account when they pay, and deactivates it when the
 *     subscription ends.
 *   - public.subscriptions mirrors the stripe subscription of each technician: its status and the
 *     end of the paid period.
 *   - public.stripe_webhook_events records every stripe event already handled, so a repeated
 *     delivery never creates a second account or sends a second email.
 *   - the app-releases bucket holds the android apk, downloaded only through signed urls by active
 *     technicians and admins.
 *
 * Affected objects:
 *   - new type: public.subscription_status
 *   - new tables: public.subscriptions, public.stripe_webhook_events
 *   - new functions: public.claim_stripe_event(text, text), public.release_stripe_event(text)
 *   - new storage bucket: app-releases (private) and its policies on storage.objects
 *
 * Notes:
 *   - status values are stripe's own subscription status codes.
 *   - status_at is when stripe created the event that set the status; the function ignores events
 *     older than it, because stripe does not guarantee the order of deliveries.
 *   - nobody writes these tables through the api: only the edge function writes, with the service
 *     role. technicians read their own subscription; administrators read all of them.
 *   - one subscription row per technician: subscribing again after a cancellation replaces the
 *     stripe ids in the same row.
 *   - the apk is stored at android/nimzo.apk and replaced by admins on every release, so unlike
 *     other buckets its file is overwritten.
 */

create type public.subscription_status as enum (
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'canceled',
  'incomplete',
  'incomplete_expired',
  'paused'
);

comment on type public.subscription_status is 'Status of a stripe subscription, with the codes stripe uses.';

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null unique references public.profiles (id) on delete cascade,
  stripe_customer_id text not null,
  stripe_subscription_id text not null unique,
  status public.subscription_status not null,
  current_period_end timestamptz,
  status_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.subscriptions is 'Stripe subscription of each technician who paid through the payment link. Written only by the stripe-webhook edge function.';
comment on column public.subscriptions.current_period_end is 'End of the period already paid; the subscription renews or ends then.';
comment on column public.subscriptions.status_at is 'Creation time of the stripe event that set the status. Older events are ignored.';

create index subscriptions_stripe_customer_id_idx on public.subscriptions (stripe_customer_id);

create trigger subscriptions_set_updated_at
before update on public.subscriptions
for each row
execute function private.set_updated_at();

alter table public.subscriptions enable row level security;

create policy "Technicians can view their own subscription"
on public.subscriptions for select to authenticated
using (
  (select private.current_user_role()) = 'technician'
  and technician_id = (select auth.uid())
);

create policy "Administrators can view all subscriptions"
on public.subscriptions for select to authenticated
using ((select private.is_admin()));

revoke all on public.subscriptions from anon;
revoke insert, update, delete on public.subscriptions from authenticated;

create table public.stripe_webhook_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

comment on table public.stripe_webhook_events is 'Stripe events already handled by the stripe-webhook edge function, so repeated deliveries are skipped.';

alter table public.stripe_webhook_events enable row level security;

revoke all on public.stripe_webhook_events from anon, authenticated;

create or replace function public.claim_stripe_event(event_id text, event_type text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  inserted int;
begin
  insert into public.stripe_webhook_events (id, type)
  values (event_id, event_type)
  on conflict (id) do nothing;
  get diagnostics inserted = row_count;
  return inserted = 1;
end;
$$;

comment on function public.claim_stripe_event(text, text) is 'Records a stripe event before handling it. False when it was already handled.';

create or replace function public.release_stripe_event(event_id text)
returns void
language sql
set search_path = ''
as $$
  delete from public.stripe_webhook_events where id = event_id;
$$;

comment on function public.release_stripe_event(text) is 'Forgets a stripe event whose handling failed, so the retry from stripe is handled again.';

revoke execute on function public.claim_stripe_event(text, text) from public, anon, authenticated;
revoke execute on function public.release_stripe_event(text) from public, anon, authenticated;
grant execute on function public.claim_stripe_event(text, text) to service_role;
grant execute on function public.release_stripe_event(text) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('app-releases', 'app-releases', false, 157286400, array['application/vnd.android.package-archive'])
on conflict (id) do nothing;

create policy "Active technicians can download app releases"
on storage.objects for select to authenticated
using (
  bucket_id = 'app-releases'
  and (select private.current_user_role()) = 'technician'
);

create policy "Administrators can view app releases"
on storage.objects for select to authenticated
using (bucket_id = 'app-releases' and (select private.is_admin()));

create policy "Administrators can upload app releases"
on storage.objects for insert to authenticated
with check (bucket_id = 'app-releases' and (select private.is_admin()));

create policy "Administrators can replace app releases"
on storage.objects for update to authenticated
using (bucket_id = 'app-releases' and (select private.is_admin()))
with check (bucket_id = 'app-releases' and (select private.is_admin()));

create policy "Administrators can remove app releases"
on storage.objects for delete to authenticated
using (bucket_id = 'app-releases' and (select private.is_admin()));
