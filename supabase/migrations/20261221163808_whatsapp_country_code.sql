/*
 * Migration: whatsapp country code
 *
 * Purpose:
 *   - the whatsapp number that receives payment receipts can be from mexico or the united states.
 *     it was stored as 10 digits and the apps always added mexico's +52, so a us number built a
 *     wrong link.
 *   - billing_settings.whatsapp now stores the country code followed by the 10-digit number:
 *     52xxxxxxxxxx (mexico) or 1xxxxxxxxxx (united states).
 *
 * Affected objects:
 *   - public.billing_settings: check constraint billing_settings_whatsapp_check
 *
 * Notes:
 *   - a number saved with the old rule (10 digits, mexico) gets the 52 prefix.
 */

update public.billing_settings
set whatsapp = '52' || whatsapp
where whatsapp ~ '^[0-9]{10}$';

alter table public.billing_settings drop constraint billing_settings_whatsapp_check;

alter table public.billing_settings
  add constraint billing_settings_whatsapp_check
  check (whatsapp = '' or whatsapp ~ '^(52|1)[0-9]{10}$');

comment on column public.billing_settings.whatsapp is 'WhatsApp number where technicians send their payment receipt, with its country code: 52 and 10 digits (Mexico) or 1 and 10 digits (United States).';
