# Companies table Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `public.companies` and `profiles.company_id` so every technician belongs to exactly one company (issue #225), without changing what anyone can see in the catalogs or reports yet.

**Architecture:** One migration. It adds the table, the profile column, and a `before` trigger that assigns a company automatically: a technician who arrives without one gets a new company of one, and an admin never has one. Because of this trigger, the existing account-creation paths (`admin-users`, `subscriptions`) keep working unchanged. A `private.current_company_id()` helper is added for the policies of #226 and #227.

**Tech Stack:** Supabase Postgres (plpgsql, RLS), PGlite tests with Node's test runner (`supabase/tests/harness.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-29-companies-design.md`, section 1.

## Global Constraints

- All SQL in lowercase; header comment with purpose, affected objects and notes (`docs/ai/supabase/create_migration.md`). SQL comments are allowed in migrations, as in every existing migration.
- Everything stored is in English (names, enum values, constraint names).
- Role checks go through `(select private.is_admin())` and `(select auth.uid())`. `private.is_admin()` is true only for an aal2 session.
- Helpers in `private`, `security definer`, `set search_path = ''`, with execute revoked from `public, anon` and granted to `authenticated` only when policies need it.
- One policy per operation; `revoke all ... from anon` on the new table.
- No delete policy on `companies`: deactivate with `is_active`.
- Create the migration with `pnpm db:new companies`. Do not run `pnpm supabase db push` (only the software lead does, after review).
- `packages/shared/src/database.types.ts` is regenerated with `pnpm db:types` after the push, so it is not edited here: nothing in the apps reads companies yet.

## Deviation from the spec (decided while planning)

`companies.price` is **not** added. Technicians and admins both query as `authenticated`, so a column cannot be hidden from technicians and shown to admins with grants. The company price moves to #229, in an admin-only table keyed by `company_id`. Task 2 updates the spec and the issue.

## Review Focus

1. Changing a technician to admin (and back) through `admin-users`, which updates `profiles.role` with the service role: must not fail, must clear or create the company. Tested in Task 1.
2. `app_metadata.company_id` pointing to a company that does not exist: account creation must fail, not silently create a company of one. Tested in Task 1.
3. A technician with an empty name and no email: the company still gets a non-blank name. Tested in Task 1.
4. Deactivated technicians during the backfill: they also get a company, so the constraint holds for every technician. Tested in Task 1.
5. An admin session at aal1, which happens before the TOTP code: must not read or write companies. Tested in Task 1.

---

### Task 1: Companies migration and tests

**Files:**
- Create: `supabase/migrations/<timestamp>_companies.sql`, with the timestamp from `pnpm db:new companies`
- Create: `supabase/tests/companies.test.mjs`

**Interfaces:**
- Consumes: `private.is_admin()`, `private.current_user_role()`, `private.set_updated_at()`, `private.handle_new_user()` and `private.protect_profile_privileges()`. The latest versions of the last two are in `20261016172102_profile_email_and_last_sign_in.sql`. Harness: `createTestDb({ before })`, `applyMigrationsFrom(db, first)`, `createUser`, `runAs`.
- Produces, for #226 to #230:
  - Table `public.companies(id uuid pk default gen_random_uuid(), name text not null, contact_email text, contact_phone text, logo_path text, is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`.
  - `public.profiles.company_id uuid references public.companies (id) on delete restrict`, indexed.
  - `private.current_company_id() returns uuid`, granted to `authenticated`.
  - `private.new_company_for_profile(full_name text, email text) returns uuid`, not granted.
  - `app_metadata.company_id` on account creation joins an existing company.

- [ ] **Step 1: Write the failing tests** in `supabase/tests/companies.test.mjs`

Use ids in the style of the other tests (`00000000-0000-0000-0000-0000000000d1`, ...). Insert users directly into `auth.users` when `app_metadata` needs more than `role`. Run admin calls with `runAs(db, 'authenticated', ADMIN, ...)`; it defaults to aal2.

```js
test('a new technician gets a company of one named after them')
  // createUser(TECH, { fullName: 'Técnica Demo' })
  // profiles.company_id is not null; companies.name === 'Técnica Demo'
test('a technician with no name or email still gets a company with a name')
  // createUser(BLANK, { fullName: '' }); company name === 'Empresa sin nombre'
test('a technician created with app_metadata.company_id joins that company')
  // insert company as superuser; insert auth.users with raw_app_meta_data {role:'technician', company_id}
  // profile.company_id === that id; no extra company created (count before/after)
test('account creation fails when app_metadata.company_id does not exist')
  // insert auth.users with a random uuid company_id rejects
test('a new admin has no company')
test('changing a technician to admin clears the company, and back to technician creates a new one')
  // as superuser: update profiles set role='admin' → company_id null
  // update role='technician' → company_id not null and different from the first
test('existing technicians get one company each, deactivated ones included, and admins none')
  // createTestDb({ before: '<timestamp>_companies.sql' }); two technicians (one with is_active=false) + one admin
  // applyMigrationsFrom(db, '<timestamp>_companies.sql')
  // 2 companies, each technician has a different one, admin null
test('a technician reads only their own company')
  // asTech select from companies → exactly one row, their own
test('a technician cannot create, update or delete companies')
  // insert / update / delete as tech: insert fails, update and delete affect 0 rows
test('a technician cannot change their own company_id')
  // asTech update profiles set company_id = OTHER_COMPANY → fails with code 42501
test('an admin creates a company and moves a technician into it')
  // asAdmin insert company returning id; asAdmin update profiles set company_id → affected 1
test('an admin at aal1 and anon cannot read companies')
  // runAs(..., { aal: 'aal1' }) select → 0 rows; runAs(db, 'anon', null, ...) → fails or 0 rows
test('private.current_company_id() returns the caller company, and null for admins and inactive technicians')
  // asTech select private.current_company_id() → their company; asAdmin → null; deactivated tech → null
test('a company name cannot be blank')
  // asAdmin insert company with name '  ' → fails
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test supabase/tests/companies.test.mjs`
Expected: FAIL, with `relation "public.companies" does not exist`.

- [ ] **Step 3: Write the migration**

Create it with `pnpm db:new companies`, then rename the `before` / `applyMigrationsFrom` file name in the test to match. In order:

1. `public.companies` with the Interfaces columns, `check (length(trim(name)) > 0)`, table and column comments, the `private.set_updated_at()` trigger, and RLS enabled.
2. `private.new_company_for_profile(full_name text, email text) returns uuid`: inserts a company named `coalesce(nullif(trim(full_name), ''), nullif(trim(email), ''), 'Empresa sin nombre')`, with `contact_email = email`, and returns its id. Revoke execute from `public, anon, authenticated`.
3. `profiles.company_id` (nullable for now), its index, and its comment.
4. `private.assign_profile_company()`, a `before insert or update of role, company_id` trigger on `profiles`, named `profiles_assign_company`. Its name must sort before `profiles_protect_privileges` (triggers fire alphabetically). Rules:
   - role `admin` sets `company_id = null`;
   - role `technician` with `company_id is null` sets it to `private.new_company_for_profile(new.full_name, new.email)`.
5. Backfill: `update public.profiles set company_id = private.new_company_for_profile(full_name, email) where role = 'technician' and company_id is null;`
6. `alter table public.profiles add constraint profiles_company_matches_role check ((role = 'technician') = (company_id is not null));`
7. `create or replace function private.handle_new_user()`: same as the latest version, also inserting `company_id = (new.raw_app_meta_data ->> 'company_id')::uuid`. A missing key gives null, which the trigger fills; an unknown id fails on the foreign key.
8. `create or replace function private.protect_profile_privileges()`: same as the latest version, adding `new.company_id is distinct from old.company_id` to the "only administrators" check (`42501`), with the message `'only administrators can change role, is_active or company_id'`.
9. `private.current_company_id() returns uuid`: `language sql stable security definer set search_path = ''`. It selects `company_id` from the caller's active profile (`id = (select auth.uid()) and is_active`). Revoke execute from `public, anon`; grant it to `authenticated`.
10. Policies on `companies`, one per operation:
    - "Technicians can view their own company" (select, `id = (select private.current_company_id())`);
    - "Administrators can view all companies" (select);
    - "Administrators can create companies" (insert);
    - "Administrators can update companies" (update, using and with check `(select private.is_admin())`).
    
    Then `revoke all on public.companies from anon`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test supabase/tests/companies.test.mjs`
Expected: PASS, all 14 tests.

- [ ] **Step 5: Run the whole database suite**

Run: `pnpm test:db`
Expected: PASS. Existing tests create technicians without a company and must keep passing thanks to the trigger. If one asserts the exact column list of `profiles` or the error message of `protect_profile_privileges`, update that assertion.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/*_companies.sql supabase/tests/companies.test.mjs
git commit -m "feat(db): add companies and the technician company"
```

### Task 2: Documentation, spec amendment and full check

**Files:**
- Modify: `docs/superpowers/specs/2026-12-29-companies-design.md`: section 1 (drop `price`, describe the assignment trigger and `app_metadata.company_id`) and section 5 (the company price lives in an admin-only table keyed by `company_id`).
- Modify: `docs/project-structure.md`: the new migration, table, helper and trigger, where the other tables are listed.
- Modify: `CLAUDE.md`: in the Security rule, after the "New users get a profile automatically" sentence, add that every technician belongs to one company (`profiles.company_id`, set from `app_metadata.company_id` or a new company of one), that admins have none, and that only admins change it. Do not describe shared catalogs yet (#226).

- [ ] **Step 1: Make the three doc edits above**
- [ ] **Step 2: Run `pnpm check`**. Expected: every step passes. Format any changed Markdown with `pnpm format` if `format:check` fails.
- [ ] **Step 3: Check the migration against the cloud.** Run `pnpm db:dry`. Expected: it lists only the new companies migration, without errors. If the CLI is not linked or logged in, say so and skip; do not run `db push`.
- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/specs/2026-12-29-companies-design.md docs/project-structure.md CLAUDE.md
git commit -m "docs: document companies and move the company price to billing"
```
- [ ] **Step 5: Update issue #229** with `gh issue edit`, replacing `companies.price` with "an admin-only table keyed by `company_id`" in its "Precio editable" bullet.
