# Companies: technicians of one company share clients, reports and observations

Date: 2026-12-29. Status: draft for review. Changes the ownership model of `2026-10-26-independent-technicians-and-reports-design.md` and the billing unit of `2026-12-21-bank-transfer-subscriptions-design.md`. Tracking issue: #234 (work split into #225 to #233). Resolves the decision in #214.

## Why

Nimzo is now sold to **companies**: teams of fire-protection technicians that work the same clients. Today every client, branch, system, package and report belongs to a single technician, and a technician never sees another technician's data. A company's technicians need the opposite. They should see the same clients, the same report history and the same observations, so that a technician going to a branch for the first time knows what colleagues found there before.

The boundary moves from the **technician** to the **company**. Isolation between companies stays as strict as isolation between technicians is today.

## Decisions

- **The company pays and a Nimzo admin creates its technicians** from the panel. Public sign-up stays disabled.
- **No roles inside a company.** Every technician of a company sees and does the same things. There is no company manager in the app or the panel.
- **The independent technician still exists** as a company of one. The migration gives every existing technician their own company, so nobody gains or loses access.
- **Shared within a company:** clients, branches, systems, service packages, sent reports (with their PDF, photos and signatures), email delivery status, and the observations inside those reports.
- **Observations from any technician of the company are shown to all of them** in the previous-visits observation panel while filling a form.
- **The shared history is for the field, without a connection.** Technicians consult previous PDFs and observations offline.
- **Not shared:** drafts (Activo/Pendiente) stay on the device of whoever started them, and notes stay personal.
- **The company logo** prints in the PDF header, the same for all its technicians.
- **Billing is per company**, independent of how many technicians it has. There is one `paid_until` for all of them. The price is **editable**: a base price in Herramientas → Cobro, and an optional price for a single company, edited by an admin.

## Goals

1. Row-level security makes access across companies impossible, whatever the client sends. Inside a company, every technician can read and write the shared catalogs and read the shared reports.
2. A technician, offline, sees in Historial and in the observation panel the reports their colleagues sent, and opens the PDFs and photos of recent visits.
3. A new device or a reinstall recovers the company's history at the first sync (#214).
4. Existing technicians notice no change: same data, same price, same `paid_until`.
5. One payment activates every technician of the company until the same date. Adding a technician mid-year needs no new payment.
6. Every new table, column and policy is covered in `supabase/tests/`: company A members can read and write what they should, and company B can do nothing with company A's data.

## Non-goals

- Roles or permissions that differ inside a company.
- Sharing drafts or continuing a colleague's report.
- Moving a client from one company to another.
- Merging duplicate clients when two independent technicians join one company.
- Per-technician pricing or proration.
- Changing how reports are sent, numbered or emailed.

## Anti-goals

- Any query, view, function, storage path or email through which a technician can read or infer another company's rows, including names, emails and prices.
- A technician being able to change their own company, or a row's company.
- Sent reports becoming editable through the new paths, by anyone.
- The device filling up with files because a large company has years of reports.
- An existing technician losing access, data or paid time during the migration.

## Current state

- `clients`, `branches`, `systems`, `service_packages` and `service_package_forms` have `technician_id`, copied from the parent by owner triggers. Policies are `technician_id = auth.uid()` for technicians and everything for admins.
- `reports` (sent only, immutable, platform-wide `folio`): technicians read and insert their own. `report_deliveries`: technicians read the rows of their own reports.
- Storage `report-files`: `{technician_id}/{report_id}/...`. Technicians upload to and read only their own folder.
- `profiles.logo_path` points to `company-logos/{user_id}/`. The technician edits it in Perfil and the PDF uses it.
- `subscriptions` (key `technician_id`) and `subscription_payments` (`technician_id`). `billing_settings` is a single row with `price`. `record_subscription_payment` moves `paid_until`. `subscription-jobs` deactivates a technician 7 days after `paid_until`.
- Mobile: SQLite tables keyed by `technician_id`. The catalog sync downloads `.eq('technician_id', ...)` and upserts local changes. The local `reports` table holds drafts, pending reports and reports **sent from this device**. Historial and `readBranchReports` (observation panel, max 20 visits) read only that table. Observation photos show only if the file is on the device.
- `CLAUDE.md` says "Don't add other sync paths" and describes the independent-technician model.

## Design

### 1. Companies

New table `public.companies`:

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` primary key default `gen_random_uuid()` | |
| `name` | `text` not null | |
| `contact_email` | `text` | billing and subscription notices |
| `contact_phone` | `text` | |
| `logo_path` | `text` | `company-logos/{company_id}/...` |
| `is_active` | `boolean` not null default true | |
| `created_at`, `updated_at` | `timestamptz` | `private.set_updated_at()` |

- `profiles.company_id uuid references companies (id) on delete restrict`. It is required for `technician` and null for `admin` (check constraint). Only admins change it, enforced by `private.protect_profile_privileges()`.
- A `before` trigger on `profiles` keeps it consistent, so the existing account-creation paths keep working unchanged. An admin never has a company. A technician created without one gets a new company of one, named after them (or `Empresa sin nombre`). A technician created with `app_metadata.company_id` joins that company, and an unknown id makes the account creation fail.
- `private.current_company_id()`: a stable `security definer` helper returning the caller's company, used in policies as `(select private.current_company_id())`.
- Policies: a technician reads only their own company. Admins (aal2, `private.is_admin()`) read, create and update all. Nothing is deleted.
- The company price is **not** a column here. Technicians and admins both query as `authenticated`, so a column cannot be hidden from one and shown to the other; the price lives in an admin-only table (section 5).
- Migration: one company per existing technician, named after the technician, with `contact_email` set to the technician's email. `logo_path` is copied in step 4.

### 2. Shared catalogs

- Add `company_id uuid not null` to `clients`, `branches`, `systems`, `service_packages` and `service_package_forms`.
  - On `clients` it comes from the creating technician's company (or the admin's choice).
  - On children it is copied from the parent by the existing owner triggers.
  - It never changes. Index it.
- `technician_id` stays and means **who created the row**. It no longer controls access.
- Policies for technicians: select, insert and update where `company_id = (select private.current_company_id())`. Deletion stays as today: none, except package forms of the company's own packages. Admins: all.
- Triggers reject:
  - a parent from another company;
  - inserting into an inactive company;
  - any change to `company_id`.
- **Concurrent offline edits:** the most recent edit wins. The builder chooses the mechanism, for example a trigger that ignores an update whose client-side `updated_at` is older than the stored one, so a stale upload does not overwrite a newer edit. Losing an edit to a colleague's later edit is accepted.
  - Built in #226: an upload that sets `updated_at` keeps it as the time of the edit (capped at `now()`), and one older than the stored edit is ignored. An upload without `updated_at`, as every app version sends today, is stamped with `now()`. The app starts sending it in #231.
- The mobile app uploads with an upsert, and Postgres runs the insert triggers and the insert policy on the proposed row even when the row exists. For an existing id the owner trigger only copies the stored `company_id`. The rule that a technician creates rows in their own name lives in the trigger, so a colleague can upload edits to rows created by a technician who was later deactivated or moved.
- Backfill `company_id` from the owning technician's new company.

### 3. Shared reports and files

- `reports.company_id uuid not null`, set on insert from the sending technician's company and covered by the immutability trigger. Backfill it, which needs a migration step that briefly allows writing only that column; the builder decides how.
- Select: technicians read reports where `company_id` is their company. Insert is unchanged: `technician_id = auth.uid()`, and the client, branch and system must be in the technician's company (adapt the fit trigger from technician to company).
- `report_deliveries`: technicians read the rows of their company's reports. Asking for the email again, done today automatically by the app, stays limited to the technician's own reports.
- Storage `report-files`: paths do not change. Add a read policy that lets a technician read `{technician_id}/...` when that technician belongs to the caller's company, through a `private` helper. Upload stays limited to the caller's own folder. Nobody overwrites or deletes.
- `folio`, PDF generation on the device and `send-report-email` are unchanged.

### 4. Company logo

- The logo moves to `companies.logo_path`, stored in `company-logos/{company_id}/`. Existing files are copied, and the profile column is dropped once the apps no longer read it.
- Any technician of the company can change it from Perfil, as today, and admins from the panel. A new logo gets a new file name and the old file is removed, as today.
- The app downloads the company logo with the catalogs, so the PDF still has it offline.

### 5. Billing per company

- `subscriptions` becomes keyed by `company_id`, and `subscription_payments` gets `company_id`. Keep the payment's `technician_id` only if it is useful as "who it was registered for"; the builder decides. Payments stay insert-only, and a repeated SPEI tracking key is still not recorded twice.
- **Price:** an admin-only table keyed by `company_id` (for example `company_prices`, readable and writable only by admins) holds the optional company price. The suggested amount is that price if set, otherwise `billing_settings.price`. `/contratar` shows the base price. Changing a price never alters registered payments; it applies from the next one. Technicians cannot read or edit a company's price through the API. They see it only in the subscription notices emailed to them.
- **Registrar pago** (`subscriptions` Edge Function): the admin picks or creates the company, then creates or reactivates its technicians. Each new technician gets the "Crea tu contraseña" email, as today. `record_subscription_payment` moves the company's `paid_until` with the same year rules as today.
- **Adding a technician mid-year:** no payment. The admin adds them to the company, and they are covered until the company's `paid_until`.
- **`subscription-jobs`:** notices go to the company `contact_email` and to its active technicians, and show the company's price. After the 7-day grace period, the job deactivates **every** technician of the company. It still never touches accounts an admin deactivated by hand, and it never reactivates.
- Migration: each technician's subscription and payments move to their company of one, with the same `paid_until`.
- Update `/contratar`, the Registrar pago dialog and `docs/suscripciones.md`.

### 6. Panel

- New **Empresas** resource, following `apps/admin/src/pages/clients/` and `docs/ai/material-ui.md`. It holds the name, contact, logo, active flag, company price (empty means the base price), technicians, and the subscription box with payments.
- Usuarios: creating a technician requires a company, either an existing one or a new company of one. An admin can move a technician to another company. Their past rows keep their original `company_id` (see Left open).
- Clients, branches, systems and packages are created for a **company** instead of a technician. Lists show and filter by company and keep a "Creado por" column.
- Reportes: filter by company.

### 7. Mobile: shared catalogs

- SQLite catalog tables get `company_id`. Queries switch from `technician_id` to `company_id`. The sync downloads by `company_id` and keeps upserting local changes, including changes to rows a colleague created.
- The current user's company id comes from their profile and is cached on the device for offline use.
- Drafts, pending reports and notes stay keyed by the technician.

### 8. Mobile: company history offline (new sync path)

- With a connection, the app downloads the rows of the company's sent reports, paged and incremental by `sent_at`. It takes the columns Historial and the observation panel need (ids, `folio`, `technician_id`, form, `answers`, `snapshot`, dates) plus the sender's name, but no files. The same download restores history on a new device.
- Recommended storage: the existing local `reports` table with status `sent`, since Historial and `readBranchReports` already read it. Queries switch to `company_id`. The email retry loop (`report-email-sync.ts`) and actions on own reports must filter to the current technician. The builder may choose a separate table instead if it keeps those queries simpler.
- **Historial** lists the company's reports with who sent each one, and adds a "Míos" filter. Own reports keep their current actions.
- The **observation panel** reads the company's reports for the branch, so observations from any technician appear.
- `CLAUDE.md`: add this path to the offline-first sync list.

### 9. Mobile: files offline

- With a connection, in the background, download the PDF (`report.pdf`) and the observation photos of the **last 20 visits per branch**, the same limit as `maxHistoryVisits`.
- Files that fall out of that window are deleted from the device.
- Older reports open their PDF through a signed URL when online. Offline, the app says that PDF is not on this device.
- In the observation preview, a colleague's photos look the same as the technician's own.

### 10. Documentation

- `CLAUDE.md`: company model under Architecture and Security, billing per company, the new sync path.
- `docs/project-structure.md`: new table, columns, policies and helper.
- `docs/suscripciones.md` (Spanish): company billing and editable price.
- Close #214 with a link to this design.

## Order of work

1. #225 companies and `profiles.company_id`
2. #226 shared catalogs, after #225
3. #227 shared reports and files, after #226
4. #228 company logo, after #225
5. #229 billing per company, after #225
6. #230 panel, after #226
7. #231 mobile catalogs, after #226
8. #232 mobile company history, after #227
9. #233 mobile files offline, after #232

Migrations are checked with `pnpm db:dry` and applied only by the software lead (`pnpm supabase db push`) after review. Edge Functions are deployed the same way. Database steps must keep the current apps working until the new mobile build is out. For example, keep `technician_id` filters valid, and keep `profiles.logo_path` until the app reads the company logo.

## Decided after the design

- **Roles never change (#226).** Turning a technician into an admin and back would leave them in a new, empty company, without their clients, reports or paid time. The database rejects any change of `profiles.role`, `admin-users` refuses it and the panel shows the role read-only. Someone who needs the other role gets a separate account.
- **Billing per company (#229).**
  - `subscription_payments.technician_id` stays, optional, for the payments registered before companies; new payments leave it empty.
  - Payments are readable only by admins, because their amounts reveal the company price. Technicians still read their company's `subscriptions` row (dates only).
  - The daily job records the technicians it deactivated in `subscriptions.deactivated_technicians`. The next payment reactivates exactly those. A technician an admin deactivated by hand is reactivated only if the admin ticks them in Registrar pago.
  - Registrar pago refuses an email of a technician of another company, because moving technicians is #230.
  - Adding a technician mid-year goes through the `subscriptions` function (`add_technician`). It needs a company with a current subscription (or in its grace period), and the new account gets the "Crea tu contraseña" email with the company's date.
- **Shared reports (#227).**
  - `check_report()` always sets `reports.company_id` from the sender's profile, ignoring any value the device sends.
  - The backfill is a plain update, because `keep_report()` did not cover the new columns until the same migration redefined it. Existing reports get the sender's current name.
  - The report-files read policy follows the company of each report (`private.can_read_report_file()`), so a technician who moves to another company leaves the files of their old reports with the old company. While a report has not arrived yet, only its sender reads its folder.
  - Technicians still read only their own profile. `check_report()` also sets `reports.technician_name`, the sender's name when the report arrived, so colleagues see who sent it, offline too, without reading other profiles. It never changes, like the rest of the report. Showing it in the app is part of #232.

## Left open

- Moving a technician to another company: whether their past clients and reports move with them. Proposed: they stay with the old company, because reports are immutable and belong to the company that served the client.
- Moving a technician to another company still lets an admin set `company_id = null`, which creates a new company of one instead of being rejected.
- When two independent technicians join one company, merging their companies and clients is out of scope. An admin moves the technicians, and their old companies' data stays apart.

## Left to the builder

- Migration file names, order of steps, trigger and helper names.
- The "last edit wins" mechanism for catalogs.
- The local storage of downloaded reports (same table recommended) and the background download scheduling.
- Test layout in `supabase/tests/`, following `harness.mjs`.
