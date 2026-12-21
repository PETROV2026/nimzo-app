/*
 * Migration: remove stripe subscriptions
 *
 * Purpose:
 *   - the stripe trial (20261218164304_stripe_subscriptions) is dropped: technicians pay by bank
 *     transfer instead, with no provider fees.
 *   - removes every stripe object that migration created. the app-releases bucket and its policies
 *     stay, because the bank transfer flow uses them too.
 *
 * Affected objects:
 *   - dropped functions: public.claim_stripe_event(text, text), public.release_stripe_event(text)
 *   - dropped tables: public.stripe_webhook_events, public.subscriptions
 *   - dropped type: public.subscription_status
 *
 * Notes:
 *   - destructive on purpose: the only rows in these tables are stripe test mode data.
 */

drop function if exists public.claim_stripe_event(text, text);
drop function if exists public.release_stripe_event(text);

drop table if exists public.stripe_webhook_events;
drop table if exists public.subscriptions;

drop type if exists public.subscription_status;
