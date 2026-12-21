# Annual subscription paid by bank transfer

Date: 2026-12-21. Status: draft for review. Replaces the Stripe trial (PR #219), which is removed.

## Why

Technicians pay $3,500 MXN a year to use Nimzo. The owners do not want any payment provider that charges per payment, so card processors (Stripe, Mercado Pago, Conekta) are out. A SPEI bank transfer to the company account costs nothing, but nobody tells Nimzo when it arrives, and it does not renew itself.

So payments are confirmed by a person. An admin sees the transfer in the bank and registers it in the panel. Everything after that is automatic:

- the account is created or extended;
- the technician gets the email to create their password and download the app;
- reminders go out before the year ends;
- the account is deactivated when the year and the grace period are over.

## Goals

1. **A public page `/contratar`** (panel domain, no sign-in) shows:
   - the price;
   - the company bank data: bank, beneficiary, CLABE with a copy button, and the suggested transfer concept;
   - a short form (name, email, phone) whose button opens WhatsApp with a message ready to send the payment receipt to the company number.

   Nothing typed there is stored.
2. **Registrar pago.** An admin opens it from Usuarios (a button above the list, and in the Suscripción box of a technician). The fields:
   - email, name and phone;
   - amount, defaulting to the price;
   - payment date, defaulting to today;
   - the SPEI tracking key (clave de rastreo), optional.

   The dialog shows the paid-until date the payment will produce before saving.
3. **Registering a payment:**
   - **Account:** creates the `technician` account if the email is new, or extends and reactivates the technician who has it. An admin email is refused.
   - **Record:** saves the payment and the new paid-until date.
   - **Email:** a new account gets "Crea tu contraseña" with the link to `/activar`, as today. A returning technician gets "Registramos tu pago" with the new date and the `/descargar` link.
4. **Each payment covers one year:**
   - **Renewal before the end, or within the grace period:** the year starts the day after the current paid-until date, so the anniversary never moves.
   - **After deactivation, or a first payment:** the year starts on the payment date.
   - **Last covered day:** paid-until is the start plus one year minus one day.
5. **A daily job** (8:00 Mexico City time) emails each technician the most recent notice that applies and that they have not received yet:

   | Notice | When |
   |---|---|
   | `due_30` | paid-until is 8 to 30 days away |
   | `due_7` | paid-until is 1 to 7 days away |
   | `expired` | paid-until has passed; the account keeps working 7 more days |
   | `deactivated` | the 7 grace days have passed; the job also deactivates the account (ban + `is_active = false`, like the panel) |

   Every notice repeats the bank data and the WhatsApp link. Registering a payment clears the notices.
6. **Usuarios → editar** shows a Suscripción box with:
   - the paid-until date and the state (Vigente, Vence pronto, Vencida en periodo de gracia, Desactivada por falta de pago);
   - the list of registered payments;
   - the Registrar pago button.
7. **Herramientas → Cobro** lets admins edit the price, bank, beneficiary, CLABE and WhatsApp number. The CLABE check digit is validated.
8. **Everything Stripe is removed:**
   - the `stripe-webhook` function and its secrets;
   - the Stripe tables, functions and type;
   - the `/gracias` page;
   - the docs and tests.

## Non-goals

- Card payments or any provider with fees.
- Reading the bank account automatically (bank APIs cost money).
- CFDI invoices (still manual).
- Editing or deleting a registered payment from the panel. Payments are records; a mistake is fixed by the software lead with a migration or SQL after review.
- Changes to the mobile app. A deactivated technician is already signed out.
- DiMo and cash deposits. Only SPEI is shown, by decision.

## Anti-goals

- A registered payment that leaves no account, or an account that never gets its email. Failures are reported to the admin in the dialog, and the admin can retry: retrying a payment with the same tracking key does not register it twice.
- The job deactivating an account that has no subscription. Accounts created by hand stay under the admins' control.
- The job reactivating an account an admin deactivated by hand. Only a new payment reactivates.
- Duplicate notices when the job runs twice in a day.
- Any personal data typed on `/contratar` being stored.

## How it works

### Database (two migrations)

**`remove_stripe_subscriptions`** drops the Stripe objects created by `20261218164304_stripe_subscriptions` (already applied in the cloud, so its file stays in the history):

- `stripe_webhook_events`, `claim_stripe_event` and `release_stripe_event`;
- `subscriptions` and the `subscription_status` type.

The `app-releases` bucket stays.

**`bank_transfer_subscriptions`** adds:

- **`public.billing_settings`:**
  - one row: `price` (numeric MXN), `bank`, `beneficiary`, `clabe` (18 digits), `whatsapp` (10 digits) and `updated_at`;
  - anyone can read it, `anon` included, because `/contratar` is public; only admins update it;
  - the row is created by the migration with placeholder values that the panel shows as "Falta configurar".
- **`public.subscriptions`:**
  - one row per technician: `technician_id` (primary key), `paid_until` (date), `notice` (`due_30`, `due_7`, `expired`, `deactivated` or null), `deactivated_at`, `created_at` and `updated_at`;
  - admins read every row, a technician reads their own, and only the service role writes.
- **`public.subscription_payments`:**
  - one row per payment: `id`, `technician_id`, `amount`, `paid_on`, `tracking_key` (unique when present), `covers_from`, `covers_until`, `recorded_by` (the admin) and `created_at`;
  - read like `subscriptions`; only the service role inserts, and nobody updates or deletes.
- **The daily schedule:**
  - `pg_cron` runs the job every day at 14:00 UTC, calling the function through `pg_net` with the project URL and a secret stored in Supabase Vault.
  - The migration only creates the schedule when `pg_cron` and `pg_net` exist, so the in-memory test database skips it.
  - The two Vault secrets are created once by the software lead.
- **Tests:** who can read and write each table, the single row of `billing_settings`, and that `anon` can read the settings but nothing else.

### Edge Functions

**`subscriptions`** is admin-only (aal2, CORS like `admin-users`), with one action, `register_payment`. The `handler.ts` logic is tested with Node:

- validates the input;
- finds or creates the technician;
- computes the covered year;
- inserts the payment (a repeated tracking key returns the existing result);
- upserts the subscription, clearing `notice` and `deactivated_at`;
- reactivates the account if needed;
- sends the email.

The email is sent last; if it fails, the payment stays registered and the dialog says the email could not be sent and offers to resend it.

**`subscription-jobs`** is called only by the schedule (`verify_jwt = false`, `Authorization: Bearer <SUBSCRIPTION_JOBS_SECRET>`). For each subscription it:

- computes the stage from today in Mexico City;
- sends the notice if it is newer than the saved one, then saves it;
- deactivates the account at the `deactivated` stage.

It processes in batches and is idempotent.

**Emails** go through Resend from `ACCOUNT_EMAIL_FROM` and are built in `supabase/functions/_shared/account-email.ts`, tested with Node. They are:

- welcome;
- payment registered;
- the three reminders;
- deactivated.

Demo domains never receive email.

### Panel

- **`/contratar`** is public: the price and bank data from `billing_settings`, a copy button for the CLABE, and the WhatsApp form. If the settings are still placeholders, it says the information is not available yet.
- **`/activar` and `/descargar`** stay as they are. `/gracias` is removed.
- **Usuarios** gets the Registrar pago button and dialog, and the new Suscripción box with payment history.
- **Herramientas → Cobro** is the settings form. **Herramientas → App Android** stays.

### Shared code

`packages/shared/src/subscription.ts` holds:

- the notice codes and their Spanish labels;
- `coveredYear(paidOn, currentPaidUntil, today)`;
- `subscriptionStage(paidUntil, today)`;
- `clabeProblem(clabe)`, which checks the length and the check digit;
- `whatsappLink(number, message)`.

All of them are tested. The function keeps its own copy of the date rules, with a test checking that both agree on the same cases.

### Cloud cleanup

**Done by Claude, after approval:**

1. delete the `stripe-webhook` function;
2. unset `STRIPE_WEBHOOK_SECRET` and `STRIPE_PORTAL_URL`;
3. apply both migrations;
4. deploy the two new functions;
5. set `SUBSCRIPTION_JOBS_SECRET`;
6. set `PANEL_URL`, which stays `http://localhost:5173` until the panel is deployed.

**Done by the owners:**

- In Stripe, delete the webhook endpoint and the Payment Link, and optionally close the account.
- In the panel, deactivate the yopmail.com test technician.
- In Supabase, create the two Vault secrets (the steps go in the docs).

### Docs

- `docs/suscripciones.md` (Spanish) replaces `docs/stripe-suscripciones.md` and covers:
  - how a technician pays and how an admin registers the payment;
  - what each notice says;
  - how to edit the bank data;
  - the one-time setup.
- `CLAUDE.md` and `docs/project-structure.md` are updated, and the Stripe design is deleted.

### Branch

Work continues on `feature/bank-transfer-subscriptions`, branched from the Stripe branch so the applied Stripe migration stays in the history. PR #219 is closed and a new draft PR replaces it.

## Calls made by Claude (please check)

- The job runs at 8:00 Mexico City time and the notices go out at 30 days, 7 days, at expiry, and at deactivation.
- Payment corrections are not possible from the panel.
- The tracking key is optional but prevents double registration when present.
- The bank data is editable from the panel instead of written in code, because the price or account may change.
- `/contratar` collects name, email and phone only to prefill the WhatsApp message.
