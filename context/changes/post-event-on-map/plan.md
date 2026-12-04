# Post an event with a map pin (S-03) Implementation Plan

> **Plan status: incomplete by user decision (2026-12-04).** The user wants unit tests in this change but will scope them separately. A unit-test phase will be added after that scoping; see "Open Questions". Phases 1–5 below are final.

## Overview

A logged-in user can drop a pin on a map of Warszawa–Włochy and post an event with a title, description, date/time and one or more tags. Every logged-in user sees upcoming events as pins on a full-screen map at `/`. This is roadmap slice S-03 (FR-004, FR-006, FR-014). It is the first real user-data table, and it comes first on the north-star path (S-03 → S-04 → S-05).

## Current State Analysis

- `/` (`src/pages/index.astro:13`) is a placeholder card: "Mapa Twojej okolicy już wkrótce." It also shows the user's email and a Wyloguj form (`:14-24`).
- There is one table, `public.profiles` (`supabase/migrations/20261120130049_profiles_rls.sql`). Its access rules:
  - `select` is allowed to `authenticated` (`:20-24`)
  - owners can `update` their own row (`:26-31`)
  - there is no insert, no delete and no `anon` access (`:33-34`)
  - a rollback block sits in the header comment (`:7-10`)
- API pattern (`src/pages/api/auth/signin.ts`): `export const prerender = false`, then `createClient(context.request.headers, context.cookies)` from `src/lib/supabase.ts`, which returns `null` when Supabase is not configured. The Supabase key is server-only (`astro.config.mjs:20-24`), so the browser cannot write to Supabase directly.
- The middleware (`src/middleware.ts:6-7,28-34`) already makes `/` and `/api/events` login-only: pages redirect to sign-in and `/api/*` returns 401.
- There are two existing islands, both `client:load` (the auth forms). There is no `client:only` yet, no map library, and no `src/components/hooks/` directory.
- `zod` is **not** a direct dependency. It is only pulled in indirectly in `package-lock.json`, but `CLAUDE.md` requires it for API input validation.
- `src/types.ts`, a constants module, and a date helper do not exist yet.
- CI (`.github/workflows/ci.yml`) runs lint, `astro check` and build. It then runs a job that starts a local Supabase (which applies all migrations), and runs `npm run smoke` against the production preview and `npm run rls-check`.
- F-01 was archived without its hosted `supabase db push` proof (roadmap "Done"), so the hosted database may not have the profiles migration yet.

## Desired End State

- On a phone, a logged-in user at `/` sees a full-height Leaflet map of Włochy using OSM tiles with the attribution visible. A slim header shows "Lokalsi", their email and Wyloguj.
- Upcoming events show as pins. An event counts as upcoming while its Warsaw calendar date is today or later. Tapping a pin opens a popup with the title, the Polish date and time, and the Polish tag labels.
- "Dodaj wydarzenie" works like this:
  1. The user taps the button, then taps the map to place a pin.
  2. A bottom sheet opens with the title, description, date/time and tag chips.
  3. On submit, the server validates the event and saves it, and the new pin appears without a page reload.
  4. If something is invalid, the user sees a Polish error next to the field, and nothing they typed is lost.
- Only the author can create a row as themselves. Nobody can update or delete events. Anonymous users get nothing, proven by `rls-check` in CI.
- The migration is pushed to hosted Supabase, the Worker is deployed, and the flow works on `https://lokalsi.pborys.workers.dev` from a phone.

### Key Discoveries:

- RLS pattern to copy: `supabase/migrations/20261120130049_profiles_rls.sql:18-34`. `events` additionally needs an **insert** policy.
- `scripts/rls-check.mjs:36` has a REST helper hardcoded to `profiles`. It needs to take the table name as a parameter.
- `src/layouts/Layout.astro:22-36`: config banners render above `<slot/>`, and `html, body` are `height: 100%`. The map page must size itself with flex/`h-full`, not `100vh`.
- Polish formatting precedent: `Intl.PluralRules("pl")` in `src/components/auth/SignUpForm.tsx:10-20`. The Worker runs in UTC, so all date formatting needs `timeZone: "Europe/Warsaw"`.
- Area, tags and map parameters are settled in `context/changes/post-event-on-map/research.md` §1–§3.

## What We're NOT Doing

- Event details beyond the popup, and showing who created the event (S-04).
- Joining or leaving events, and participants (S-05).
- Recommended or distinct pins for matching hobbies (S-06). The pin is styled with CSS, so S-06 can add a second style later.
- Editing, cancelling or deleting events. There are no update or delete policies; cancelling arrives in S-07.
- Hobbies in profiles (S-02). It reuses this change's tag slugs.
- A database-level area check, a district polygon, or special handling for the airport. The area is checked only in the API, against a rectangle.
- PostGIS, clustering, search or filtering on the map.
- Generated Supabase TypeScript types.
- A Content-Security-Policy. None exists today. If one is added later, it must allow `img-src https://tile.openstreetmap.org`.
- Unit tests in phases 1–5. Their scope is pending; see Open Questions.

## Implementation Approach

The data rules go in first (phase 1), then the write API (phase 2), then the read-only map (phase 3), then the create flow on top of it (phase 4), and finally go-live (phase 5).

- **"Upcoming" is defined once, in a database view.** `upcoming_events` uses `security_invoker = true`, so the `events` RLS still applies. Both the page and `rls-check` read from it.
- **Writes go only through `POST /api/events`.** Requests are validated with a zod schema in `src/lib/`, written as pure functions so the later unit tests can target them directly.
- **`src/lib/` constants are the single source** for the tag list and the Włochy rectangle. The map, the form and the API all import them. The tag slugs are also repeated in the migration's check constraint, which is the only intentional duplication.

## Critical Implementation Details

- **Leaflet needs `client:only="react"` and an explicit height.** Leaflet touches `window` on import, so it must not render on the server, and it renders blank if its container has no height. Import `leaflet/dist/leaflet.css` in the map component. Use CSS `L.divIcon` pins, not the default image markers, which break under Vite bundling.
- **The map's controls can cover the bottom sheet.** Leaflet panes and controls use z-index 400–1000, above shadcn's `z-50` overlays. Wrap the map in its own stacking context (an `isolate` / `relative z-0` wrapper) so the sheet always sits above the map.
- **The Warsaw day boundary is calculated in SQL, not on the Worker.** The view compares `starts_at` against today's midnight in Warsaw, computed by Postgres. It uses the snippet under Phase 1 §1.
- **The browser converts the date/time to UTC before sending.** The form's `datetime-local` value is converted with `new Date(value).toISOString()`, which assumes the phone's time zone is Poland (accepted for a Włochy-only app). The server only accepts an ISO datetime with a zone and checks that it's in the future.

---

## Phase 1: Events data foundation

### Overview

Create the `events` table with its access rules, the tag check and the `upcoming_events` view. Add the shared constants and types, and prove the rules with `rls-check`.

### Changes Required:

#### 1. Migration

**File**: `supabase/migrations/<YYYYMMDDHHmmss>_events.sql` (new)

**Intent**: The first event table, following the profiles access pattern, plus the view that defines "upcoming".

**Contract**:
- `public.events` columns:
  - `id uuid pk default gen_random_uuid()`
  - `author_id uuid not null default auth.uid() references auth.users(id) on delete cascade`
  - `title text not null`
  - `description text not null`
  - `starts_at timestamptz not null`
  - `lat double precision not null`
  - `lng double precision not null`
  - `tags text[] not null`
  - `created_at timestamptz not null default now()`
- Tag check: `cardinality(tags) >= 1 and tags <@ array[<16 slugs>]::text[]`.
- Index on `starts_at`.
- RLS enabled, with these policies:
  - `events_select_authenticated`: `for select to authenticated using (true)`
  - `events_insert_own`: `for insert to authenticated with check (author_id = (select auth.uid()))`
  - no update policy, no delete policy, nothing for `anon`; the comment says why, as in profiles `:33-34`
- The header comment states the rules and a manual rollback: `drop view if exists public.upcoming_events; drop table if exists public.events;`.
- The view, which must be `security_invoker`, or it bypasses RLS:

```sql
create view public.upcoming_events
with (security_invoker = true) as
select * from public.events
where starts_at >= (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw');
```

#### 2. Tag list and area constants

**File**: `src/lib/tags.ts` (new), `src/lib/map-config.ts` (new)

**Intent**: The single source of truth for the tag slugs and their Polish labels, and for the Włochy map parameters.

**Contract**:
- `tags.ts` exports:
  - `EVENT_TAGS`, an ordered readonly list of `{ slug, label }` with the 15 hobby tags followed by `inne`
  - `HOBBY_TAG_SLUGS`, all slugs except `inne`, for S-02 and S-06
  - `tagLabel(slug)`
- The slugs, with their labels (from research §2):

| Slug | Label |
| --- | --- |
| `koszykowka` | koszykówka |
| `pilka-nozna` | piłka nożna |
| `siatkowka` | siatkówka |
| `bieganie` | bieganie |
| `nordic-walking` | nordic walking |
| `tenis` | tenis |
| `spacery-z-psem` | spacery z psem |
| `obserwowanie-ptakow` | obserwowanie ptaków |
| `zabawy-z-dziecmi` | zabawy z dziećmi |
| `szachy` | szachy |
| `joga` | joga |
| `ogrodnictwo` | ogrodnictwo |
| `rolki` | rolki |
| `rower` | rower |
| `frisbee` | frisbee |
| `inne` | inne |

  These must match the migration's check array exactly.
- `map-config.ts` exports:
  - `MAP_CENTER = [52.19, 20.93]`
  - `MAP_ZOOM = 12`
  - `MAP_MIN_ZOOM = 11`
  - `AREA_BOUNDS = { south: 52.12, west: 20.85, north: 52.235, east: 21.02 }`
  - `isInsideArea(lat, lng)`
  - `TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"`
  - `TILE_ATTRIBUTION` with "© OpenStreetMap contributors", linked to the OSM copyright page

#### 3. Shared types

**File**: `src/types.ts` (new)

**Intent**: Entity and DTO types, per `CLAUDE.md`.

**Contract**:
- `TagSlug`, derived from `EVENT_TAGS`
- `EventDTO { id, authorId, title, description, startsAt (ISO string), lat, lng, tags: TagSlug[] }`
- `CreateEventCommand { title, description, startsAt, lat, lng, tags }`

#### 4. RLS check for events

**File**: `scripts/rls-check.mjs`

**Intent**: Prove the `events` rules and the "upcoming" boundary in CI with the existing zero-dependency script.

**Contract**:
- Generalise the `profiles()` helper into a table-parametrised REST helper. Keep all existing profiles steps unchanged.
- Add these steps:
  1. A inserts an event without `author_id` and gets a row with `author_id = A`.
  2. A inserting with `author_id = B` is denied with `42501`.
  3. B can read A's event.
  4. A cannot update or delete their own event or B's; 0 rows are affected.
  5. An unknown tag, or an empty `tags` array, is rejected with `23514`.
  6. In `upcoming_events`:
     - an event starting 48 h ago is absent
     - an event starting 60 s ago is present (same Warsaw day, except in the first minute after midnight)
     - a future event is present
  7. Anonymous users get no rows from `events` or `upcoming_events`, and an anonymous insert is denied.
- Update the header comment: hosted runs also leave test events, which are removed by cascade when the `rls-check-*` users are deleted.

### Success Criteria:

#### Automated Verification:

- Migration applies on a fresh local Supabase: `npx supabase db reset`
- RLS check passes against local Supabase: `npm run rls-check`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`

#### Manual Verification:

- In local Supabase Studio, `events` shows RLS enabled with exactly 2 policies, and `upcoming_events` exists.
- The tag slugs in the migration and in `src/lib/tags.ts` are the same 16 values.

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 2.

---

## Phase 2: Create-event API

### Overview

`POST /api/events` validates the input and inserts the event as the logged-in user.

### Changes Required:

#### 1. Dependency

**File**: `package.json`

**Intent**: Make zod a direct dependency, as `CLAUDE.md` requires.

**Contract**: `zod` ^4 in `dependencies`.

#### 2. Validation schema

**File**: `src/lib/event-schema.ts` (new)

**Intent**: Pure, side-effect-free validation shared by the API. Later unit tests target this module.

**Contract**: `createEventSchema` (zod) checks the following and returns Polish messages per field:

| Field | Rule | Polish message |
| --- | --- | --- |
| `title` | trimmed, 1–80 chars | "Podaj tytuł (maks. 80 znaków)." |
| `description` | trimmed, 1–1000 chars | (per field) |
| `startsAt` | ISO datetime with offset, after now | "Data musi być w przyszłości." |
| `lat`, `lng` | numbers, and `isInsideArea(lat, lng)` | "Wybierz miejsce we Włochach." |
| `tags` | ≥1, unique, each a known slug | "Wybierz co najmniej jeden tag." |

It also exports `parseCreateEvent(input, now)`, which returns `{ ok: true, command } | { ok: false, errors: Record<field, string> }`. The `now` parameter keeps it deterministic.

#### 3. Events service

**File**: `src/lib/services/events.ts` (new)

**Intent**: Keep Supabase queries and the snake_case → DTO mapping out of pages and routes.

**Contract**:
- `listUpcomingEvents(supabase): Promise<EventDTO[]>` reads `upcoming_events`, ordered by `starts_at`.
- `createEvent(supabase, command): Promise<EventDTO>` inserts without `author_id` (the DB default fills it), then `.select().single()`.

#### 4. API route

**File**: `src/pages/api/events.ts` (new)

**Intent**: The authenticated JSON endpoint for creating an event.

**Contract**:
- `export const prerender = false`, with a `POST` handler. It reads JSON, runs `parseCreateEvent`, then calls `createEvent` through `createClient(...)`.
- Responses:

| Status | Body | When |
| --- | --- | --- |
| `201` | `EventDTO` | created |
| `400` | `{ errors }` | invalid JSON or validation errors |
| `503` | `{ message: SUPABASE_NOT_CONFIGURED_MESSAGE }` | the Supabase client is `null` |
| `500` | `{ message: "Nie udało się zapisać wydarzenia. Spróbuj ponownie." }` | DB error |
| `401` | | anonymous; already handled by the middleware |

#### 5. Smoke test

**File**: `scripts/smoke.mjs`

**Intent**: Guard that the new endpoint stays behind the login wall.

**Contract**: A new step checks that an anonymous `POST /api/events` returns 401.

### Success Criteria:

#### Automated Verification:

- Build passes: `npm run build`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Smoke test passes against local preview: `npm run smoke:local`

#### Manual Verification:

- Signed in locally, a valid POST from the browser console returns 201, and the row appears in Studio with your `author_id`.
- A POST with a past date, coordinates in Kraków or no tags returns 400 with a Polish message for that field.

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 3.

---

## Phase 3: Map view

### Overview

Replace the placeholder at `/` with a full-height Leaflet map that shows upcoming events as pins with a popup.

### Changes Required:

#### 1. Map dependencies

**File**: `package.json`

**Intent**: Add the map library at exact versions; Leaflet 2 is in beta.

**Contract**: `leaflet` `1.9.4`, `react-leaflet` `5.0.0`, and `@types/leaflet` (dev), all pinned exactly with no caret.

#### 2. Date helper

**File**: `src/lib/dates.ts` (new)

**Intent**: Polish date/time display that is correct on a UTC Worker and in the browser.

**Contract**: `formatEventDate(iso)` uses `Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", ... })` and returns e.g. "śr., 10 gru 2026, 18:00".

#### 3. Map island

**File**: `src/components/map/EventMap.tsx` (new), `src/components/map/eventPin.ts` (new)

**Intent**: The interactive map with OSM tiles, Włochy limits and event pins with popups.

**Contract**:
- `EventMap` takes `{ initialEvents: EventDTO[] }` and keeps events in state, so Phase 4 can append to them.
- It uses the `map-config` constants (centre, zoom, minZoom, `maxBounds` from `AREA_BOUNDS`, tile URL and attribution).
- Each event renders a `Marker` with the `divIcon` from `eventPin.ts`. Its `Popup` shows the title, `formatEventDate(startsAt)` and the tag labels.
- It imports the Leaflet CSS and sits inside an isolated stacking context.

#### 4. Home page

**File**: `src/pages/index.astro`

**Intent**: Load upcoming events on the server and render the map full-height.

**Contract**:
- The page loads events with `listUpcomingEvents`. If the client is `null` or the query fails, it uses an empty list and shows a small Polish notice: "Nie udało się wczytać wydarzeń."
- Layout is a flex column filling the body:
  - a slim header with "Lokalsi", the email and the existing Wyloguj form
  - `<EventMap client:only="react" initialEvents={events} />`, with a `slot="fallback"` that says "Ładowanie mapy…"

### Success Criteria:

#### Automated Verification:

- Build passes: `npm run build`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Smoke test still passes: `npm run smoke:local`

#### Manual Verification:

- On a phone-sized viewport, the map fills the screen under the header, the user cannot pan or zoom far outside Włochy, and the OSM attribution is visible.
- Events inserted in Phase 2 show as pins. Tapping one opens a popup with the title, Polish date and Polish tag labels.
- An event dated earlier today still shows. One dated yesterday doesn't.
- Wyloguj still signs out.

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 4.

---

## Phase 4: Create flow

### Overview

"Dodaj wydarzenie", then tap to place a pin, then fill a form in a bottom sheet. The new pin appears straight away.

### Changes Required:

#### 1. UI primitives

**File**: `src/components/ui/` (shadcn)

**Intent**: Reuse the project's component system for the sheet and form fields.

**Contract**: Run `npx shadcn@latest add sheet input textarea label`.

#### 2. Create-event hook

**File**: `src/components/hooks/useCreateEvent.ts` (new)

**Intent**: Hold the create-flow state and the API call outside the components (a `CLAUDE.md` hard rule).

**Contract**:
- State machine: `idle → placing → editing → submitting → idle`, with `draftPosition`, `fieldErrors` and `formError`.
- `submit(form)` POSTs to `/api/events`:
  - on 201, it returns the `EventDTO`
  - on 400, it maps `errors` to `fieldErrors`
  - on any other status, it sets a Polish `formError`

  Form values are kept on every error.

#### 3. Create UI

**File**: `src/components/map/CreateEventSheet.tsx` (new), `src/components/map/EventMap.tsx`

**Intent**: The phone-first create flow on the same screen as the map.

**Contract**:
- A floating "Dodaj wydarzenie" button switches to `placing`. A hint bar reads "Dotknij mapy, aby wskazać miejsce", with "Anuluj".
- A map click (`useMapEvents`) sets the draft pin, shown with a draft-styled `divIcon`, and opens a bottom `Sheet`. The sheet contains:
  - Tytuł
  - Opis
  - Data i godzina (`datetime-local`)
  - tag chips (toggle buttons with `aria-pressed`) from `EVENT_TAGS`
  - Zapisz / Anuluj
- Field errors appear under the fields.
- On success: the sheet closes, the event is appended to the map's state, and its popup opens.

### Success Criteria:

#### Automated Verification:

- Build passes: `npm run build`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Smoke test still passes: `npm run smoke:local`

#### Manual Verification:

- On a real phone (Chrome Android or Safari iOS) against local dev, the user can place a pin, fill the form with the keyboard open, save, and see the new pin with its popup, all without a reload.
- Submitting with no tags, an empty title or a past date shows the Polish field error and keeps the typed values.
- The bottom sheet always renders above the map's zoom controls and attribution.
- A second user, in another browser, sees the new event after a refresh.

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 5.

---

## Phase 5: Go live

### Overview

Put the change into production: the hosted database first, then the Worker.

### Changes Required:

#### 1. Hosted database

**File**: none (operational), using `supabase/migrations/*`

**Intent**: Apply any pending migrations to hosted Supabase, which may include F-01's profiles migration.

**Contract**:
1. Run `npx supabase migration list --linked` and record which migrations are pending.
2. Run `npx supabase db push`.
3. Optionally run `SUPABASE_URL=<hosted> SUPABASE_KEY=<anon> npm run rls-check`, then delete the `rls-check-*` users in the console; their test events cascade.

#### 2. Deploy

**File**: none (operational)

**Intent**: Ship the Worker, merged per the usual flow.

**Contract**: Run `npx wrangler deploy` (or merge to `main` if deploys are wired that way). Rollback: `wrangler rollback` for code, and the SQL in the migration header for the schema.

### Success Criteria:

#### Manual Verification:

- `supabase migration list --linked` shows both migrations applied on hosted.
- On `https://lokalsi.pborys.workers.dev`, from a phone, a signed-in user can post an event in Włochy and see it as a pin with a popup.
- A second account sees that event on the live site.

---

## Testing Strategy

### Unit Tests:

- **Open (user to scope).** The likely targets are designed to be pure and testable:
  - `parseCreateEvent(input, now)` in `src/lib/event-schema.ts`
  - `isInsideArea` in `src/lib/map-config.ts`
  - `formatEventDate` in `src/lib/dates.ts`
  - the tag list's agreement with the migration

  The runner, file layout and CI step are still to be decided.

### Integration Tests:

- `scripts/rls-check.mjs` checks the `events` RLS, the tag check and the "upcoming" view boundary, against local Supabase in CI.
- `scripts/smoke.mjs` checks that anonymous requests to `POST /api/events` get 401.

### Manual Testing Steps:

1. Phone viewport: the map fills the screen, the pan limits hold, and the attribution is visible.
2. Create an event with two tags. The pin appears, and the popup shows Polish labels and the date.
3. Invalid submissions (no tags, past date, empty title) show field errors and keep the input.
4. A second account sees the event. Yesterday's events are hidden; today's earlier events still show.
5. Repeat steps 2 and 4 on the live Worker after Phase 5.

## Performance Considerations

There are about 100 events in one district, so all upcoming events are loaded in a single server query with an index on `starts_at`. No clustering or pagination is needed. Leaflet is about 40 KB and loads only on `/`, as a `client:only` island.

## Migration Notes

This change adds a table and a view, with no data migration. Rollback is the manual SQL in the migration header. On hosted, `db push` may also apply F-01's pending profiles migration, so check `migration list` first.

## Open Questions

- **Unit-test scope** (owner: user). The runner, which modules to cover, and where tests run in CI. When it's decided, add a phase (and Progress rows) to this plan via `/10x-plan post-event-on-map`. Until then, this plan stays marked incomplete.

## References

- Research: `context/changes/post-event-on-map/research.md`
- Roadmap: `context/foundation/roadmap.md` (S-03)
- RLS pattern: `supabase/migrations/20261120130049_profiles_rls.sql:18-34`
- API pattern: `src/pages/api/auth/signin.ts:1-26`
- RLS check harness: `scripts/rls-check.mjs:36-50,121-131`
- PRD: `context/foundation/prd.md` FR-004, FR-006, FR-014, `:142-143`, `:156`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Events data foundation

#### Automated

- [ ] 1.1 Migration applies on a fresh local Supabase: `npx supabase db reset`
- [ ] 1.2 RLS check passes against local Supabase: `npm run rls-check`
- [ ] 1.3 Type checking passes: `npx astro check`
- [ ] 1.4 Linting passes: `npm run lint`

#### Manual

- [ ] 1.5 In local Supabase Studio, `events` shows RLS enabled with exactly 2 policies, and `upcoming_events` exists
- [ ] 1.6 The tag slugs in the migration and in `src/lib/tags.ts` are the same 16 values

### Phase 2: Create-event API

#### Automated

- [ ] 2.1 Build passes: `npm run build`
- [ ] 2.2 Type checking passes: `npx astro check`
- [ ] 2.3 Linting passes: `npm run lint`
- [ ] 2.4 Smoke test passes against local preview: `npm run smoke:local`

#### Manual

- [ ] 2.5 Signed in locally, a valid POST from the browser console returns 201, and the row appears in Studio with your `author_id`
- [ ] 2.6 A POST with a past date, coordinates in Kraków or no tags returns 400 with a Polish message for that field

### Phase 3: Map view

#### Automated

- [ ] 3.1 Build passes: `npm run build`
- [ ] 3.2 Type checking passes: `npx astro check`
- [ ] 3.3 Linting passes: `npm run lint`
- [ ] 3.4 Smoke test still passes: `npm run smoke:local`

#### Manual

- [ ] 3.5 On a phone-sized viewport, the map fills the screen under the header, the user cannot pan or zoom far outside Włochy, and the OSM attribution is visible
- [ ] 3.6 Events inserted in Phase 2 show as pins; tapping one opens a popup with the title, Polish date and Polish tag labels
- [ ] 3.7 An event dated earlier today still shows; one dated yesterday doesn't
- [ ] 3.8 Wyloguj still signs out

### Phase 4: Create flow

#### Automated

- [ ] 4.1 Build passes: `npm run build`
- [ ] 4.2 Type checking passes: `npx astro check`
- [ ] 4.3 Linting passes: `npm run lint`
- [ ] 4.4 Smoke test still passes: `npm run smoke:local`

#### Manual

- [ ] 4.5 On a real phone against local dev, the user can place a pin, fill the form with the keyboard open, save, and see the new pin with its popup without a reload
- [ ] 4.6 Submitting with no tags, an empty title or a past date shows the Polish field error and keeps the typed values
- [ ] 4.7 The bottom sheet always renders above the map's zoom controls and attribution
- [ ] 4.8 A second user, in another browser, sees the new event after a refresh

### Phase 5: Go live

#### Manual

- [ ] 5.1 `supabase migration list --linked` shows both migrations applied on hosted
- [ ] 5.2 On the live Worker, from a phone, a signed-in user can post an event in Włochy and see it as a pin with a popup
- [ ] 5.3 A second account sees that event on the live site
