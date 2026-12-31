# Project structure

How the Nimzo repository is organized, what lives where, and how to run the mobile app on a simulator.

For the product overview see the [README](../README.md). For the Git workflow see [CONTRIBUTING.md](../CONTRIBUTING.md).

## The big picture

Nimzo is a **monorepo**: one Git repository that holds every piece of the system. Two apps share one Supabase backend and one package of shared code.

```
              ┌──────────────────────┐
              │   packages/shared    │  types, Zod schemas, form definitions
              └──────────┬───────────┘
               imported by both apps
          ┌──────────────┴──────────────┐
          ▼                             ▼
   ┌─────────────┐               ┌──────────────┐
   │ apps/mobile │               │  apps/admin  │
   │ technicians │               │administrators│
   │ (tablet)    │               │ (web)        │
   └──────┬──────┘               └──────┬───────┘
          └──────────────┬──────────────┘
                         ▼
               ┌───────────────────┐
               │ Supabase (cloud)  │◄── schema defined in supabase/migrations
               │ Postgres · Auth · │
               │ Storage · RLS     │
               └───────────────────┘
```

The key idea: **anything both apps need to agree on lives in `packages/shared`**. The report statuses are the first example: the mobile app and the admin panel import the same `reportStatusSchema`, so they cannot drift apart.

A server-side **PDF service** (`services/pdf`) is part of the plan, but it comes later. The current focus is the mobile app and the admin panel.

## Folder by folder

```
nimzo-app/
├── apps/
│   ├── mobile/               Field app for technicians
│   └── admin/                Web panel for administrators
├── packages/
│   ├── shared/               Code shared by every app
│   └── brand/                Logos shared by both apps (see its README)
├── supabase/
│   ├── migrations/           Database changes, one SQL file per change
│   ├── tests/                Database and RLS tests (pnpm test:db)
│   └── config.toml           Supabase CLI settings
├── docs/                     Documentation and AI guides
├── .github/                  CI workflows, PR template, CODEOWNERS
├── .githooks/                Git hooks (blocked pushes, commit format)
├── .claude/                  Shared Claude Code settings and skills
├── package.json              Root scripts (pnpm dev, lint, build…)
├── pnpm-workspace.yaml       Lists the workspace packages
└── turbo.json                Turborepo task configuration
```

### `apps/mobile` — technician app

Expo (React Native) app for Android tablets. This is where technicians fill in service forms, offline. iOS (iPhone and iPad) is not supported.

```
apps/mobile/
├── src/
│   ├── app/                  Screens. Every file is a route (Expo Router)
│   │   ├── _layout.tsx       Root layout: wraps every screen
│   │   └── index.tsx         First screen shown when the app opens
│   ├── theme/
│   │   └── colors.js         Brand palette (single source of truth for colors)
│   └── global.css            Tailwind entry point (NativeWind)
├── test/                     Unit tests of pure modules (pnpm test:mobile)
├── screen-tests/             Screen tests (pnpm test:screens)
├── assets/                   Icons and splash screen
├── app.json                  App name, icon, orientation, plugins
├── tailwind.config.js        NativeWind / Tailwind settings
├── metro.config.js           Bundler config (NativeWind hook)
├── babel.config.js           Babel config (NativeWind JSX transform)
└── CLAUDE.md                 Expo-specific rules for Claude Code
```

- **Routes are files.** `src/app/index.tsx` is the home screen. A new file `src/app/reports.tsx` becomes the `/reports` screen automatically. `_layout.tsx` files define navigation (stacks, tabs).
- **Non-screen code goes outside `src/app/`**, for example `src/components/` and the data modules (`src/notes/`, `src/clients/`).
- **Local database:** every table lives in one SQLite file opened by `src/db/database.ts`. Schema changes are appended to its `migrations` list (never edit an applied one); `pragma user_version` records how many have run on the device.
- **Styling** uses Tailwind classes through NativeWind: `<View className="flex-1 p-8">`.
- **Colors** come from the brand palette in `src/theme/colors.js`, exposed as classes:

  | Class | Color | Use |
  |---|---|---|
  | `bg-background` | white `#FFFFFF` | Main background |
  | `bg-surface` | off-white `#F8F7F8` | Grouped sections |
  | `bg-canvas` | mint `#F4FBF8` | Main screen background |
  | `text-foreground` | black `#000000` | Text and titles |
  | `text-muted` | gray `#484349` | Subtitles and secondary text |
  | `bg-primary` / `text-primary-strong` | teal `#20A39E` / `#19827E` | Main actions; `-strong` for teal text on white |
  | `bg-accent` + `text-on-accent` | yellow `#FFBA49` + black | Highlights, "needs attention" |
  | `bg-danger` / `text-danger-strong` | orange `#E4572E` / `#B64524` | Errors and warnings; `-strong` for orange text and filled buttons |
  | `bg-success` + `text-on-success` | green `#2E7D32` + white | Save and confirm buttons |
  | `bg-destructive` + `text-on-destructive` | red `#B43D3D` + white | Sign out and discard buttons |
  | `border-border` / `border-border-strong` | light / medium gray | Dividers / input outlines |
  | `placeholder` (via `placeholderTextColor={colors.placeholder}`) | gray `#6D696D` | Placeholder text in inputs (5.3:1 on white) |

  Never write hex values or Tailwind's default colors (`neutral-500`, `blue-600`…) in screens. Teal, orange and yellow are too light for small text on white, so text uses the `-strong` variants. Every icon goes through `Icon` (`src/components/icon.tsx`), a single set (Ionicons) with outline/filled pairs; ESLint blocks importing `@expo/vector-icons` anywhere else.
- **Install packages with `npx expo install <pkg>`** from `apps/mobile`, so versions match the Expo SDK.

#### Navigation

Without a session the app only shows the login. With a session it shows four tabs, in this order. There is no Inicio tab: the app opens on **Servicios**.

| Tab (label) | File | Icon (`Icon`, filled when active) | Purpose |
|---|---|---|---|
| **Servicios** | `src/app/(tabs)/services.tsx` | `clipboard` | Initial tab. Four segments: **Nuevo servicio** (the form catalog, where a service starts), **Activos** (only drafts still missing answers or the client and branch), **Pendientes** (every report with all its answers: drafts that still need signatures, "Falta firma del supervisor/cliente" or "Listo para terminar", plus finished reports ready to send or rejected; the rule is `reportSection` in `src/reports/report-rules.ts`: complete drafts are still `draft` in the database, and the magnifier follows the list shown, `useStatusReports`; **Seleccionar** turns the cards into checkboxes (`src/components/pending/`): the action bar says what the selection allows (`batchPlan` in `src/reports/batch-actions.ts`) and offers **Firmar y terminar**, for complete drafts without both signatures, all from the same client and branch: a full-screen dialog lists them, takes the supervisor/client name and signature once and uses your Perfil signature, then copies the signature files into each report and finishes them (`signAndFinish`, `src/reports/batch-sign.ts`), and **Enviar**, for the reports ready to send (not the rejected ones), which sends them one by one with the normal Enviar and shows each folio and a summary; without a connection it is disabled. Reports «Listo para terminar» take no group action) and **Historial** (sent). An information button in the top bar, next to the magnifier (`src/components/service-forms/service-sections-help.tsx`, passed to `HeaderSearchButton` as `actions`; hidden while searching), opens **Secciones de Servicios**, which explains each one and marks the current one; the segments and their explanations come from `serviceSections` (`src/service-forms/service-sections.ts`). The three lists show the reports stored on the device (`src/reports/report-list.tsx`), newest first. Historial shows only the reports sent from this device, the same with or without a connection, with their folio and send date (`folioLabel` and `dateLabel` in `src/reports/report-card-status.ts`); its cards do not open and cannot be deleted, because the photos and signatures were removed from the device when the report was sent, and the search also matches the folio. Instead of a status chip, sent cards show only the state of the email (Correo enviado, Enviando correo, Correo pendiente or Correo no enviado; `emailBadge` in `src/reports/report-email-rules.ts`), since being in Historial already means the report was sent; demo reports show no chip. Each card has a share button that opens the Android share menu with the report file (`expo-sharing`): it uses the copy saved on the device, or downloads `report.pdf` from the cloud, or, for a report sent before the PDF existed, rebuilds it from the cloud data and uploads it; demo reports are built on the device. Without a connection and without a saved copy it explains that it needs a connection. **Enviar**, at the end of a form or on a report in Pendientes (`src/reports/send-report.ts`), first syncs the report's client, branch and system if they are pending, uploads its photos and signatures to `report-files` under `{technician_id}/{report_id}/`, then inserts the row in `reports`, builds the report PDF on the device with the same template as the panel (`reportPdfHtml` printed by `expo-print`, images embedded as data URLs, `src/reports/report-pdf.ts`; photos are printed at 170 px, so for the PDF they are decoded already downscaled to 600 px per side, `pdfPhotoMaxSide`, three at a time, `mapWithLimit`, which keeps the WebView from decoding every full-size photo at once; the saved and uploaded photos keep their size), keeps a copy in `Paths.document/report-pdfs/` and uploads it as `report.pdf` to the report folder, and shows the folio in a **Reporte enviado** dialog (`src/components/report-sent-dialog.tsx`, mounted in the tabs layout so it stays open after the form closes; its state lives in `src/reports/report-sent.ts`): a green check that pops in with a ring fading out around it, the folio, a note that the PDF and the email status are in Historial, and **Listo**. It is the only confirmation shown as a dialog instead of a `Toast`, because sending is the end of the technician's work on the report; every other result of Enviar is still a toast. Then it asks `send-report-email` to email the report (without waiting; a failure shows in the panel). If the PDF cannot be printed the report is still sent and the PDF is rebuilt later from the cloud; if its upload fails, the send is retried like a photo. The cloud row stores each photo's `path`; the answers on the device keep their `uri`. A retry that finds a file or the row already there counts as sent. Once the server confirms, the report becomes `sent` on the device with its folio and its photo and signature files are deleted. Without a connection it stays in Pendientes; a report the server rejects shows the cause and can be reopened (back to Activos). Finishing a report locks its signatures (`signatures_locked`): a reopened report keeps them and only its answers and the supervisor/client name can change. Answers stay editable after the supervisor/client signs; changing an answer, or the client, branch or system, of a report the supervisor/client already signed sets `edited_after_signing`, shown as a notice in the form, in Pendientes and above the signatures of the report PDF, until the supervisor/client signs again. The flag lives only on the device: a PDF rebuilt from the cloud data does not show it. Demo reports (`demo-…`) are never sent |
| **Clientes** | `src/app/(tabs)/clients.tsx` | `people` | The technician's own clients. They are created and edited offline in SQLite (`src/clients/clients-db.ts`, table `clients`, uuid ids made on the device, each tied to the signed-in technician). They are also kept in Supabase: `src/clients/clients-sync.ts` uploads the rows whose `synced_at` is null (an upsert of the technician's own rows) and then downloads all the technician's clients, so clients an admin created appear on the tablet too. It runs on sign-in, when the connection comes back, when the app returns to the foreground, a moment after each change, and every 30 s after a failure; a local change that has not been uploaded is never overwritten by the download. Clients, branches and systems share one sync module (`src/db/synced-table.ts` for the local table, `src/clients/clients-sync.ts` for the upload and the paged download). A row the server rejects (a constraint or permission error, for example a branch whose client an admin removed) is set aside with its error code instead of blocking the rest; it shows "No se pudo sincronizar" and the sync dialog offers "Volver a intentar". Editing the row retries it too. The list is a grid of client cards (3 columns on a landscape tablet, 2 or 1 when narrower): each card has the client name in teal capitals (tap it to open the client, a small cloud icon marks changes not uploaded yet) and its active branches below, each with its name in bold capitals, its address and an arrow that opens the branch; a client without branches shows "+ Agregar sucursal". The round + button at the bottom right adds a client, as in Notas; it searches by name, RFC, contact and branch name, address or city, and shows inactive clients under **Inactivos**. The detail always opens full screen with a "← Clientes" button: the name with the RFC and its state ("Inactivo", "Pendiente de sincronizar") and a gray building icon; **Sucursales** (`src/clients/branches-db.ts`, table `branches`) as a table (Sucursal, Dirección, Contacto when the panel is wide enough) with **+ Agregar sucursal**, inactive branches folded under "Mostrar N inactivas", and tapping a row opens the branch; **Datos de la empresa** as label and value rows with **✎ Editar datos** (the phone and email are links); and a **Desactivar cliente** button (clients and branches are never deleted). Contact person, phone and email are required for a client (`clientFormSchema` in `@nimzo/shared`); both forms warn about a duplicate name. Branches sync with clients (clients upload first, since a branch needs its client). A branch, opened from the card or from the client's table, fills the same full-screen view with a back button to where it came from: the client name, the branch name, its address and state, **✎ Editar sucursal** (the form with name, address, city, state, contact and the email reports are sent to, plus Desactivar/Reactivar sucursal) and four tabs in their own white box, Android style (icon, label and count, a thin orange bar under the active one, 64 px tall); the chosen tab is kept when a report opens and the technician comes back: **Enviados** (opens first) lists the branch's sent reports with their folio, and **Pendientes** its reports on the device, still being filled or ready to send, both with the same report cards as Servicios (the whole screen is the report `FlatList`, with the branch and the tabs as its header). **Paquetes** (`src/service-packages/`, tables `service_packages` and `service_package_forms`; they are created and edited in the panel) lists the branch's active service packages from weekly to annual. Each row shows the frequency, a summary such as "4 formatos para 2 sistemas" (`packageSummary`), a gray chip with the services of that package still in Activos (`draftsLabel`), and an outlined **Iniciar visita** button kept apart from the arrow that unfolds the forms; unfolded, each form shows its icon, its title and "Sistema: …", and a form that is no longer in the catalog of this device shows "Formato no disponible en este dispositivo" instead of its key. **Iniciar visita** (active branches only) asks first, listing the services it will create, warning about drafts of the same package already in Activos and naming the forms it skips (a deactivated form, or a system that is inactive or gone; `visitPlan`, `visitMessage` and `visitNote` in `package-rules.ts`), then creates one draft per form in one transaction (`start-visit.ts`, with the system and `service_package_id`) and opens Servicios in Activos with a toast "N servicios creados". Packages download with the clients sync, after systems, and replace the local copy in one transaction. **Sistemas** (`src/clients/systems-db.ts`, table `systems`) lists the equipment the technician checks there (type, name, optional location and notes, `systemFormSchema` in `@nimzo/shared`) with **+ Agregar sistema**, inactive systems folded under "Mostrar N inactivos", and tapping one opens its form with Desactivar/Reactivar sistema. Systems sync after branches, in the same run. Inactive clients, branches and systems look the same everywhere: a very light gray background (`surface`), dimmed text and an "Inactivo" or "Inactiva" badge with an archive icon (`src/components/inactive-badge.tsx`) |
| **Notas** | `src/app/(tabs)/notes.tsx` | `document-text` | The technician's own notes: title, text, a checklist of to-dos, an optional client, pin and color, and an optional reminder with a local notification (`expo-notifications`; tapping it opens the note). Stored only on the device in SQLite (`src/notes/notes-db.ts`, table `notes`, filtered by technician; the client is picked from the local `clients` table), they autosave and work offline; they are not synced, so they stay on that tablet. The list is grouped into Fijadas, Hoy, Ayer, Últimos 7 días and Anteriores. Notes save themselves (there is no Save button): the save status ("Guardando…", "Guardada a las…") sits at the top of the content. The editor toolbar has only Fijar and a Más menu (note color and Eliminar), plus a "← Notas" back button that closes the note. A note always opens full screen, in landscape and portrait |
| **Perfil** | `src/app/(tabs)/profile.tsx` | `person-circle` | The technician's name, signature, area (state and city), email and phone, editable except the email. The signature comes first, large on its own card ("Tu firma", with Cambiar or Crear firma), and the contact data that appear next to it on every report go in a second card below (phone, city and state in three columns on a tablet, with Editar); a yellow alert while the signature is missing (reports need it), empty fields shown as "Agregar …" that open the edit dialog, a note when there is no internet explaining why editing is off, a row to turn on reminder notifications when they are off, support and sign out (with confirmation). The last downloaded profile is kept on the device (`src/lib/profile-cache.ts`): the app opens with it at once and refreshes it in the background when online and every time the app comes back to the foreground. The signature is shown from the image disk cache first, so Perfil works offline; without internet editing is disabled. Below the signature, **Logotipo de tu empresa** shows the logo alone, centered on a white panel with a thin border, as it prints on the white PDF page: the technician picks any PNG, JPG or WebP, the app trims the empty margin around the drawing (a transparent or plain background, read from a 400 px sample with Skia) and converts it to WebP of at most 1000 px and 512 KB (`src/lib/company-logo-image.ts`, rules in `companyLogoSourceProblem`, `companyLogoContentBox`, `companyLogoCropBox` and `companyLogoFit` in `@nimzo/shared`; the panel does the same in `src/lib/company-logos.ts`), shows it at once while it uploads, and keeps **Eliminar logotipo** next to the preview (`src/components/company-logo-card.tsx`). The logo belongs to the company, so a change reaches all its technicians the next time their app syncs, and a copy stays on the device (`src/lib/company-logo-cache.ts`) for Perfil and the PDF without a connection. The panel offers the same box, for the technician's company, in Usuarios → editar técnico, where the image can also be dropped onto it. The signature pad draws on the UI thread (Skia paths in shared values) and exports a cropped PNG at a fixed scale |

```
src/app/
├── _layout.tsx        Session provider + protected routes (login without a session, tabs with one)
├── login.tsx
└── (tabs)/
    ├── _layout.tsx    Tabs with the adaptive navigation bar (src/components/navigation-bar.tsx)
    ├── index.tsx      Redirects to Servicios (hidden from the tab bar)
    ├── services.tsx   Servicios
    ├── clients.tsx    Clientes
    ├── notes.tsx      Notas
    └── profile.tsx    Perfil
```

Each tab has a brand gray top bar (`src/components/app-header.tsx`, set as the tabs' `header`) that joins the rail into one frame: the section title large, white and left-aligned, with today's date. In portrait (bottom bar) it is 96 px tall, with the date under the title and no logo (the brand shows on the launcher icon, the splash, the login and at the top of the rail); in landscape (rail) it shrinks to 64 px, hugs the top left corner and puts the date on the same line as the title, so the content gets more room (the rail already shows the flame). The tab content sits on a canvas sheet with rounded top corners (`screenLayout` in the tabs layout). On the right of the bar sits a quiet sync pill (`src/components/connection-status.tsx`), never an alarm color, because working offline is normal in the field: "Sin conexión" when there is no connection, "3 por sincronizar" when changes are waiting and "Sincronizando…" while they upload; nothing when online with nothing pending. It waits 8 s before showing "Sin conexión" and 3 s before hiding it (`useSettledOnline`), so a flaky signal does not make it blink. The pill fades in and out, resizes smoothly when its text changes, spins its icon while syncing, pulses a yellow dot while changes wait and shrinks slightly when pressed; with reduced motion it keeps only the fades. Tapping it opens a short explanation (everything is saved on the tablet, what is still to upload, the last sync time and "Sincronizar ahora"). When pending changes finish uploading, one toast says "Todo sincronizado. Se sincronizaron …" (`src/components/sync-toast.tsx`); losing the connection shows no toast. Screens never show offline banners. User-facing copy uses one vocabulary: "este dispositivo" (never "tablet"), "sin conexión", "sincronizar"/"pendiente de sincronizar" (never "subir a la nube") and "vincular" (never "ligar"), in a professional tone that still talks to the technician as tú. an action that really needs internet says so on that action (Perfil disables editing with a note; **Enviar** without a connection leaves the report in Pendientes and says so). Client rows mark unsynced changes with a small cloud icon. Labels are in Spanish, file names in English. The navigation is adaptive (`src/components/navigation-bar.tsx`): on a tablet in landscape (at least 900 px wide) it is a vertical rail on the left; otherwise there is no tab bar and the section title in the top bar is the switcher. The rail uses the brand gray (`muted`), like the top bar, with no line between them: the Nimzo flame sits at the top, Servicios, Clientes and Notas are centered, and Perfil sits at the bottom under a thin divider (96 × 84 px items, 28 px icons). The orange of the flame is the only accent: the active tab sits on a rounded `danger-strong` pill that holds both the filled white icon and the bold white label (white on `danger-strong` passes contrast; white on `danger` would not), and inactive tabs show outline icons and labels in white at 70 %. When the technician switches tabs, the pill glides to the new one in 250 ms (ease-in-out, measured with `onLayout` and moved with Reanimated transforms, like the section indicator in the forms); with reduced motion it jumps. A press shrinks the item to 97 % in 120 ms and, on an inactive tab, shows a faint white pill. The screens themselves never slide between tabs. In portrait the title in the top bar is a button (`SectionTitleButton` in `src/components/section-menu.tsx`): the section name on a faint white pill with a chevron in a circle, which turns when the menu opens. Tapping it drops a card in the top bar gray (`muted`) from the title (220 ms, fade and slight scale) over a dimmed screen, with the four sections in 72 px rows in white: icon, name and a one-line description of what is there (`src/navigation/sections.ts`), the current one on the `danger-strong` pill with a check, and Perfil under a divider as in the rail. Choosing a section, tapping outside or the Android back button closes it. The first time, a dark bubble under the title says "Toca el título para cambiar de sección"; it disappears when tapped or when the menu is opened, and is remembered on the device (`src/navigation/section-hint.ts`). `tabBarBadge` shows a yellow count. Every tab keeps a touch target of at least 64 px. Keep the tab bar to these four destinations: new screens go inside a tab (a stack within it), not as extra tabs.

**Comentarios (feedback).** The gray top bar has a chat icon (next to the magnifier, hidden while the search is open) and Perfil has an **Enviar comentarios** row; both open `FeedbackDialog` (`src/feedback/`): the technician picks **Falla** or **Idea**, writes the message and can add up to 5 photos or screenshots from the camera or the gallery (resized like report photos by `src/lib/save-photo.ts`, kept in `Paths.document/feedback`). The message, the tab it came from, the app and Android versions and the time go to the local `feedback_outbox` table, so it works offline; `src/feedback/feedback-sync.ts` uploads the photos to `feedback-files` under `{technician_id}/{message_id}/photo-N.jpg`, then inserts the row in `feedback_messages`, and deletes the local copy (a retry that finds the row or the photo already there counts as sent). Admins read them in **Mensajes** in the panel (`apps/admin/src/pages/messages/`), filtered by kind and technician, with the photos through short-lived signed URLs.

#### Screen tests

`pnpm test:screens` opens the real screens in memory with Jest (`jest-expo`) and React Native Testing Library, without a tablet or a connection. To run one file: `pnpm test:screens fill-form`.

- `apps/mobile/screen-tests/*.test.tsx`: the tests, one file per flow (`fill-form` and `report-lists`).
- `apps/mobile/screen-tests/reports.ts`: `resetReports` empties the database, `seedReport` saves a report to start from and `savedReport` reads it back.
- `apps/mobile/screen-tests/mocks/expo-sqlite.js`: an in-memory SQLite database (`node:sqlite`) that runs the real migrations.
- `apps/mobile/jest.setup.js`: what every test replaces (session, connection, Supabase, Skia). Nothing reaches the cloud.
- `apps/mobile/jest.resolver.js`: lets Jest load Reanimated from pnpm's folders.

To write a test:

1. Start with `beforeEach(resetReports)` and call `seedReport` with the state you need.
2. Open the screen with `renderRouter` and use it as the technician would: find things by their visible text or accessibility label and press or type with `userEvent`.
3. Check what the screen shows and, for a rule, what was saved (`savedReport`).
4. Mock only what needs the device or the network, never the rules in `src/reports/`.
5. Break the rule on purpose once and check that the test fails.

Short fields in Datos del reporte appear only after the view is measured, which does not happen in tests: put their answers in `seedReport`.

### `apps/admin` — admin panel

React web app built with Vite. Administrators manage users, and see and manage every technician's clients, branches, systems and service packages. A new client is always created for a chosen technician (field **Técnico**); its branches, systems and packages belong to the same technician. The lists show the technician and can be filtered by it.

```
apps/admin/
├── src/
│   ├── App.tsx               Refine setup: MUI theme, router, Supabase data provider, routes
│   ├── main.tsx              Entry point
│   ├── theme.ts              The only MUI theme (Spanish locale included)
│   ├── pages/                One folder per resource (home.tsx today)
│   └── lib/
│       ├── data-provider.ts  Refine data provider: Supabase CRUD, RPCs and Edge Functions; database errors become Spanish messages (`describeDatabaseError` in @nimzo/shared), never raw Postgres text
│       └── supabase.ts       Supabase client (public anon key only)
└── vite.config.ts            Vite config (`@/` alias → src/)
```

- **Refine** provides data hooks (`useList`, `useCreate`…) that read and write Supabase tables directly.
- **Material UI** (v6, through `@refinedev/mui`) provides the components: tables (`DataGrid`), forms, buttons, layout. Follow [docs/ai/material-ui.md](ai/material-ui.md) for the rules (theme tokens, Refine CRUD components, accessibility).

### `packages/shared` — shared code

```
packages/shared/
├── src/
│   ├── index.ts              Public exports
│   ├── form-definition.ts    Zod schema of a service form definition
│   ├── report.ts             Report statuses + labels
│   └── roles.ts              User roles + labels
├── formatos/                 One JSON definition per service form (<code>.json, e.g. diesel_pump_annual.json)
└── test/                     Checks every definition against the schema (`pnpm test:forms`)
```

Import it from either app with `import { reportStatusSchema } from '@nimzo/shared'`. There is no build step: each app compiles it directly.

Values stored in the database are English codes (`draft`, `sent`, `technician`); the Spanish labels next to them (`Activo`, `Enviado`, `Técnico`) are what users see. Nothing stored in the database is in Spanish.

#### Formatos

**Formatos** (`/forms`) is the catalog of service forms (`public.service_forms`): an internal key (`code`, snake_case in English, unique and fixed once created, because reports use it; never shown in the apps), name, optional subtitle (frequency or test type), icon and active flag. Forms are deactivated, never deleted. The panel shows how the card will look in the mobile app. Everywhere a form is shown, it is identified by `formTitle()` (name · subtitle), never by its key.

Icons live in the public Storage bucket `form-icons` (PNG or WebP up to 512 KB; SVG is not accepted because a public SVG can carry scripts); only admins can upload, replace or remove them. Use `formIconUrl(path)` from `apps/admin/src/lib/form-icons.ts` to show one. The fields of each form live in `packages/shared/formatos/<code>.json`, validated by `formDefinitionSchema` (`packages/shared/src/form-definition.ts`):

- `report`: the form's own "Datos del reporte" fields. When they are all short (single-line text, date, time, dropdown), the view shows them as a compact sheet (`SheetNodes` in `src/forms/render-node.tsx`, rules in `src/forms/field-sheet.ts`): each row has the label on the left and the field on the right, two fields per row when the view is at least 720 px wide, one otherwise, with a thin line between rows. The `header` uses the same sheet. The client block (company, address, branch, contact) and the Firmas tab (supervisor and technician signatures) are the same for every form, so they are not part of the definition.
- **Firmas tab (mobile):** `src/forms/signatures-block.tsx` holds the supervisor's name and the two signatures, built on `SignaturePad` (`src/forms/signature-pad.tsx`) and the shared `SignatureCanvas` (`src/components/signature-canvas.tsx`, also used by the Perfil signature dialog). An accepted signature is a PNG in `Paths.document/signatures/<uuid>.png`. The technician's signature starts filled with a copy of their Perfil signature, kept on the tablet in `Paths.document/profile-signature` by `src/lib/profile-signature.ts` (downloaded when online into a `.part` file that only replaces the copy once complete, replaced when it changes, removed at sign-out), so it works offline. `uploadReportSignatures` uploads both to `report-files` under `{technician_id}/{report_id}/<uuid>.png`; a retry of the same file is not an error. Sending a report deletes its signature and photo files from the device once the server confirms it.
- `sections`: the Llenado tab. Each section holds fields, `group`s (`style: "band"` for a titled sub-block, `columns: 2` for side-by-side data), `note`s, `table`s with fixed rows (`rowHeader` names the column of row labels, e.g. "Punto de prueba") and `list`s the technician can add rows to.
- `serviceType`: when the type of service (monthly, annual…) decides which sections apply. `allowCustom` lets the technician pick sections by hand ("Otros"). With `items`, a form-level `serviceType` applies to every item (`hydrant_test`); put it inside `items` when each item picks its own.
- `observations`: the list of observations of the observation report (`{ "type": "observations", "id": "client_observations" }`), with the fixed fields of `observationFields`. With `"required": true`, as in `observations_report.json`, the report cannot be finished until at least one observation has something filled in (`missingRequired`); the empty list turns red and the form opens that section. A finished report that still misses it (for example, one finished before the rule existed) shows **Reabrir** instead of **Enviar**.
- `items`: when the same sections repeat per piece of equipment (valve, hydrant, hose…); `keyLabel` is what the technician types to add one.
- `serviceObservations`: `true` in the 26 service forms. They have no Observaciones section: every failed question (X on a `check`, or No on a `yes_no` field with `observeOn: "no"`, used where No is a failure) gets one optional observation. Answering X or No first asks **¿Agregar una observación?** (**Agregar observación** or **Ahora no**; with Ahora no the answer stays and the observation can be added later with **Agregar observación** under the question). Agregar observación opens a modal (`src/forms/question-observations-dialog.tsx`) with the same fields as the observation report (`questionObservationFields`, arranged in Dónde está, Hallazgo, Seguimiento and Evidencia): system, component, location, classification (deficiencia no crítica, deficiencia crítica, fuera de servicio), status (abierta, cerrada, no aplica), closing date, quote, observation, impact, corrective action and up to four photos. The observation, the classification and the status are required once an entry has anything, and an entry left empty (no field filled) is discarded on close. Only one observation per question: once it exists the modal no longer offers to add another. Under the question, "+ Agregar observación" or a chip with its classification (or "Falta completar") reopens it. They are saved in one hidden list, `question_observations`, once per report even when the form is filled per equipment; each entry stores the key of its `question` (the field id, prefixed by the item key and list `row_id` when it is inside them, resolved in `packages/shared/src/question-observations.ts`, shared with the admin panel and the PDF). The report detail in the panel and the report PDF show them in an unnumbered Observaciones part, each with the number and text of its question and, in per-equipment forms, the equipment (`questionWhere` in `packages/shared/src/report-outline.ts`); the PDF cover lists them under "Qué requiere atención" the same way. Entries of questions that are hidden or no longer fail are dropped from the saved answers. An incomplete entry blocks **Enviar**: the form switches to the view of its question, scrolls to it and opens the modal with the missing fields marked. Drafts made before this change keep their old `service_observations` entries in the stored answers, without a section. The Reporte de observaciones (`observations_report`) keeps its own full `observations` node (`observationFields`), where the status is required in every observation that has anything (a blank card asks for nothing) and a collapsed card with a missing field opens on **Enviar**. When the branch has earlier observations, its form gets one more section before Observaciones, "Observaciones anteriores", which also appears in the section navigation (`extraSections` in `FormRenderer`, built with `useObservationHistory` and `ObservationHistoryList` in `src/forms/observation-history-panel.tsx`). Its note says how many observations and visits there are and how many are still open, and the list is always shown; a branch without history gets no extra section. Adding a new observation to the current report is the main green button at the end of the Observaciones section ("Agregar observación nueva"), so it is not confused with the history. The section lists the observations of earlier visits to the same branch (the report observations, the question observations and the legacy `service_observations` of drafts made before this change), grouped into Siguen abiertas, Cerradas, No aplica and Sin estado. A **Filtros** button on the right of the section header (`aside` of the extra section) opens "Filtrar observaciones" (`src/forms/observation-history-filters.tsx`): one row of choice pills per filter (status, classification, date: último mes, últimos 3 meses and each year with observations when there is more than one, whether it requires a quote and whether it has photos), where tapping a selected pill clears it, and **Aplicar** applies them. Only the filters that would change the list are offered (`historyFilterChoices`). With filters on, the button turns green with their count, and above the list each filter is a tag that removes it (`filterTags`), next to how many observations match and "Limpiar todo". Each row shows the date as a stamp, the observation, where it was and its classification; tapping it opens a read-only preview (`src/forms/observation-preview-dialog.tsx`) with every detail and the photos. It reads only the local SQLite database (`readBranchReports`: reports of this technician and branch, in any status, so nothing is downloaded), leaves out the report being filled, and `observationHistory` (`src/reports/observation-history.ts`) turns the stored answers into visits, newest first, resolving each question's label through its key. The presentation helpers live in `src/reports/history-view.ts`, which caps the panel at the 20 most recent visits (`maxHistoryVisits`) and says so when there are more. A photo opens full screen in the shared `PhotoViewer` (`src/components/photo-viewer.tsx`); photos of sent reports are no longer on the device and show "No está en este dispositivo".
- Field types: `check` (N/A · X · OK, optionally with a measured value whose input shows from the start: a number typed before choosing X or OK is saved with the status, `checkAnswer` in `src/forms/check-value.ts`; with N/A the input is disabled and empty), `yes_no`, `text` (with `multiline`, `inputMode` and `unit`), `date`, `time`, `select`, `choice`, `checkbox`, `photos` and `calc` (a formula over other fields, such as net pressure). `visibleWhen` shows a field only for a given answer, and `highlight` marks it in red.
- Ids are English snake_case and must stay stable once reports exist; labels are Spanish. Numbering is automatic.
- **Filling a form (mobile):** `FormRenderer` (`src/forms/form-renderer.tsx`) shows one section per view, never every section on one long page. The views follow the section navigation (`useNavTargets` and `SectionNav` in `src/forms/form-navigation.tsx`: a side list in landscape, chips at the top in portrait): Cliente y sucursal, Datos del reporte, Encabezado, the service type, each enabled numbered section (with Observaciones anteriores before Observaciones when there is history), Llenado por equipo, Comentarios and Firmas. Tapping a section in the navigation opens its view; at the bottom of every view a pager offers **Anterior** and **Siguiente: <next section>** with "Sección N de M". Changing views starts the new one at the top with a 150 ms fade (none with reduced motion). When the service type turns off the section on screen, the form moves to the closest earlier view. The instructions and the OK · X · N/A legend appear above the first view with questions; the other numbered sections and the equipment view repeat only the legend. All views share one react-hook-form instance (fields keep their values when their view is not on screen), so autosave and progress cover the whole form. What a view shows besides answers (the open equipment, the number being typed for a new one, collapsed observations) lives in a store owned by `FormRenderer` (`useViewState`, `src/forms/view-state.ts`), and the client and branch picked but not saved yet live in the form screen, so nothing resets when the technician changes views. **Enviar** (or **Revisar** in the preview) marks every missing field and opens the view that comes first in the navigation with one (client and branch first, signatures last; `reviewFocus` and `pageOfField` in `src/forms/section-pages.ts`), opens the equipment that holds it, then scrolls to it once the view has laid out.
- **Sent report (admin) and its PDF:** the report detail (`apps/admin/src/pages/reports/show.tsx`) and the PDF (`reportPdfHtml` in `packages/shared/src/report-pdf.ts`, printed from the browser) walk the same definition as the tablet. Sections keep their number in the form and questions their `fieldNumbers` (1.1, 1.2…); in per-equipment forms each equipment is an unnumbered part whose sections are numbered inside it, as on the tablet (`reportParts` in `packages/shared/src/report-outline.ts`). The service type shows its label, and "Otro" names the sections the technician chose (`serviceTypeText`). The pump performance chart is drawn as SVG from the same data as the tablet (`pumpChartData` in `packages/shared/src/pump-chart.ts`, `pumpChartSvg` in `pump-chart-svg.ts`), with its runs table and suggested verdict. Tables with more than eight columns print in a smaller font so they fit the page.

#### Paquetes de servicio

A **service package** (`public.service_packages`) is the set of forms a technician fills in one visit to a branch, for one frequency: `weekly`, `monthly`, `quarterly`, `semiannual` or `annual` (labels in `packages/shared/src/service-packages.ts`). A branch has at most one package per frequency. Each form in a package (`public.service_package_forms`) can be tied to one system of the same branch, so the technician fills one form per system; without a system it is a general form, like the observations report.

In the panel, packages are managed from the branch page (box **Paquetes de servicio**) and each one has its own page (`/packages/:id`). When adding a form, the forms whose subtitle matches the frequency are suggested first, and several systems can be picked at once. Packages are deactivated, not deleted; forms can be removed from a package.

#### Empresas

**Empresas** (`/companies`) lists every company (`companies`) with its contact, number of technicians, subscription state with its paid-until date, and status. Admins create and edit the name, contact email, contact phone and active flag; the edit page also shows the company logo, its technicians with their last sign-in ("Nunca" means they have not created their password yet) and **Agregar técnico**: while the company has a current subscription it creates the account with no new payment, covered until the company's paid-until date; otherwise it opens **Registrar pago** with a new technician row, so they are added with the payment and the **Suscripción de la empresa** box (state, paid-until date and price with **Cambiar**, payments and **Registrar pago**; see *Subscriptions* below). Companies are deactivated, never deleted: an inactive company cannot get new catalog rows, but its technicians keep their access.

#### Usuarios

**Usuarios** (`/users`) lists every account (`profiles`) with its email, role, last sign-in and status. Admins create accounts with a temporary password, change name and role, reset passwords and deactivate or reactivate accounts.  A new technician joins the chosen company, or gets a company of one when it is left empty; an admin can move a technician to another company from their edit page, and the clients and reports stay with the old company. Deactivating also bans the account in Supabase Auth, so it cannot sign in or refresh its session. Nobody can change their own role or deactivate themselves, and there is always at least one active admin.

Admins register subscription payments with **Registrar pago** (above the list, and in the **Suscripción de la empresa** box of a technician, which shows their company's paid-until date, state and payments; see *Subscriptions* below). Those actions need the service role key, so they go through the Edge Function `supabase/functions/admin-users` (called with `useCustomMutation({ url: 'functions/admin-users' })`). Email and last sign-in are copied from `auth.users` into `profiles` by triggers, so the list can show and search them.

#### Herramientas (developer tools)

The admin panel has a **Herramientas** section, visible to every `admin`:

- **Diagnóstico** (`/tools`): calls the read-only database function `public.admin_diagnostics()` and shows each table's row count, RLS and policies, users per role, the applied migrations, and the commit and build date of the panel. It warns when a migration in the code is not applied in the cloud yet.
- **Consultas SQL** (`/tools/queries`): a library of read-only SQL queries to copy into the Supabase SQL Editor or run with `pnpm supabase db query --linked "…"`. Nothing runs from the browser. To add one, append it to `apps/admin/src/pages/tools/queries.ts`; `pnpm test:db` runs every query on the demo data inside a read-only transaction, so a query that breaks or writes fails CI.
- **Accesos rápidos** (`/tools/links`): links to the Supabase dashboard, GitHub and the docs.
- **Cobro** (`/tools/billing`): the base subscription price (companies without a price of their own pay it) and the bank data shown on `/contratar` and in the reminders (CLABE check digit validated), and the WhatsApp number for receipts, from Mexico (+52) or the United States (+1), stored with its country code (`whatsappNumber`, `splitWhatsapp`).
- **App Android** (`/tools/app`): the APK that technicians download (`app-releases/android/nimzo.apk`): when it was published, its size, a download button, and **Seleccionar archivo .apk** to publish a new version (only `.apk` files up to 150 MB; asks before replacing).

### `supabase/` — database

```
supabase/
├── migrations/
│   ├── 20261012210319_database_foundation.sql            profiles, roles, clients, branches, systems
│   ├── 20261015155554_english_role_values.sql            roles stored in English
│   ├── 20261015210044_system_types_and_branch_states.sql system types and state codes
│   ├── 20261016164430_admin_diagnostics.sql              read-only diagnostics for Herramientas
│   ├── 20261016172102_profile_email_and_last_sign_in.sql email and last sign-in in profiles
│   ├── 20261016214053_accent_insensitive_search.sql      search_text columns for accent-insensitive search
│   ├── 20261022173353_service_forms.sql                  service forms catalog and form-icons bucket
│   ├── 20261022183129_service_packages.sql               service packages per branch and frequency
│   ├── 20261026182135_independent_technicians.sql        uuid ids, technician owner on every catalog row, private profiles
│   ├── 20261026183308_reports.sql                        sent reports with folio, and the report-files bucket
│   ├── 20261026191615_demo_reports_support.sql           demo reports keep their send date and can be removed
│   ├── 20261027151738_own_service_form_keys.sql          own snake_case form keys instead of F-SER-XXX codes
│   ├── 20261027160150_technician_profile_details.sql     phone, state, city and the signatures bucket for Perfil
│   ├── 20261118201132_report_foreign_key_indexes.sql     indexes on the report foreign keys
│   ├── 20261118234229_form_icons_without_svg.sql         form-icons bucket no longer accepts SVG
│   ├── 20261119173507_admins_require_mfa.sql             admins need a second factor (aal2)
│   ├── 20261120195454_feedback_messages.sql              feedback from the app and the feedback-files bucket
│   ├── 20261130201918_technician_company_logo.sql        company logo of the technician and the company-logos bucket
│   ├── 20261208164119_report_deliveries.sql              email delivery of each sent report (report_deliveries)
│   ├── 20261208180504_report_pdf_and_resend.sql          report-files accepts the report PDF; admins can resend
│   ├── 20261218164304_stripe_subscriptions.sql           stripe trial (removed by the next migration) and the app-releases bucket
│   ├── 20261221160756_remove_stripe_subscriptions.sql    drops the stripe objects; the app-releases bucket stays
│   ├── 20261221160758_bank_transfer_subscriptions.sql    billing settings, subscriptions paid by transfer, payments and the daily job
│   ├── 20261221163808_whatsapp_country_code.sql          WhatsApp number with country code in billing settings
│   ├── 20261229201708_companies.sql                      companies; every technician belongs to one (profiles.company_id)
│   ├── 20261229225955_company_logo.sql                   logo per company: permissions and company-logos folder
│   ├── 20261230180000_fixed_roles.sql                    the role of an account never changes
│   ├── 20261230180002_company_catalogs.sql               catalogs shared by the technicians of a company; the most recent edit wins
│   ├── 20261230221500_company_search.sql                 search_text column to search companies in the panel
│   ├── 20261230233000_company_subscriptions.sql          the company pays the subscription; optional price per company
│   ├── 20261231160000_company_reports.sql                reports readable by the whole company, with the sender's name
│   ├── 20261231180000_new_user_metadata.sql              role and company from the app_metadata auth writes after creating a user
│   └── 20261231224500_inherited_catalog_creator.sql      admins add rows to a client whose creator left the company
├── functions/
│   ├── admin-login/
│   │   ├── handler.ts         panel sign-in: Turnstile captcha, then Supabase Auth, admins only
│   │   └── index.ts           Deno entry: Cloudflare siteverify and supabase-js
│   ├── admin-users/
│   │   ├── handler.ts         create, update, deactivate and reset accounts (logic, tested with Node)
│   │   └── index.ts           Deno entry: wires the handler to supabase-js with the service role
│   ├── send-report-email/
│   │   ├── report-email.ts    recipients, subject and body of the report email (tested with Node)
│   │   ├── handler.ts         checks the caller, claims the delivery, attaches the PDF, sends, records the result
│   │   └── index.ts           Deno entry: supabase-js with the service role and the Resend API
│   ├── subscriptions/
│   │   ├── handler.ts         registers a company payment, adds technicians mid-year, emails them (tested with Node)
│   │   └── index.ts           Deno entry: supabase-js with the service role and the Resend API
│   ├── subscription-jobs/
│   │   ├── handler.ts         daily reminders per company and deactivation after the grace period (tested with Node)
│   │   └── index.ts           Deno entry, called by pg_cron with SUBSCRIPTION_JOBS_SECRET
│   └── _shared/
│       ├── cors.ts                allowed browser origins for the functions the panel calls
│       ├── account-email.ts       welcome, payment and reminder emails (tested with Node)
│       ├── subscription-dates.ts  covered year and stage rules, a copy of @nimzo/shared checked by a test
│       └── resend.ts              sends an email through the Resend API
├── seeds/
│   ├── demo-catalogs.sql          fake clients with branches and systems for up to 3 demo technicians
│   ├── demo-reports.sql           3 fake sent reports for each of the 30 forms
│   ├── demo-deliveries.sql        fake email states (sent, failed, not sent) for those reports
│   ├── remove-demo-catalogs.sql   deletes all that demo data
│   ├── generate_demo_catalogs.py  regenerates demo-catalogs.sql
│   └── generate_demo_reports.py   regenerates demo-reports.sql from the form definitions
├── tests/
│   ├── harness.mjs           Runs all migrations on an in-memory Postgres
│   └── *.test.mjs            Who can read and write each table, codes, demo seeds
└── config.toml
```

- **The database only changes through migrations.** Create one with `pnpm supabase migration new <name>`, write the SQL, add tests in `supabase/tests/`, and open a PR.
- `pnpm test:db` checks every migration and permission rule locally, without touching the cloud database. CI runs it on every PR.
- Only the software lead applies migrations to the cloud project, after review.
- **Demo data.** To see the admin panel with data, load fake clients (names end in "(demo)", emails at `ejemplo.com`) and sent reports. Create the demo technicians in the panel first: `tecnico.demo@ejemplo.com` is required (25 clients); `tecnico.demo2@ejemplo.com` (8 clients) and `tecnico.demo3@ejemplo.com` (6 clients) are optional, and some of their clients repeat companies of the first one on purpose. The reports seed adds 3 sent reports for each of the 30 forms, one per demo technician, with answers filled from the form definitions, dates spread over the last four months and `"demo": true` in the snapshot. Their photo and signature files are not uploaded.

  ```bash
  pnpm supabase db query --linked -f supabase/seeds/demo-catalogs.sql          # load clients (only for technicians without demo clients)
  pnpm supabase db query --linked -f supabase/seeds/demo-reports.sql           # load reports (after the catalogs; skips existing ones)
  pnpm supabase db query --linked -f supabase/seeds/demo-deliveries.sql        # email states for the panel (after the reports; sends nothing)
  pnpm supabase db query --linked -f supabase/seeds/remove-demo-catalogs.sql   # remove all demo data, reports included
  ```

  The scripts only touch clients whose notes are `Datos de ejemplo`, and only demo reports can be deleted. A demo client that has a report sent by hand from the app (for example, while testing with a demo account) is kept by the removal script with its branches and systems, because sent reports can never be deleted; the script reports how many it kept (`kept_clients`) and the catalogs seed then skips that technician. After changing the catalog tables or the form definitions, regenerate the files with `python3 supabase/seeds/generate_demo_catalogs.py supabase/seeds/demo-catalogs.sql` and `python3 supabase/seeds/generate_demo_reports.py supabase/seeds/demo-reports.sql`; `pnpm test:db` checks that the scripts still work.

#### Report email (`send-report-email`)

The report PDF opens with the company logo at the top left, in a fixed 220 × 72 px box where it is scaled to fit without changing its shape (`.brand-logo` in `report-pdf-styles.ts`), with the folio at the top right and the technician's name and contact below the logo; without a logo the technician takes its place. Every report PDF has the same name, in the tablet, the panel and the email attachment: `Reporte de servicio 000123 - Prueba de bomba contra incendio (Anual) - Hospital San Rafael.pdf` (folio, form with its subtitle, client; `reportFileName` and `reportDocumentTitle` in `@nimzo/shared`, mirrored by `reportAttachmentName` in the function and checked by a test).

When the tablet sends a report, it uploads the report PDF as `report.pdf` to the report folder and calls the Edge Function `send-report-email`, which attaches that PDF and emails it through Resend. It takes `{ "report_id": "…" }` with the session of the report's technician, or of an admin with the second factor; only an admin can add `"resend": true` to send again an email that already went out.

- **Recipients** (`report-email.ts`): the branch contact email from the report snapshot, or the client's when the branch has none, with a copy to Nimzo (`REPORT_EMAIL_COPY`). The technician gets no copy; replies go to them. With no contact email the report goes only to Nimzo. Addresses on the fake demo domains (`ejemplo.com`, `example.com`, `example.org`, `example.net`) are never used.
- **Deliveries** (`public.report_deliveries`, one row per report): `claim_report_delivery` starts an attempt and refuses a second one while the first is running (`busy`, for up to 2 minutes) or after the email went out (`sent`, unless it is a resend); `finish_report_delivery` records the recipients, the Resend id or the error, and a failed resend keeps the time of the email that did go out. Each attempt sends its own `Idempotency-Key` (`report-email/<report id>/<attempt>`). Technicians read the deliveries of their own reports, admins all of them, and only the function writes them.
- **Retries from the tablet** (`src/reports/report-email-sync.ts`): every sent report keeps `email_status` (`pending`, `sending`, `sent`, `failed`) and `email_attempts` in SQLite. Right after a send, when the app opens or comes back, and every 5 minutes while some email is not out, the tablet reads `report_deliveries` for those reports (10 per run), marks the delivered ones and, for the rest, makes sure `report.pdf` is in the cloud (from the saved copy, or rebuilt from the cloud data) and calls the function again. It stops after 5 failed attempts, and the card says "Correo no enviado" so an admin can resend it from the panel. An attempt that is still running is left alone for 2 minutes. Demo reports are never emailed.
- **Panel:** the report detail has a **Correo** box (`apps/admin/src/pages/reports/email-box.tsx`) with the state, recipients, copy, send time, attempts and last error, and **Enviar correo** / **Reenviar correo** (resending asks first). Herramientas → Consultas SQL lists the reports whose email failed or was never tried.
- Setup steps for Resend are in `docs/report-email.md`.

#### Subscriptions (`subscriptions`, `subscription-jobs`)

Each company pays an annual subscription by SPEI transfer to the Nimzo account, whatever the number of its technicians: no payment provider, no fees. One `subscriptions` row per company holds the paid-until date of all its technicians. The base price and bank data live in `public.billing_settings` (one row, editable in Herramientas → **Cobro**, `apps/admin/src/pages/tools/billing.tsx`; readable by anyone because the public page shows them). A company can have its own price in `public.company_prices` (readable and writable only by admins, because technicians can read their company row; **Cambiar precio** in the company's Suscripción box, `apps/admin/src/components/subscription/`): it is the suggested amount and the price in its notices. Changing a price never alters registered payments.

- **`/contratar`** (public, `apps/admin/src/pages/account/contract.tsx`): base price per company, bank data with a copy button for the CLABE, and a form (company, contact name, email, phone and the other technicians) that opens WhatsApp with the receipt message ready (`whatsappLink`). Nothing typed there is stored.
- **Registrar pago** (`register-payment-dialog.tsx`): the admin picks the company or creates a new one, sees its technicians (inactive ones the job deactivated are reactivated by the payment; the ones deactivated by hand only if the admin ticks them), adds new technicians, and enters the amount (the company price or the base price), payment date and optional SPEI tracking key, and sees the paid-until date before saving. The `subscriptions` function (admin with aal2) refuses emails of admins and of technicians of other companies before creating anything, creates the company if needed, computes the covered year (`coveredYear` in `@nimzo/shared`: a renewal before the end or within the 7 grace days starts the day after the current paid-until date; otherwise the year starts on the payment date) and calls `record_subscription_payment`, which inserts the payment and moves the company's `paid_until` in one transaction, returns the existing payment for a repeated tracking key and fails if the date changed meanwhile (the function retries once). Then it reactivates and creates the technicians (a retry with the same tracking key creates only the ones still missing) and emails every active technician: "Crea tu contraseña" (a recovery `hashed_token` link to `/activar`) to whoever never signed in, "Registramos tu pago" with the `/descargar` link to the rest, and a summary to the company's contact email. If an email fails the payment stays and the Suscripción box of each technician offers **Reenviar correo**.
- **Agregar técnico** (`add_technician`, from the company's Técnicos box): creates the account in the company with no payment, covered until the company's paid-until date, and emails "Crea tu contraseña". Refused while the company has no payments or after it was deactivated for lack of payment.
- **Daily job** (`subscription-jobs`, 14:00 UTC = 8:00 Mexico City, `pg_cron` + `pg_net` with the project URL and `SUBSCRIPTION_JOBS_SECRET` from Supabase Vault): for each company subscription it computes the stage (`subscriptionStage`: due in 8–30 days, due in 0–7 days, expired for up to 7 days, deactivated after) and emails the newest notice not sent yet to the company's contact email and its active technicians, with the company's price, the bank data and the WhatsApp link. At the deactivated stage it bans every active technician of the company, sets `is_active = false`, and records them in `deactivated_technicians` and the date in `deactivated_at`. It does nothing while the bank data is incomplete, and skips companies whose technicians an admin deactivated by hand. Registering a payment clears the notices.
- `subscription_payments` is insert-only: nobody, not even the service role, can update or delete a payment.
- The APK is `android/nimzo.apk` in the private `app-releases` bucket, read by active technicians and admins through 10-minute signed URLs (`/activar` after choosing the password, `/descargar` after signing in), and published by admins from Herramientas → **App Android** (`/tools/app`, `apps/admin/src/pages/tools/app-release.tsx`; `appRelease` and `appReleaseFileProblem` in `@nimzo/shared`).

Setup and the one-time steps are in `docs/suscripciones.md`.

#### Applying the independent-technicians migrations (software lead, once)

The ownership migration rebuilds the catalog tables and stops if they have rows. In order:

1. `pnpm supabase db query --linked -f supabase/seeds/remove-demo-catalogs.sql` (and remove any other test clients).
2. `pnpm supabase db push`, then `pnpm db:types` (the committed `database.types.ts` was written by hand to match; regenerating should change little).
3. Create the technician `tecnico.demo@ejemplo.com` in the panel, then load `supabase/seeds/demo-catalogs.sql`.

## How the pieces run

| Command (from the repo root) | What it does |
|---|---|
| `pnpm env:setup` | Creates the `.env` files from the linked Supabase project |
| `pnpm dev` | Starts both apps at once (Turborepo) |
| `pnpm mobile:android` | Opens the mobile app in the Android emulator |
| `pnpm mobile:ios` | Opens the mobile app in the iPad simulator (quick UI preview only) |
| `pnpm mobile` | Starts the Expo dev server (scan the QR code with Expo Go) |
| `pnpm admin` | Admin panel at http://localhost:5173 |
| `pnpm check` | Everything CI runs: format, dependency audit, lint, typecheck, build and all the tests |
| `pnpm test:screens` | Runs the screen tests of the mobile app |
| `pnpm db:new <name>` | Creates a new migration file |
| `pnpm db:status` | Shows which migrations are applied in the cloud |
| `pnpm db:dry` | Previews pending migrations without applying them |
| `pnpm db:types` | Regenerates TypeScript types from the cloud database schema |

## Running the mobile app on a simulator

The app runs inside **Expo Go**, a free app that loads your code over the network. Expo installs it in the simulator automatically. No native build is needed until the app uses libraries that Expo Go doesn't include.

The app targets **Android tablets only**. Check every screen on an Android tablet, in landscape and portrait, before opening a PR.

### Option 1 — Android tablet emulator (recommended)

Requires Android Studio (about 10 GB).

1. Install [Android Studio](https://developer.android.com/studio).
2. In **Device Manager**, create a tablet device (for example *Pixel Tablet*) and start it.
3. Run:

   ```bash
   pnpm mobile:android
   ```

4. Expo starts the bundler (Metro), installs Expo Go in the emulator and opens the app on the login screen.

Expo Go only opens projects of its own SDK, and the project uses **SDK 58**. If Expo Go says the project is incompatible, uninstall Expo Go from the emulator and run `pnpm mobile:android` again: Expo installs the matching version. On a tablet, install the Expo Go for SDK 58 from Google Play or https://expo.dev/go, and turn off automatic updates for Expo Go so a newer SDK doesn't replace it.

### Option 2 — a real Android tablet

1. Install **Expo Go** from Google Play.
2. Run `pnpm mobile` and scan the QR code shown in the terminal.
3. The tablet must be on the same Wi-Fi network as your computer.

### Option 3 — iPad simulator (quick preview on a Mac)

Requires Xcode. iOS is not a supported platform: use this only to preview UI quickly when no Android emulator is at hand, and confirm the result on Android.

```bash
pnpm mobile:ios
```

To pick an iPad, open **Simulator → File → Open Simulator** before running the command, or press `Shift + i` in the Expo terminal. Rotate with `⌘ ←` / `⌘ →`.

### While it runs

- Saving a file reloads the screen instantly (Fast Refresh).
- In the terminal: `r` reloads, `m` opens the developer menu, `j` opens the debugger.
- Edit `apps/mobile/src/app/index.tsx` and save to see your first change.
- **Test reports:** add `EXPO_PUBLIC_DEVELOPER_TOOLS=true` to `apps/mobile/.env` (in development Expo only passes the `EXPO_PUBLIC_` variables from that file, not from the shell) and restart with `pnpm mobile --clear`; Perfil then shows developer actions (never in a release build). **Crear reportes de prueba** replaces the previous fake reports with one in every card state (`src/dev/demo-report-specs.ts`, checked by `test/demo-report-specs.test.ts`): in Activos, a report without client and branch, an empty one and a half-filled one; in Pendientes, one missing the signatures, two waiting for the supervisor/client signature, one ready to finish, one ready to finish edited after the supervisor signed, one rejected by the server and one ready to send per form (two for the pump test, one passing and one failing); in Historial, six sent reports with a folio and every email state. **Borrar reportes de prueba** removes them. They are never sent: their ids start with `demo-`.
