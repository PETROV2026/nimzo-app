# Paid access with a Stripe annual subscription

Date: 2026-12-18. Status: approved as a trial (card only, password link, download after activation, Supabase Pro, panel domain). Runs only in Stripe test mode while the owners decide whether Stripe is the best option; going live means repeating the Stripe setup in live mode and swapping the Stripe secrets.

## Why

Nimzo will not be published on Google Play. Technicians get the APK directly, so the file can always be forwarded. The protection is the account: public sign-up is disabled and the app is useless without an account. Today an admin creates every account by hand from the panel.

The owners want a technician to pay and get access on their own: a checkout page, and when the payment goes through, the account is created automatically. The price is **$3,500 MXN per year**, charged as a Stripe subscription that renews itself.

## Goals

1. A technician pays the annual subscription on a Stripe-hosted page (a Stripe Payment Link) with a credit or debit card.
2. When the payment goes through, Nimzo creates a `technician` account with the email, name and phone the technician gave Stripe, and emails them a link to create their password.
3. The link opens a page on the panel's domain where the technician chooses a password. Once it is saved, the page shows the button to download the Android app.
4. The APK lives in a private bucket and is only downloaded through a short-lived signed URL, after signing in. Technicians who already have an account can download it again (new device, new version) from a page where they sign in.
5. The account stays active while the subscription is paid. When the subscription ends (cancelled at the end of the year, or the renewal could not be charged after Stripe's retries), the account is deactivated the same way an admin deactivates it today: banned in Auth and `profiles.is_active = false`. Nothing is deleted. If the technician subscribes again with the same email, the same account is reactivated with all its data.
6. Admins see each technician's subscription status and renewal date in the panel (Usuarios → editar).

## Non-goals

- OXXO, bank transfers or any payment method other than cards (decided: card only, so renewals charge themselves).
- CFDI invoices. Stripe does not issue Mexican invoices. Invoicing stays manual for now.
- Coupons, trials, monthly plans, several seats per payment, price changes from the app.
- Renewal reminders and receipts written by Nimzo. Stripe sends its own receipts and upcoming-renewal reminders (turned on in the Stripe dashboard).
- Changes to the mobile app. A deactivated technician is already signed out and cannot sign in (`session-provider.tsx` only accepts active profiles).
- Resending an expired activation link by the technician themself. An admin can already set a new password from the panel (Usuarios → credenciales).
- Calling the Stripe API. Everything Nimzo needs arrives in the webhook events, so no Stripe secret key is stored anywhere.

## Anti-goals

- A payment that goes through without an account being created, or an account that never receives its email. Every failure answers 500 so Stripe retries the event (it retries for up to 3 days).
- Two accounts or two welcome emails for one payment when Stripe delivers the same event twice.
- Deactivating an account that was not created by a subscription (accounts created by hand from the panel stay under the admins' control), or ever touching an admin account.
- A password that travels by email.
- A public download URL for the APK.

## How it works

```
Technician → Stripe Payment Link ($3,500 MXN/year, card) → pays
    → redirected to {panel}/gracias  ("Revisa tu correo")
Stripe → POST /functions/v1/stripe-webhook  (signed event)
    checkout.session.completed → create or reactivate the account,
                                 save the subscription, send the email
    customer.subscription.updated / deleted → mirror the status,
                                 activate or deactivate the account
Email → {panel}/activar?token=…  → chooses a password → "Descargar Nimzo"
Later → {panel}/descargar → signs in → "Descargar Nimzo"
```

### Stripe setup (done by the owners in the Stripe dashboard, test mode first)

- Product **Nimzo**, price **$3,500 MXN, recurring every year**. The price includes IVA, as the law requires for consumer prices in Mexico.
- Payment Link for that price: cards only, collects the phone number, redirects to `{panel}/gracias` after paying.
- Customer portal turned on (update card, cancel at the end of the period). Its login link goes in the emails.
- Webhook endpoint `https://{project-ref}.supabase.co/functions/v1/stripe-webhook` with the events `checkout.session.completed`, `customer.subscription.updated` and `customer.subscription.deleted`.
- Step-by-step guide in Spanish: `docs/stripe-suscripciones.md`.

### Database (one migration)

- `public.subscriptions`: one row per technician.
  - Columns: `technician_id` (unique, references `profiles`), `stripe_customer_id`, `stripe_subscription_id` (unique), `status` (Stripe's codes as-is: `active`, `trialing`, `past_due`, `unpaid`, `canceled`, `incomplete`, `incomplete_expired`, `paused`), `current_period_end`, `status_at` (when Stripe created the event that set the status; older events are ignored), `created_at` and `updated_at`.
  - RLS: admins read every row and a technician reads their own. Nobody writes through the API; only the Edge Function writes, with the service role.
- `public.stripe_webhook_events`: the id and type of every event handled, so a repeated delivery is skipped. RLS on with no policies (service role only).
- Private bucket `app-releases`.
  - The APK is stored at `android/nimzo.apk`, with the MIME type `application/vnd.android.package-archive`.
  - Active technicians and admins can read it, which is what lets them create a signed URL. Only admins can upload, replace or delete it.
- Tests in `supabase/tests/`: who can read and write each table and the bucket.

### Edge Function `stripe-webhook`

- `handler.ts` holds the logic behind a small backend interface. `index.ts` wires it to supabase-js and Resend. Same pattern as `admin-users` and `send-report-email`.
- `verify_jwt = false`, because Stripe does not send a Supabase JWT. The function checks the `Stripe-Signature` header itself:
  - HMAC-SHA256 with Web Crypto;
  - constant-time comparison;
  - 5-minute tolerance.
  - A bad signature answers 400.
- Each event id is claimed in `stripe_webhook_events` first; an event that is already there answers 200 and does nothing. If handling fails, the claim is removed and the function answers 500, so Stripe retries.
- **`checkout.session.completed`**, only for `mode = subscription` and `payment_status = paid`:
  - **Email:** `customer_details.email`, in lower case.
  - **New email:** create the user with `email_confirm: true`, `app_metadata.role = technician` and the name in `user_metadata.full_name`. The existing trigger creates the profile, and the phone is saved on it.
  - **Existing technician:** reactivate the account if it was deactivated.
  - **Existing admin:** ignore the event and log it, without touching the account.
  - **Subscription row:** upsert it by technician, with status `active` and `current_period_end` one year after the payment (the checkout event carries no period, and Stripe may send no subscription update until the renewal; the next update replaces it with Stripe's value).
  - **Email to the technician:** a recovery token is generated (`auth.admin.generateLink({ type: 'recovery' })`). The function uses only the `hashed_token`, not Supabase's own link, and emails `{panel}/activar?token=…` through Resend. The subject depends on the case: "Bienvenido a Nimzo: crea tu contraseña" for a new account, "Tu suscripción a Nimzo está activa" for a returning one. The email also includes the customer portal link.
- **`customer.subscription.updated` / `customer.subscription.deleted`:**
  - Look up the row by `stripe_subscription_id`. If there is none, answer 200 and do nothing: the checkout event creates it.
  - Skip the event if it is older than `status_at`.
  - Save the status and `current_period_end`. Since Stripe's 2025 API versions this lives on the subscription item, so read the item first and fall back to the top level.
  - `active`, `trialing` and `past_due` keep the account active (`past_due` means Stripe is still retrying the card). `canceled`, `unpaid`, `incomplete_expired` and `paused` deactivate it. `incomplete` changes nothing.
  - A subscription cancelled "at the end of the period" stays `active` until the year ends. Only then does Stripe send `deleted` and the account is deactivated.
- Any other event answers 200 and does nothing.
- New secrets:
  - `STRIPE_WEBHOOK_SECRET`;
  - `ACCOUNT_EMAIL_FROM` (the sender, for example `Nimzo <cuentas@…>`);
  - `STRIPE_PORTAL_URL`;
  - `PANEL_URL`.
  - `RESEND_API_KEY` is reused.
- Activation link lifetime: Auth's `otp_expiry` goes from 1 hour to 24 hours (`supabase/config.toml` and the dashboard setting). An expired link shows a message on the activation page saying to contact support, and an admin sets a password from the panel.
- Tests with Node in `supabase/tests/stripe-webhook-function.test.mjs`:
  - signatures: valid, invalid, expired and missing;
  - new account;
  - returning technician;
  - admin email;
  - repeated event;
  - out-of-order events;
  - each status mapping;
  - a failure that releases the claim.

### Panel pages (public, outside the admin session)

These pages use a separate Supabase client that keeps the session only in memory, so they never touch the admin's stored session. They follow the panel's MUI theme and the layout of the login page (one white box), and their copy is in Spanish and uses tú.

- `/gracias`: "Recibimos tu pago. Te enviamos un correo para crear tu contraseña." Static.
- `/activar?token=…`:
  1. The technician types the new password twice; it is checked with `passwordProblem` from `@nimzo/shared`.
  2. "Activar mi cuenta" runs `verifyOtp({ type: 'recovery', token_hash })` and then `updateUser({ password })`. The token is only checked on the button press, so mail scanners that open links do not use it up.
  3. Once activated, the page shows the "Descargar Nimzo para Android" button (a signed URL valid for 10 minutes) with three short install steps, then signs out of the in-memory session.
  4. An invalid or expired token shows what to do.
- `/descargar`: email and password, then the same download button. Only for active technicians.
- Usuarios → editar shows a "Suscripción" box with the status in Spanish and the renewal date. The status codes and their Spanish labels live in `packages/shared/src/subscription.ts`, next to `report.ts`.

### Docs

- `docs/stripe-suscripciones.md` (Spanish) covers:
  - the Stripe setup;
  - setting the secrets;
  - deploying the function;
  - uploading a new APK;
  - testing with Stripe test mode and the Stripe CLI.
- `CLAUDE.md` and `docs/project-structure.md` describe the new function, secrets, bucket and pages.
- The privacy notice must name Stripe (issue #213).

## Decisions taken with the owners

1. **APK size.** The project is on Supabase Pro. The `app-releases` bucket accepts files up to 150 MB and the project-wide upload limit is raised to match (Storage settings in the dashboard; `file_size_limit` in `config.toml`). The APK keeps both arm64 and armv7, so it also installs on low-cost tablets that run 32-bit Android.
2. **Domain.** The public pages live in the admin panel app on its Vercel domain (`nimzo-app-web.vercel.app` today, or the custom domain it gets later). `PANEL_URL` holds it.
3. **A second payment from an active subscriber** (the Payment Link cannot block it): the newest subscription is linked to the account and the function logs a warning with both subscription ids, so an admin can refund the duplicate in Stripe.

## Left to the builder

The page layouts, the email HTML, error copy, and how the backend interface is split, as long as they follow the rules above and the UX rulebook.
