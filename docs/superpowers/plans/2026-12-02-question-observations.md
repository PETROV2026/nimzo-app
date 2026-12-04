# Question Observations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Observaciones section of the 26 service forms with optional observations attached to each failed question, and show the device's observation history for the branch in the Reporte de observaciones form.

**Architecture:**
- **Form definitions:** A service form's definition still gets a hidden `observations` node, renamed `question_observations`, whose entries also store the key of the question they belong to. Because of that, `visibleValues`, `missingRequired`, photo cleanup and read-only mode keep working on one list.
- **Pure helpers:** A new module in `apps/mobile/src/forms/question-observations.ts` holds the pure rules: which answers fail, the stable question key, and the entries of a question. Another, in `apps/mobile/src/reports/observation-history.ts`, builds the history from local reports.
- **UI:** The UI adds a footer under each `check` and `yes_no` field, a modal per question, and a history panel in the observations report.

**Tech Stack:**
- Expo SDK 58 and React Native 0.88
- react-hook-form (`useFieldArray`, `useWatch`)
- NativeWind
- Reanimated 4
- expo-sqlite
- Zod 4 in `@nimzo/shared`
- Node test runner (`pnpm test:mobile`, `pnpm test:forms`)

**Spec:** `docs/superpowers/specs/2026-12-02-question-observations-design.md`

## Global Constraints

- **No code comments** anywhere, except toolchain directives. Code, identifiers and file names are in English; user-facing text is in Spanish.
- **Stored keys are English and exactly these:** `question_observations`, `question`, `row_id`, `observeOn`. `observeOn` takes the value `"no"`. The legacy key `service_observations` is only read, by the history.
- **The modal exists only in forms whose JSON has `serviceObservations: true`.** That is the 26 service forms. The four administrative forms never open it.
- **What fails:**
  - a `check` answer whose `status` is `'x'`;
  - a `yes_no` answer `'no'` on a field with `observeOn: 'no'`. Only `diesel_pump_annual`'s `pump_approved`, `engine_approved` and `controller_approved` get that property.
- **Required fields:** in a question observation, `observation` and `classification` are required and `photos` (count 4) is optional. The observation report's own `observationFields` stay unchanged.
- **Mobile UI:**
  - colors only from `apps/mobile/src/theme/colors.js` through NativeWind classes; no hex in screens;
  - icons only from `@/components/icon`;
  - `font-sans*` on every `Text`;
  - touch targets ≥ 56 px, main actions 64 px, ≥ 8 px apart;
  - copy says "este dispositivo", never "tablet".
- **Visual design** follows the spec's "Visual design" section. Motion is 150–300 ms ease-out with Reanimated and respects reduced motion.
- **Offline first:** no network access and no new sync path. The history reads only the local SQLite `reports` table.
- **Mobile installs:** use `npx expo install`. No new dependency is expected (`expo-crypto` already provides `randomUUID`).
- **Conflict with PR #152:** it moves `apps/mobile/src/forms/form-values.ts` to `packages/shared/src/form-values.ts`. If #152 is merged before this branch, merge `develop` and apply the same edits to the shared file.
- **Before declaring the work done**, run `pnpm check`: format, audit, lint, typecheck, build, test:db, test:forms and test:mobile.

## Review Focus

1. **A list or equipment row deleted in front of another row:** the observations stay with the right row, because keys use `row_id` and the entry `key`, never the index. Pinned in Task 2 (`keys survive deleting an earlier row`).
2. **A draft reopened with X answers, or a read-only report:** no modal pops up; only a tap that changes the answer to failing opens it. Pinned in Task 2 (`opensOnChange`).
3. **Switching the service type or a `visibleWhen` that hides a failed question:** its observations are dropped from the saved values. Pinned in Task 2 (`hidden questions lose their observations`).
4. **Removing observations:** their photos become unused and are cleaned by the existing `unusedPhotoFiles`. Pinned in Task 2 (`removed entries free their photos`).
5. **The history:**
   - never shows the report being filled, another branch's reports or another technician's reports;
   - doesn't crash on an old report whose answers are malformed (`null` rows, a missing `photos`, an unknown `form_code`).

   Pinned in Task 6.

---

### Task 1: Definition schema for question observations

**Files:**
- Modify: `packages/shared/src/form-definition.ts`
- Modify: `packages/shared/src/index.ts`, if exports are listed there
- Modify: `packages/shared/formatos/diesel_pump_annual.json`: add `"observeOn": "no"` to the three fields
- Test: `packages/shared/test/observation-fields.test.ts`, `packages/shared/test/form-definitions.test.ts`

**Interfaces:**
- **Produces:**
  - `questionObservationsKey = 'question_observations'`
  - `legacyServiceObservationsKey = 'service_observations'`
  - `questionObservationFields: FormField[]`: `observation` (required), `classification` (required) and `photos`, copied from `observationFields` with `required: true` on the first two.
  - `FormDefinition.questionObservations?: FormObservations`, replacing `serviceObservations`. Its node is `{ type: 'observations', id: 'question_observations', children: questionObservationFields }`.
  - `yesNoFieldSchema` gains `observeOn: z.literal('no').optional()`.
- **Kept:** the JSON input flag stays `serviceObservations: true`, so the 26 JSON files don't change.

- [ ] **Step 1: Write failing tests**
  - In `observation-fields.test.ts`, test `question observation fields require text and classification`. It asserts:
    - `questionObservationFields.map((f) => [f.id, f.required ?? false])` deep-equals `[['observation', true], ['classification', true], ['photos', false]]`;
    - `observationFields` still has no required field.
  - In `form-definitions.test.ts`, test `service forms get a hidden question observations node`. For every registered form with `serviceObservations` in its JSON, `definition.questionObservations?.id === 'question_observations'`; for the four administrative forms it is `undefined`.
  - In `form-definitions.test.ts`, test `only the three diesel approvals observe on no`. It collects every `yes_no` field with `observeOn` across all forms and asserts the list `['diesel_pump_annual:pump_approved', 'diesel_pump_annual:engine_approved', 'diesel_pump_annual:controller_approved']`.
  - In `form-definitions.test.ts`, test `the question observations id is reserved`. A definition using the field id `question_observations` produces a `definitionProblems` message.
- [ ] **Step 2: Run them.** Run `pnpm test:forms`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - Rename the output property and the reserved id in `formDefinitionSchema`'s transform, in `DefinitionShape` and in `definitionProblems`.
  - Add `observeOn`.
  - Add the three `observeOn` entries in the JSON.
- [ ] **Step 4: Fix the callers until types pass.** Rename every use of `definition.serviceObservations` and `serviceObservationsKey` in mobile:
  - `form-values.ts`
  - `form-renderer.tsx`
  - `form-navigation.tsx`
  - the tests

  Rendering stays as it is until Task 5.
- [ ] **Step 5: Verify.** Run `pnpm test:forms && pnpm test:mobile && pnpm typecheck`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat(forms): question observations node and observeOn`.

### Task 2: Pure rules for question observations

**Files:**
- Create: `apps/mobile/src/forms/question-observations.ts`
- Modify: `apps/mobile/src/forms/form-values.ts`: `visibleValues` and `missingRequired`
- Test: `apps/mobile/test/question-observations.test.ts`

**Interfaces:**
- **Consumes:** `questionObservationsKey`, `FormDefinition`, `FormField` and `FormValues` (Task 1); `hiddenInNodes`, `formSections`, `itemSections`, `visibleValues` and `missingRequired` (`form-values.ts`).
- **Produces**, all pure, with no React Native imports:
  - `fails(field: FormField, value: unknown): boolean`
  - `opensOnChange(field: FormField, previous: unknown, next: unknown): boolean`: true only when `!fails(previous) && fails(next)`.
  - `questionKey(name: string, values: FormValues, definition: FormDefinition): string | undefined`: converts a react-hook-form name into the stable key.
    - `diesel` → `diesel`.
    - `<items.id>.<i>.<field>` → `<items.id>:<entry.key>:<field>`.
    - `<list.id>.<j>.<field>` → `<list.id>:<row.row_id>:<field>`.
    - Nested list rows inside items combine both, separated by `:`.
    - Returns `undefined` if a row has no `row_id` or an entry has no `key`.
  - `questionName(key: string, values: FormValues, definition: FormDefinition): string | undefined`: the inverse, used to scroll to a question.
  - `entriesOf(values: FormValues, key: string): { index: number; entry: FormValues }[]`
  - `isBlank(entry: FormValues): boolean`: no observation text, no classification and no photos.
  - `isIncomplete(entry: FormValues): boolean`: not blank, and missing `observation` or `classification`.
  - `withRowIds(definition: FormDefinition, values: FormValues, newId: () => string): FormValues`: adds `row_id` to every list row, at the top level and inside items, that lacks one; it never changes existing ids.
  - `keepQuestionObservations(definition: FormDefinition, values: FormValues): FormValues`: keeps only entries whose `question` resolves to a visible field that currently fails.
- **Changes in `form-values.ts`:**
  - `visibleValues` applies `keepQuestionObservations` last.
  - `missingRequired` also runs `collectMissing` over `definition.questionObservations`. Missing ids look like `question_observations.<index>.observation`.
  - `row_id` is ignored by `hasAnswer` and progress, because it is not a field.

- [ ] **Step 1: Write failing tests.** In `question-observations.test.ts`, build small definitions with `formDefinitionSchema.parse` as `form-values.test.ts` does:
  - `fails`:
    - `{status:'x'}` → true;
    - `{status:'ok'}`, `{status:'na'}` and `undefined` → false;
    - `'no'` on a yes_no with `observeOn` → true;
    - `'no'` without `observeOn` → false.
  - `opensOnChange`: undefined → x is true; x → x is false; x → ok is false; ok → x is true.
  - `questionKey`:
    - a top-level field gives its id;
    - an items field gives `units:U-2:pressure`;
    - a list field gives `devices:r1:status`;
    - a list row without `row_id` gives `undefined`.
  - `keys survive deleting an earlier row`: with list rows `[r1, r2]` and an entry for `devices:r2:status`, deleting `r1` makes `questionName` return `devices.0.status`.
  - `hidden questions lose their observations`:
    - a field hidden by `visibleWhen` → its entries are removed by `visibleValues`;
    - an answer changed to `ok` → removed;
    - a still-failing visible question → kept.
  - `removed entries free their photos`: with `unusedPhotoFiles` from `apps/mobile/src/reports/report-rules.ts`, a photo uri only present in a removed entry is reported unused after `visibleValues`.
  - `missingRequired lists incomplete question observations`:
    - an entry with text and no classification yields `question_observations.0.classification`;
    - a blank entry is not reported;
    - a form without the node is unaffected.
  - `withRowIds`: it adds ids only where missing and is idempotent (calling it twice returns equal values with a counter-based `newId`).
- [ ] **Step 2: Run them.** Run `pnpm test:mobile`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the module and the two `form-values.ts` changes. The test imports `../src/forms/question-observations.ts` and `../../../packages/shared/src/...`, as the other mobile tests do.
- [ ] **Step 4: Run them.** Run `pnpm test:mobile`. Expected: all PASS, including the existing `form-values` and `report-rules` tests.
- [ ] **Step 5: Commit** `feat(forms): rules for observations tied to questions`.

### Task 3: Mockups and user approval (stop point)

**Files:**
- Create: an HTML mockup published with the Artifact tool, outside the repo: the question footer in its three states, the modal and the history panel, following the spec's "Visual design" section and `colors.js`.

- [ ] **Step 1:** Build the mockup with real copy:
  - footer: "+ Agregar observación", "2 observaciones", "Falta completar";
  - modal header: breadcrumb "Sección 3 · Batería 2" and the X badge;
  - history: "Observaciones anteriores en esta sucursal".
- [ ] **Step 2: STOP.** Show the user the link and wait for approval or changes before Task 4. Record what they decided in the ledger.

### Task 4: Question footer and observation modal

**Files:**
- Create: `apps/mobile/src/forms/question-observation-footer.tsx`
- Create: `apps/mobile/src/forms/question-observations-dialog.tsx`
- Modify:
  - `apps/mobile/src/forms/render-node.tsx`: export `ObservationCard`; wrap the `check` and `yes_no` cases of `FieldNode`; append `{ row_id: randomUUID() }` when a list row is added
  - `apps/mobile/src/forms/form-context.ts`: add `QuestionObservationsContext`
  - `apps/mobile/src/forms/form-renderer.tsx`: provide the context, render the dialog once, apply `withRowIds` to `defaultValues`

**Interfaces:**
- **Consumes:** Task 2's `fails`, `opensOnChange`, `questionKey`, `entriesOf`, `isBlank`, `isIncomplete` and `withRowIds`; `FormDialog` and `ConfirmDialog` from `@/components`; `TextAction`; `ObservationCard`.
- **Produces:**
  - `QuestionObservationsContext`: `{ enabled: boolean; open: (name: string) => void }`. It is enabled only when `definition.questionObservations` exists and the form is not read-only for adding.
  - `QuestionObservationFooter({ name, field })`, rendered under `check` and `yes_no` fields. Its states:
    - `+ Agregar observación`, when failing with no entries;
    - the chip "1 observación" or "N observaciones", tinted by the most severe classification (`impairment` > `critical_deficiency` > `noncritical_deficiency`);
    - the error chip "Falta completar", when any entry `isIncomplete`;
    - nothing when not failing;
    - in a read-only report, the chip still shows (it opens the dialog read-only) and "+ Agregar observación" never does.
  - `QuestionObservationsDialog`. It uses `useFieldArray({ name: 'question_observations' })` and shows only the entries of the open key, with `ObservationCard` bodies in edit or read-only mode.
    - **Header:** a breadcrumb built from the section title and the row or equipment label, the question label and the failing badge.
    - **"+ Agregar observación"** appends `{ question: key }`.
    - **"Listo" and every other close path** remove `isBlank` entries of that key. Remove from the highest index down.
    - **When it opens from a new failure,** it starts with one empty entry.
- **Changes in `FieldNode`:**
  - when `opensOnChange(field, previous, next)` and the context is enabled, open the dialog after `onChange(next)`;
  - when the previous answer failed, the next doesn't and `entriesOf(...)` isn't empty, show `ConfirmDialog` with the title "¿Quitar las N observaciones de esta pregunta?":
    - **Confirm:** apply `next` and remove those entries.
    - **Cancel:** keep `previous`.

- [ ] **Step 1:** Implement the context, footer and dialog to match the approved mockup.
- [ ] **Step 2:** Wire `FieldNode`, list `append` and `withRowIds` on `defaultValues`. `randomUUID` comes from `expo-crypto`.
- [ ] **Step 3: Verify.** Run `pnpm typecheck && pnpm lint && pnpm test:mobile`. Expected: PASS with no new lint warnings.
- [ ] **Step 4: Manual check in the app.** Open `form-preview` with `sprinklers_monthly` and `diesel_pump_annual`:
  - X opens the modal;
  - closing an empty modal leaves "+ Agregar observación";
  - X → OK asks before removing;
  - "No" on `pump_approved` opens it, while "No" on `gear_head` doesn't;
  - a list row in `fire_alarm_monthly` keeps its chip after deleting the row above;
  - reopening the draft opens no modal.
- [ ] **Step 5: Commit** `feat(forms): add observations from a failed question`.

### Task 5: Remove the section and finish through the question

**Files:**
- Modify: `apps/mobile/src/forms/form-renderer.tsx`: stop rendering the observations section card; in `review()`, when the first missing id starts with `question_observations.`, read the entry's `question`, scroll to `questionName(...)` and call `open(name)`
- Modify: `apps/mobile/src/forms/form-navigation.tsx`: remove the Observaciones navigation target
- Modify: `apps/mobile/src/app/form-preview.tsx` and `apps/mobile/src/dev/demo-reports.ts`, if they reference the old key
- Modify: `CLAUDE.md` (design principle 1) and `docs/project-structure.md` (form engine and observation report), as the spec's "Docs to update" says

**Interfaces:**
- **Consumes:** Task 2's `questionName` and Task 4's context `open`.

- [ ] **Step 1:** Implement the removal and the finish path.
- [ ] **Step 2:** Update the docs.
- [ ] **Step 3: Verify.** Run `pnpm typecheck && pnpm lint && pnpm test:mobile && pnpm test:forms`. Expected: PASS.
- [ ] **Step 4: Manual check.** An incomplete observation blocks "Enviar": the form scrolls to its question (inside an item too) and opens its modal with the missing field flagged. Service forms show no Observaciones section or nav entry.
- [ ] **Step 5: Commit** `feat(forms): replace the service observations section`.

### Task 6: Observation history logic and query

**Files:**
- Create: `apps/mobile/src/reports/observation-history.ts` (pure)
- Modify: `apps/mobile/src/reports/reports-db.ts`
- Test: `apps/mobile/test/observation-history.test.ts`

**Interfaces:**
- **Produces:**
  - `readBranchReports(technicianId: string, branchId: string): LocalReport[]` in `reports-db.ts`. It queries `where technician_id = ? and branch_id = ?`, ordered by `updated_at desc`.
  - `type HistoryObservation = { source: 'report' | 'question' | 'legacy'; classification?: string; observation?: string; question?: string; status?: string; location?: string; photos: string[] }`. `question` is the label, resolved with the form definition and `questionName`. `photos` are uris.
  - `type HistoryVisit = { reportId: string; date: string; formTitle: string; observations: HistoryObservation[] }`
  - `observationHistory(reports: LocalReport[], currentReportId: string | null, definitionFor: (code: string) => FormDefinition | undefined): HistoryVisit[]`
    - It reads `client_observations`, `question_observations` and `service_observations`.
    - It skips the current report, visits without observations and non-object rows.
    - It sorts newest first by `startedAt`.
- **Uses** `formTitle` from `@nimzo/shared` for the form name. Visits whose `form_code` has no definition are skipped.

- [ ] **Step 1: Write failing tests.**
  - `history groups observations by visit, newest first`
  - `history skips the current report`
  - `history reads report, question and legacy observations`: the question label is resolved, e.g. a `check` labeled "Presión de la batería".
  - `history ignores malformed rows`: `null` rows, an `answers` that isn't an object, `photos` that isn't an array, an unknown form code.
- [ ] **Step 2: Run them.** Run `pnpm test:mobile`. Expected: FAIL.
- [ ] **Step 3: Implement** `observationHistory` and `readBranchReports`.
- [ ] **Step 4: Run them.** Run `pnpm test:mobile`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(reports): observation history from reports on this device`.

### Task 7: History panel in the observations report

**Files:**
- Create: `apps/mobile/src/forms/observation-history-panel.tsx`
- Create: `apps/mobile/src/components/photo-viewer.tsx`: full-screen photo with a fade, close button ≥ 56 px, Android back closes
- Modify: `apps/mobile/src/forms/form-renderer.tsx`: new prop `sectionLead?: Partial<Record<string, ReactNode>>`, rendered first inside the section card with that id
- Modify: `apps/mobile/src/app/forms/[code].tsx`: when `definition.code === 'observations_report'` and a branch is chosen, pass `sectionLead={{ observations: <ObservationHistoryPanel ... /> }}`

**Interfaces:**
- **Consumes:** Task 6's `readBranchReports` and `observationHistory`; `formDefinitionFor` or `getDefinition`, whichever exists after #152.
- **Produces:** `ObservationHistoryPanel({ technicianId, branchId, reportId })`.
  - Collapsed by default, with the header "Observaciones anteriores en esta sucursal" and a count pill.
  - When there are no visits, it shows one line: "Aún no hay observaciones anteriores en esta sucursal en este dispositivo."
  - The timeline and cards follow the approved mockup. Text is cut to 3 lines with "Ver más". Thumbnails are 72 px; a missing file shows a neutral placeholder. Tapping a thumbnail opens `PhotoViewer`.
  - It is read-only.

- [ ] **Step 1:** Implement the panel and the viewer to match the mockup.
- [ ] **Step 2:** Wire `sectionLead` and the screen.
- [ ] **Step 3: Verify.** Run `pnpm typecheck && pnpm lint && pnpm test:mobile`. Expected: PASS.
- [ ] **Step 4: Manual check.**
  - Create two demo reports for the same branch: an observation report and a service form with an X observation. A new observations report for that branch shows both visits with their photos, and a different branch shows the empty line.
  - The current report never appears.
  - With reduced motion on, it expands with no animation.
- [ ] **Step 5: Commit** `feat(forms): show earlier observations of the branch`.

### Task 8: Whole-branch verification

- [ ] **Step 1:** Run `pnpm check`. Expected: exit 0.
- [ ] **Step 2:** Write the PR description. It must include:
  - the "Coordination with PR #152" note: the panel and PDF must read `question_observations` under each question;
  - the list of manual checks done and of those still pending on an Android tablet.
