# Observations attached to questions, and observation history

Date: 2026-12-02. Status: draft for review.

## Why

Today every one of the 26 service forms ends with an **Observaciones** section (`serviceObservations: true`): a free list of observations, each with the text, its NFPA 25 classification and photos, saved under `service_observations`. The technician has to remember, at the end of the form, which question each problem came from, and the reader of the report can't tell either.

The software lead wants observations to live where the problem is found: when the technician marks a question as failed, the app offers to record an observation for **that** question. It must stay optional, because not every failed point needs a written note.

The **Reporte de observaciones** form (`observations_report`) is the document a technician uses to report the state of a site. When the technician comes back to a branch, they need to see what they already observed there before, with the photos, so they can tell what was fixed and what is still pending.

## Goals

1. Remove the **Observaciones** section from the 26 service forms. The four administrative forms (`observations_report`, `quote_request`, `site_survey`, `work_order`) never had it and are unchanged.
2. In the service forms, when the technician answers a question with a failure, open a modal to add observations for that question. Closing the modal without adding anything is allowed.
3. In `observations_report`, once the client and branch are chosen, show the history of observations recorded on **this device** for that branch, with their text, classification and photos.

## Non-goals

- No history from the cloud. Sent reports are not downloaded, and no sync path is added. If the technician changes devices or reinstalls the app, the history starts empty. (Decided by the user: option A, device only.)
- No editing of past observations from the history. It is read-only.
- No "copy this observation into the current report" action. It can come later.
- The admin panel and the PDF (PR #152) are not changed here. See "Coordination with PR #152".
- No change to the observation report's own list (`client_observations`, the 11 `observationFields`).

## Anti-goals

- A modal that pops up for answers that are not a problem. "No" is a problem only in three questions (below), never in general.
- A modal that can't be dismissed, or that blocks moving on until something is written.
- Losing the technician's answers or photos when an observation is removed.

## Decisions

### What opens the modal

- **`check` fields (N/A / X / OK): `x` always opens the modal.** There are 555 checks across the forms; 423 at the top level, 125 inside per-equipment items, 7 inside lists.
- **`yes_no` fields: only where the form says "No" is a failure.** A new optional property on yes/no fields, `"observeOn": "no"`, marks them. Today only three questions need it, all in `diesel_pump_annual`: `pump_approved` ("Aprobada"), `engine_approved` and `controller_approved` ("Aprobado"). The other ten yes/no questions are not problems ("Cabezal de engranes", "Requerido", "¿son para un sistema de bombeo?", "Se cuenta con planos ASBUILT") and stay as they are. Adding the flag to another question later is a data change, not a code change.
- The modal only exists in forms that had `serviceObservations: true`. The administrative forms never open it, even if they have checks.
- The modal opens when the answer **changes to** the failing value through a tap. Loading a draft, the read-only view and demo data never open it.

### Approach chosen for storing them (option A)

The three options considered:

- **A. One list in the report, each entry tied to its question (chosen).** The existing `service_observations` list becomes `question_observations`. Each entry keeps the same three fields (observation, classification, photos) plus the question it belongs to. It reuses everything that already works for observation lists: validation, required fields, photo capture and the cleanup of unused photos, read-only mode and the dirty check that clears signatures. History and the future PDF read a single list.
- **B. Inside each answer** (`{ value: 'x', observations: [...] }`). Rejected: it changes the value shape of 555 questions, which breaks progress, formulas, existing drafts and the PDF in PR #152.
- **C. A separate map keyed by question.** Rejected: same idea as A, but it needs its own validation and photo handling instead of reusing the list's.

### Data shape

- New key in the report answers: `question_observations`, an array of entries.
- Each entry: `{ question, observation, classification, photos }`.
  - `observation`, `classification` and `photos` are the current `serviceObservationFields`, with the same rules: observation text, the NFPA 25 classification (`noncritical_deficiency`, `critical_deficiency`, `impairment`) with its info pop-up, up to 4 photos.
  - `question` identifies the question: a string path built from field ids and stable row references, for example `pump_approved` at the top level, `<itemsId>:<entry key>:<fieldId>` inside a per-equipment item (entries already have a stable `key`), and `<listId>:<rowId>:<fieldId>` inside a list.
- **List rows get a stable id.** List rows have none today (`append({})`). When a row is added it gets a generated `row_id` (uuid); rows of existing drafts without one get it on load. It is an internal value, never shown, and never counted as an answer for progress.
- The form definition schema keeps building a hidden `observations` node for these forms (renamed from `service_observations` to `question_observations`), so `visibleValues`, `keepEntry`, `photoFiles`, `missingRequired` and the progress helpers keep working through the same code paths. The node is no longer rendered as a section or listed in the section navigation.
- `definitionProblems` reserves the `question_observations` id instead of `service_observations`, and validates that `observeOn` only appears on `yes_no` fields.

### Keeping observations consistent with their question

- **Answer changes away from the failure** (X → OK or N/A, No → Sí, or cleared) while the question has observations: a confirm dialog asks "¿Quitar las N observaciones de esta pregunta?". Confirm removes them and their photos, through the existing unused-photo cleanup. Cancel keeps the previous failing answer.
- **Question becomes hidden** (a `visibleWhen` condition, a service type that disables its section, a removed item or list row): its observations are dropped from the saved values, the same way hidden answers are dropped today.
- **A signed report:** adding, editing or removing observations changes the answers, so the existing rule that clears signatures applies, with its warning.

### The modal

- Title: "Observaciones" on one line, next to the failing answer as a badge. The question itself is not repeated (decided by the user: it took too much space; the technician opens the modal from the question they just tapped).
- Body: the observation cards for that question, with the current observation card layout (`ObservationCard`) and an "+ Agregar observación" action. When it opens from a new failure, it starts with one empty card ready to type.
- Closing (Listo, the X, tapping outside, Android back) keeps what was written. An entry left completely empty (no text, no classification, no photos) is discarded on close. An entry with something but missing a required field stays (see "Required fields").

### One observation per question (decided by the user)

- A question has at most one observation. The modal offers "+ Agregar observación" only while the question has none; the chip under the question shows that observation's classification instead of a count. Drafts that already hold several entries for a question keep and show them, but no more can be added.

### Same fields as the observation report (decided by the user, 2026-12-03)

- The question modal now has the same fields as the observation report (`observationFields`), replacing the earlier "observation, classification and photos only" decision. The observation and the classification stay required. An entry is blank only when no field has a value.

### History notice in the observation report (decided by the user, 2026-12-03)

- When the branch has earlier observations, the history panel is a yellow notice card ("Esta sucursal ya tiene observaciones", counts of observations, visits and open ones, and a "Ver historial" outline button). Adding a new observation is the main green button "Agregar observación nueva" at the end of the Observaciones section, so the two actions are clearly different.

### History as its own section (decided by the user, 2026-12-03)

- The yellow notice card with "Ver historial" is replaced by a form section, "Observaciones anteriores", placed before Observaciones and listed in the section navigation. It only exists when the branch has earlier observations, and its list (grouped into Siguen abiertas, Cerradas and Sin estado, each row opening a full preview) is always shown.

### Required fields (decided by the user)

- In a question observation, **the observation text and the classification are required**; photos are optional. Today none of the three `serviceObservationFields` is required, so the question observation fields set `required` on those two (the observation report's own `client_observations` fields are not changed).
- `missingRequired` (and the progress helpers it feeds) must look into `question_observations` entries. Today it never looks into the old `service_observations` node.
- An incomplete entry **blocks finishing the report**, like any other missing required field.
- Because the list is no longer rendered as a section, the finish flow can't scroll to it. Instead it scrolls to **the question** the incomplete entry belongs to (in its item or row) and **opens its modal**, where the missing fields show their usual error state.
- Built on the shared `FormDialog` pieces, following the mobile UI rules (56/64 px touch targets, colors from `colors.js`, Inter weights, `Icon`).

### What shows under a question (decided by the user)

- **Failed, no observations** (X, or "No" on an `observeOn` question): a small "+ Agregar observación" text action (the shared `TextAction`, at least 56 px tall) under the question opens the modal. This is how the technician adds one after dismissing the modal.
- **Has observations:** a compact chip "N observación/observaciones" with the classification color of the most severe one. Tapping it reopens the modal.
- **Has an incomplete observation:** the chip turns to the error state with "Falta completar".
- **Not failed** (OK, N/A, Sí, no answer): nothing is added; the row looks exactly as today.
- **Read-only report:** the chip shows (it opens the modal read-only) and "+ Agregar observación" does not.
- Observations are optional, so the form navigation and progress count only the required fields of entries that exist, never a missing observation.

### Observation history in `observations_report`

- **Where:** at the top of the Observaciones section of `observations_report`, a collapsible panel "Observaciones anteriores en esta sucursal (N)". It is collapsed by default, so the current report stays the focus. It is hidden until a branch is chosen, and when there is no history it says so in one line.
- **Source:** the reports in the local SQLite database of the signed-in technician with the same `branch_id` (any status: draft, pending and, once sending exists, any locally kept sent report), excluding the report being filled. No network access.
- **What is listed:**
  - entries of `client_observations` from earlier observation reports (their 11 fields: system, component, location, classification, status, closed date, quote, observation, impact, corrective action, photos);
  - entries of `question_observations` from service forms, shown with the form name (`formTitle`) and the question label;
  - entries of the old `service_observations` key in drafts made before this change, shown with the form name and no question.
- **Grouping:** by visit (report), newest first. Each group shows the date and the form name. Each observation shows the classification badge, the text and the photo thumbnails, plus status and location for observation-report entries. Tapping a photo opens it full screen.
- **Missing photos:** if a photo file no longer exists on the device, a neutral placeholder replaces it.
- **Read-only:** nothing in the history can be edited from here.

### Existing drafts

- Drafts that already have `service_observations` are not migrated. The section disappears from the form, but the entries stay in the stored answers and show in the history. No real customers use the app yet.

## Visual design (required by the user)

The user asked for a professional, very modern and beautiful design. This is a requirement, not polish: every piece below must feel like one family with the rest of the app (the gliding navigation pill, the observation card of #143, the toasts), follow `docs/ux-principles.es.md`, and use only `colors.js` tokens, Inter weights, `Icon` and the touch-target rules. The severity colors are the ones the classification already uses (`optionToneStyles`: neutral for no crítica, danger for crítica, destructive for fuera de servicio).

- **"+ Agregar observación"** under a failed question: a quiet text action with an `add-circle-outline` icon in `primary-strong`, aligned with the question text, never louder than the answer buttons.
- **Observation chip:** a rounded pill (56 px tall) with a small severity dot or icon, "2 observaciones" in `font-sans-semibold` and a chevron. Its tint follows the most severe classification. The incomplete state uses `danger-strong` text and border with "Falta completar". It appears with a short fade and scale (0.95 → 1, about 200 ms).
- **Observation modal:** a centered card built on `FormDialog`.
  - Header: one line with the failing answer as a badge (X or NO in its danger tone) and the title "Observaciones". No question label or section breadcrumb, to keep the modal compact.
  - Body: the observation cards with the classification as toned segments, the info pop-up and a photo grid. "+ Agregar observación" sits after the last card.
  - Footer: a single primary "Listo".
  - Entrance and exit: those of `FormDialog`.
- **History panel:** a card at the top of Observaciones.
  - Header row (at least 64 px): a `time-outline` icon, "Observaciones anteriores en esta sucursal", a count pill and a chevron that turns. Expanding and collapsing animate in about 250 ms.
  - Inside, the visits form a vertical timeline. Each visit shows a dot on a thin line, then its date and the form name. Under it, its observations appear as compact cards with a severity bar on the left edge, the classification badge, the text (cut to three lines, with "Ver más") and, for observation-report entries, the status pill (Abierta or Cerrada) and the location.
  - Photo thumbnails are 72 px with rounded corners. Tapping one opens it full screen with a fade.
- **Motion:** short (150–300 ms), ease-out, with Reanimated, only to show what changed. Everything follows "reduce motion".
- Before building, the builder shows the user a mockup of the modal and of the history panel.

## Coordination with PR #152

PR #152 (admin report detail and PDF, by the teammate) renders the `service_observations` section. Whichever PR merges second must adapt: the panel and the PDF should list `question_observations` under the question each one belongs to. It's the same three fields, so the change is small. This must be written in both PRs.

## Constraints

- Forms are data: the trigger is a property in the JSON (`observeOn`) plus the rule for `check`. No new screens per form.
- Everything stored is in English (`question_observations`, `question`, `row_id`, `observeOn`); Spanish only in labels.
- Offline first: everything runs on the device; no new sync path.
- Mobile UI rules in CLAUDE.md and `docs/ux-principles.es.md`.
- No code comments.
- Pure logic (the question path, which answers open the modal, the history query and its grouping) goes in modules tested with `pnpm test:mobile` or `pnpm test:forms`.

## Left to the builder

- The exact module layout and names, beyond the stored keys above.
- How the modal is wired into the field components (`check` and `yes_no` fields) and into rows and items.
- The history query: one SQL query with the JSON in JavaScript, or something else, as long as it stays fast with hundreds of local reports.
- Text of empty states and confirm dialogs, following the existing mobile copy rules.
- The exact look of the chip and of "+ Agregar observación" in each field container (top level, per-equipment items, list rows), within the touch-target rules.

## Docs to update

- CLAUDE.md, design principle 1: service forms no longer get an Observaciones section; failed questions get optional observations (`question_observations`).
- `docs/project-structure.md`: the form engine section and the observation report.
