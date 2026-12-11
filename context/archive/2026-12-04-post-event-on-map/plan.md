# Post an event with a map pin (S-03) Implementation Plan

## Overview

A logged-in user can drop a pin on a map of Warszawa–Włochy and post an event with a title, description, date/time and one or more tags. Every logged-in user sees upcoming events as pins on a full-screen map at `/`. This is roadmap slice S-03 (FR-004, FR-006, FR-014). It is the first real user-data table, and it comes first on the north-star path (S-03 → S-04 → S-05).

This change also carries **test-plan rollout Phase 2** ("Event time and place correctness", `context/foundation/test-plan.md` §3). The aim is to prove that events keep their Warsaw date/time, the "upcoming" cut-off and their location, and that the server rejects bad input (risks #1 and #3). Phases 1–3 are built test-first with `/10x-tdd`. Phases 4–6 go through `/10x-implement`.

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
- **Tests:** Vitest 5 runs unit tests through `npm test`, with co-located `src/**/<module>.test.ts` files, in the CI `ci` job. The convention is in test-plan §6.1 and was landed by `testing-runner-bootstrap`. Modules that import `astro:*` cannot be unit-loaded. `scripts/rls-check.mjs` and `scripts/smoke.mjs` run in the CI `smoke` job against a local Supabase and the production preview (workerd). `smoke.mjs` already signs up and signs in with cookies (`scripts/smoke.mjs:53-89`).
- F-01 was archived without its hosted `supabase db push` proof (roadmap "Done"), so the hosted database may not have the profiles migration yet.

## Desired End State

- On a phone, a logged-in user at `/` sees a full-height Leaflet map of Włochy using OSM tiles with the attribution visible. A slim header shows "Lokalsi", their email and Wyloguj.
- Upcoming events show as pins. An event counts as upcoming while its Warsaw calendar date is today or later. Tapping a pin opens a popup with the title, the Polish date and time, and the Polish tag labels.
- "Dodaj wydarzenie" works like this:
  1. The user taps the button, then taps the map to place a pin.
  2. A bottom sheet opens with the title, description, date/time and tag chips.
  3. On submit, the date/time the user typed is interpreted as **Warsaw time, whatever the device's time zone**. The server validates the event and saves it, and the new pin appears without a page reload.
  4. If something is invalid, the user sees a Polish error next to the field, and nothing they typed is lost.
- Only the author can create a row as themselves. Nobody can update or delete events. Anonymous users get nothing.
- **Proven automatically:**
  - Unit tests with calendar-sourced expected values cover the Warsaw time conversion (winter, summer, midnight, both DST change days) and display formatting, the Włochy area check, the tag list's agreement with the migration, and every validation rule.
  - `rls-check` covers the access rules and the "upcoming" boundary around Warsaw midnight.
  - `smoke` proves that a posted event reads back with exactly the coordinates, moment and tags sent, and that a bypassed client still gets 400 for bad input.
- The migration is pushed to hosted Supabase, the Worker is deployed, and the flow works on `https://lokalsi.pborys.workers.dev` from a phone.

### Key Discoveries:

- RLS pattern to copy: `supabase/migrations/20261120130049_profiles_rls.sql:18-34`. `events` additionally needs an **insert** policy.
- `scripts/rls-check.mjs:36` has a REST helper hardcoded to `profiles`. It needs to take the table name as a parameter.
- `scripts/smoke.mjs:53-66` has a `request()` helper with a cookie jar that sends form bodies. Smoke steps for the API need a JSON variant.
- `src/layouts/Layout.astro:22-36`: config banners render above `<slot/>`, and `html, body` are `height: 100%`. The map page must size itself with flex/`h-full`, not `100vh`.
- Polish formatting precedent: `Intl.PluralRules("pl")` in `src/components/auth/SignUpForm.tsx:10-20`. The Worker runs in UTC, so all date formatting needs `timeZone: "Europe/Warsaw"`.
- Area, tags and map parameters are settled in `context/changes/post-event-on-map/research.md` §1–§3.
- 2026 Polish DST changes (last Sunday of March and of October): **29 Mar 2026 02:00 CET → 03:00 CEST**, and **25 Oct 2026 03:00 CEST → 02:00 CET**. CET = UTC+1, CEST = UTC+2.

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
- **Testing the SQL "upcoming" boundary with fixed calendar instants, including DST days.** By user decision, the view stays a plain `now()`-based view with no helper function. `rls-check` covers the boundary only relative to the current time (yesterday 23:59 vs today 00:01, Warsaw). DST correctness of the conversion is covered by the unit tests in Phase 2.
- Unit tests for React components or the `useCreateEvent` hook. The UI phases are verified manually.
- Asserting the exact wording of Polish error messages (test-plan §7). Tests assert which field has an error, not its text.

## Implementation Approach

The data rules go in first (phase 1), then the pure domain logic (phase 2), then the write API (phase 3), then the read-only map (phase 4), then the create flow on top of it (phase 5), and finally go-live (phase 6).

- **Test-first where an outcome can be asserted before the code exists.**
  - Phase 1 writes its `rls-check` steps before the migration.
  - Phase 2 writes Vitest tests before each pure module.
  - Phase 3 writes its smoke steps before the route.
  - Expected values come from the calendar, the PRD and the research, never from the code under test.
- **"Upcoming" is defined once, in a database view.** `upcoming_events` uses `security_invoker = true`, so the `events` RLS still applies. Both the page and `rls-check` read from it.
- **Writes go only through `POST /api/events`.** Requests are validated by `parseCreateEvent`, a pure zod-based function in `src/lib/`.
- **Warsaw wall-clock time is converted by one pure helper, `warsawLocalToIso`.** The form sends its result, so the device's time zone never matters.
- **`src/lib/` constants are the single source** for the tag list and the Włochy rectangle. The map, the form and the API all import them. The tag slugs are also repeated in the migration's check constraint; that duplication is guarded by a unit test.

## Critical Implementation Details

- **Leaflet needs `client:only="react"` and an explicit height.** Leaflet touches `window` on import, so it must not render on the server, and it renders blank if its container has no height. Import `leaflet/dist/leaflet.css` in the map component. Use CSS `L.divIcon` pins, not the default image markers, which break under Vite bundling.
- **The map's controls can cover the bottom sheet.** Leaflet panes and controls use z-index 400–1000, above shadcn's `z-50` overlays. Wrap the map in its own stacking context (an `isolate` / `relative z-0` wrapper) so the sheet always sits above the map.
- **The Warsaw day boundary is calculated in SQL, not on the Worker.** The view compares `starts_at` against today's midnight in Warsaw, computed by Postgres (snippet under Phase 1 §2).
- **`warsawLocalToIso` must not depend on the runtime's time zone.** Derive the Warsaw offset with `Intl.DateTimeFormat(..., { timeZone: "Europe/Warsaw" })`, never from `Date`'s local getters. Its tests must also pass when the process time zone is not Warsaw.

---

## Phase 1: Events data foundation (test-first)

### Overview

Write the `events` checks in `rls-check` first, and confirm they fail because there is no table yet. Then create the `events` table with its access rules, the tag check and the `upcoming_events` view until the checks pass.

### Changes Required:

#### 1. RLS check for events (written first)

**File**: `scripts/rls-check.mjs`

**Intent**: Prove the `events` rules and the "upcoming" boundary around Warsaw midnight with the existing zero-dependency script. Write and run these steps before the migration exists, so they fail first.

**Contract**:
- Generalise the `profiles()` helper into a table-parametrised REST helper. Keep all existing profiles steps unchanged.
- Add these steps:
  1. A inserts an event without `author_id` and gets a row with `author_id = A`.
  2. A inserting with `author_id = B` is denied with `42501`.
  3. B can read A's event.
  4. A cannot update or delete their own event or B's; 0 rows are affected.
  5. An unknown tag, or an empty `tags` array, is rejected with `23514`.
  6. In `upcoming_events`, with today's Warsaw midnight computed **in the script** via `Intl` (independent of the view's SQL):
     - an event starting 48 h ago is absent
     - an event starting at **yesterday 23:59 Warsaw** is absent
     - an event starting at **today 00:01 Warsaw** is present (this holds whatever the current time is)
     - an event starting in 7 days is present
  7. Anonymous users get no rows from `events` or `upcoming_events`, and an anonymous insert is denied.
- Update the header comment: hosted runs also leave test events, which are removed by cascade when the `rls-check-*` users are deleted.

#### 2. Migration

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
- Tag check: `cardinality(tags) >= 1 and tags <@ array[<16 slugs>]::text[]`, using the 16 slugs listed in Phase 2 §1.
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

### Success Criteria:

#### Automated Verification:

- Red first: before the migration exists, `npm run rls-check` against local Supabase fails on the new events steps
- Migration applies on a fresh local Supabase: `npx supabase db reset`
- RLS check passes against local Supabase: `npm run rls-check`
- Linting passes: `npm run lint`

#### Manual Verification:

- In local Supabase Studio, `events` shows RLS enabled with exactly 2 policies, and `upcoming_events` exists

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 2.

---

## Phase 2: Domain logic (test-first, Vitest)

### Overview

The pure modules shared by the API, the map and the form. For each module, write its co-located Vitest file first, watch it fail, then implement. Expected values come from the calendar, the research and the PRD.

### Changes Required:

#### 1. Tag list

**File**: `src/lib/tags.test.ts` (new, first), `src/lib/tags.ts` (new)

**Intent**: The single source of truth for the tag slugs and their Polish labels, guarded against drifting away from the migration's check list.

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

- Tests:
  - There are 16 unique slugs.
  - `HOBBY_TAG_SLUGS` has 15 entries and excludes `inne`.
  - **The migration agrees:** the test reads `supabase/migrations/*_events.sql` with `node:fs`, extracts the check-constraint array, and asserts it is the same set as `EVENT_TAGS` slugs.

#### 2. Area constants

**File**: `src/lib/map-config.test.ts` (new, first), `src/lib/map-config.ts` (new)

**Intent**: The Włochy map parameters and the area check used by the API.

**Contract**:
- `map-config.ts` exports:
  - `MAP_CENTER = [52.19, 20.93]`
  - `MAP_ZOOM = 12`
  - `MAP_MIN_ZOOM = 11`
  - `AREA_BOUNDS = { south: 52.12, west: 20.85, north: 52.235, east: 21.02 }`
  - `isInsideArea(lat, lng)`, with inclusive bounds
  - `TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"`
  - `TILE_ATTRIBUTION` with "© OpenStreetMap contributors", linked to the OSM copyright page
- Tests for `isInsideArea`, using the research §1 values:
  - inside: `MAP_CENTER`
  - outside: Kraków `(50.06, 19.94)`
  - just outside each edge: south `(52.119, 20.93)` and east `(52.19, 21.021)`
  - on the corner `(52.12, 20.85)`: inside
  - **swapped coordinates** `(20.93, 52.19)`: outside, which catches a lat/lng mix-up

#### 3. Date helpers

**File**: `src/lib/dates.test.ts` (new, first), `src/lib/dates.ts` (new)

**Intent**: Convert the Warsaw wall-clock time the user typed into an exact moment, and format moments for display. Both must be correct on a UTC Worker and in any browser time zone. This is the core protection for risk #1.

**Contract**:
- `warsawLocalToIso(value: string): string | null`
  - takes a `datetime-local` value `YYYY-MM-DDTHH:mm`, reads it as Europe/Warsaw, and returns a UTC ISO string
  - returns `null` for malformed input
  - a non-existent time (spring gap) is moved forward by the gap
  - an ambiguous time (autumn overlap) takes the first occurrence, i.e. CEST; this matches the Temporal `"compatible"` disambiguation
- `formatEventDate(iso: string): string`
  - uses `Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", ... })` and returns e.g. "śr., 10 gru 2026, 18:00"
- `warsawLocalToIso` tests. Expected values are hand-derived from CET = UTC+1, CEST = UTC+2 and the 2026 DST dates in Key Discoveries:

| Input (Warsaw) | Expected UTC | Why |
| --- | --- | --- |
| `2026-12-10T18:00` | `2026-12-10T17:00:00.000Z` | winter, CET |
| `2026-07-10T18:00` | `2026-07-10T16:00:00.000Z` | summer, CEST |
| `2027-01-01T00:30` | `2026-12-31T23:30:00.000Z` | the UTC date is the previous day and year |
| `2026-03-29T01:59` | `2026-03-29T00:59:00.000Z` | last CET minute before the spring change |
| `2026-03-29T02:30` | `2026-03-29T01:30:00.000Z` | does not exist; moved forward to 03:30 CEST |
| `2026-03-29T03:00` | `2026-03-29T01:00:00.000Z` | first CEST minute |
| `2026-10-25T02:30` | `2026-10-25T00:30:00.000Z` | happens twice; the first (CEST) wins |
| `2026-10-25T03:00` | `2026-10-25T02:00:00.000Z` | after the autumn change, CET |
| `"2026-13-01T10:00"`, `""`, `"jutro"` | `null` | malformed |

  - One test asserts the same results when the process time zone is not Warsaw, e.g. `process.env.TZ = "America/New_York"`. This proves the device's zone is ignored.
- `formatEventDate` tests assert the Warsaw wall-clock day and `HH:mm` in the output:
  - `2026-12-10T17:00:00Z` contains "10" and "18:00"
  - `2026-03-29T01:30:00Z` contains "29" and "03:30"
  - `2026-12-31T23:30:00Z` contains "1", "2027" and "00:30" (the next day in Warsaw)
  - One example may match the full string.

#### 4. Validation schema and types

**File**: `package.json`, `src/types.ts` (new), `src/lib/event-schema.test.ts` (new, first), `src/lib/event-schema.ts` (new)

**Intent**: Pure, deterministic validation for the API, plus the shared entity and DTO types. Make zod a direct dependency, as `CLAUDE.md` requires.

**Contract**:
- `zod` ^4 in `dependencies`.
- `src/types.ts`:
  - `TagSlug`, derived from `EVENT_TAGS`
  - `EventDTO { id, authorId, title, description, startsAt (ISO string), lat, lng, tags: TagSlug[] }`
  - `CreateEventCommand { title, description, startsAt, lat, lng, tags }`
- `createEventSchema` (zod), and `parseCreateEvent(input: unknown, now: Date)` returning `{ ok: true, command } | { ok: false, errors: Partial<Record<"title" | "description" | "startsAt" | "location" | "tags", string>> }`, with Polish messages:

| Field (error key) | Rule | Polish message |
| --- | --- | --- |
| `title` | trimmed, 1–80 chars | "Podaj tytuł (maks. 80 znaków)." |
| `description` | trimmed, 1–1000 chars | (per field) |
| `startsAt` | ISO datetime with offset, strictly after `now` | "Data musi być w przyszłości." |
| `location` (from `lat`, `lng`) | finite numbers, and `isInsideArea(lat, lng)` | "Wybierz miejsce we Włochach." |
| `tags` | ≥1, unique, each a known slug | "Wybierz co najmniej jeden tag." |

- Tests use a fixed `now = 2026-12-04T12:00:00Z`. They assert which error keys are present, not the message text:
  - A valid input returns `ok` with a trimmed title and description, and `startsAt`, `lat`, `lng` and `tags` unchanged.
  - Title of 80 characters is ok; title of 81 characters, or whitespace only, gives `title`.
  - Description empty or 1001 characters gives `description`.
  - `startsAt` equal to `now` gives `startsAt`; `now` + 1 s is ok; a string without an offset (`"2026-12-10T18:00"`) gives `startsAt`.
  - Kraków coordinates, `NaN`, or a string give `location`.
  - `[]`, `["bieganie", "bieganie"]` or `["curling"]` give `tags`.
  - A non-object input (`null`, `"x"`) returns `ok: false` and does not throw.

### Success Criteria:

#### Automated Verification:

- Red first: each new `*.test.ts` fails before its module is implemented
- Unit tests pass: `npm test`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Deliberate break: changing the Warsaw offset logic in `warsawLocalToIso` (e.g. hardcoding +1 h) makes `npm test` fail, and so does removing the `isInsideArea` check from `parseCreateEvent`

#### Manual Verification:

- Reviewer confirms that every expected value in `dates.test.ts` traces to the calendar table above, not to output from the code

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 3.

---

## Phase 3: Create-event API (test-first)

### Overview

Write the signed-in smoke steps first, confirm they fail, then build `POST /api/events` and the events service. Finish by recording the time-and-validation test pattern in the test plan.

### Changes Required:

#### 1. Smoke steps (written first)

**File**: `scripts/smoke.mjs`

**Intent**: Prove, against the real Worker preview, that the server stores exactly what was sent and rejects bad input even when the client is bypassed. This covers risk #3.

**Contract**:
- Add a JSON variant of the `request()` helper that reuses the existing cookie jar.
- After the "signin accepts correct password" step, add:
  1. A valid `POST /api/events` returns `201`. The body's `lat`, `lng` and `tags` equal what was sent, `Date.parse(body.startsAt)` equals the sent instant, and `authorId` is set. Send `lat: 52.19`, `lng: 20.93`, `tags: ["bieganie", "joga"]` and `startsAt` = now + 7 days with an offset.
  2. Kraków coordinates return `400` with `errors.location`.
  3. A `startsAt` 1 hour in the past returns `400` with `errors.startsAt`.
  4. `tags: []` returns `400` with `errors.tags`.
  5. A malformed JSON body returns `400`.
- After signout, an anonymous `POST /api/events` returns `401`.
- Use literal values. The script stays zero-dependency and does not import TS.

#### 2. Events service

**File**: `src/lib/services/events.ts` (new)

**Intent**: Keep Supabase queries and the snake_case → DTO mapping out of pages and routes.

**Contract**:
- `listUpcomingEvents(supabase): Promise<EventDTO[]>` reads `upcoming_events`, ordered by `starts_at`.
- `createEvent(supabase, command): Promise<EventDTO>` inserts without `author_id` (the DB default fills it), then `.select().single()`. It maps `starts_at` back to an ISO string.

#### 3. API route

**File**: `src/pages/api/events.ts` (new)

**Intent**: The authenticated JSON endpoint for creating an event.

**Contract**:
- `export const prerender = false`, with a `POST` handler. It reads JSON, runs `parseCreateEvent(body, new Date())`, then calls `createEvent` through `createClient(...)`.
- Responses:

| Status | Body | When |
| --- | --- | --- |
| `201` | `EventDTO` | created |
| `400` | `{ errors }` | invalid JSON (`errors.body`) or validation errors |
| `503` | `{ message: SUPABASE_NOT_CONFIGURED_MESSAGE }` | the Supabase client is `null` |
| `500` | `{ message: "Nie udało się zapisać wydarzenia. Spróbuj ponownie." }` | DB error |
| `401` | | anonymous; already handled by the middleware |

#### 4. Test-plan cookbook

**File**: `context/foundation/test-plan.md`

**Intent**: Record the patterns this change shipped so later slices reuse them.

**Contract**:
- §6.2 "Adding a date/time or validation test" replaces its TBD with:
  - Warsaw wall-clock conversion tests use a hand-derived table (CET/CEST and the DST dates), plus one run with a non-Warsaw process time zone.
  - The validator takes an explicit `now` and tests assert error keys, not wording.
  - Server-side rejection and read-back are smoke steps against the preview.
  - The "upcoming" boundary is an `rls-check` step at yesterday 23:59 vs today 00:01, Warsaw.
  - Examples: `src/lib/dates.test.ts`, `src/lib/event-schema.test.ts`, `scripts/smoke.mjs`.
- §6.6: one dated note for rollout Phase 2.
- `Last updated` is bumped.

### Success Criteria:

#### Automated Verification:

- Red first: before the route exists, `npm run smoke:local` fails on the new events steps
- Build passes: `npm run build`
- Smoke test passes against local preview: `npm run smoke:local`
- Unit tests still pass: `npm test`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Test-plan §6.2 no longer contains "TBD"

#### Manual Verification:

- Signed in locally, the event created by the smoke run appears in Studio with the smoke user's `author_id` and the sent coordinates

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 4.

---

## Phase 4: Map view

### Overview

Replace the placeholder at `/` with a full-height Leaflet map that shows upcoming events as pins with a popup. Not test-first: the outcome is visual and verified by hand.

### Changes Required:

#### 1. Map dependencies

**File**: `package.json`

**Intent**: Add the map library at exact versions; Leaflet 2 is in beta.

**Contract**: `leaflet` `1.9.4`, `react-leaflet` `5.0.0`, and `@types/leaflet` (dev), all pinned exactly with no caret.

#### 2. Map island

**File**: `src/components/map/EventMap.tsx` (new), `src/components/map/eventPin.ts` (new)

**Intent**: The interactive map with OSM tiles, Włochy limits and event pins with popups.

**Contract**:
- `EventMap` takes `{ initialEvents: EventDTO[] }` and keeps events in state, so Phase 5 can append to them.
- It uses the `map-config` constants (centre, zoom, minZoom, `maxBounds` from `AREA_BOUNDS`, tile URL and attribution).
- Each event renders a `Marker` with the `divIcon` from `eventPin.ts`. Its `Popup` shows the title, `formatEventDate(startsAt)` and the tag labels.
- It imports the Leaflet CSS and sits inside an isolated stacking context.

#### 3. Home page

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
- Unit tests still pass: `npm test`
- Smoke test still passes: `npm run smoke:local`

#### Manual Verification:

- On a phone-sized viewport, the map fills the screen under the header, the user cannot pan or zoom far outside Włochy, and the OSM attribution is visible
- Events created by the Phase 3 smoke run show as pins; tapping one opens a popup with the title, Polish date and Polish tag labels
- An event dated earlier today still shows; one dated yesterday doesn't
- Wyloguj still signs out

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 5.

---

## Phase 5: Create flow

### Overview

"Dodaj wydarzenie", then tap to place a pin, then fill a form in a bottom sheet. The new pin appears straight away. Not test-first: the outcome is UI behaviour verified on a phone. The logic it relies on was tested in Phases 2–3.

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
- `submit(form)` converts the `datetime-local` value with `warsawLocalToIso`; a `null` result sets `fieldErrors.startsAt` without calling the API. It then POSTs to `/api/events`:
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
- Field errors appear under the fields; `location` errors appear above the form.
- On success: the sheet closes, the event is appended to the map's state, and its popup opens.

### Success Criteria:

#### Automated Verification:

- Build passes: `npm run build`
- Type checking passes: `npx astro check`
- Linting passes: `npm run lint`
- Unit tests still pass: `npm test`
- Smoke test still passes: `npm run smoke:local`

#### Manual Verification:

- On a real phone (Chrome Android or Safari iOS) against local dev, the user can place a pin, fill the form with the keyboard open, save, and see the new pin with its popup, all without a reload
- Submitting with no tags, an empty title or a past date shows the Polish field error and keeps the typed values
- The bottom sheet always renders above the map's zoom controls and attribution
- With the computer's time zone set to a non-Polish zone (e.g. London), an event entered for 18:00 shows 18:00 in its popup
- A second user, in another browser, sees the new event after a refresh

**Implementation Note**: After automated verification passes, pause for manual confirmation before Phase 6.

---

## Phase 6: Go live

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

- `supabase migration list --linked` shows both migrations applied on hosted
- On `https://lokalsi.pborys.workers.dev`, from a phone, a signed-in user can post an event in Włochy and see it as a pin with a popup
- A second account sees that event on the live site

---

## Testing Strategy

### Unit Tests (Vitest, Phase 2):

- `warsawLocalToIso`: a calendar-derived table covering winter, summer, a year boundary, the spring gap, the autumn overlap and malformed input, plus a non-Warsaw process time zone.
- `formatEventDate`: Warsaw day and time for winter, the DST day and a UTC/Warsaw date split.
- `isInsideArea`: inside, outside, each edge, a corner and swapped coordinates.
- `parseCreateEvent`: each field's boundary (title 80/81, `startsAt` = now vs now + 1 s, no offset, area, empty/duplicate/unknown tags, non-object input). Assert error keys only.
- `EVENT_TAGS` vs the migration's check array.

### Integration Tests:

- `scripts/rls-check.mjs` (Phase 1): `events` RLS for two users plus anonymous, the tag check, and the "upcoming" boundary at yesterday 23:59 vs today 00:01 Warsaw, 48 h ago and +7 days. Runs against local Supabase in CI.
- `scripts/smoke.mjs` (Phase 3): signed-in POST read-back (coordinates, instant, tags), 400 per field for a bypassed client, 401 for anonymous. Runs against the production preview (workerd) in CI.

### Manual Testing Steps:

1. Phone viewport: the map fills the screen, the pan limits hold, and the attribution is visible.
2. Create an event with two tags. The pin appears, and the popup shows Polish labels and the date.
3. Invalid submissions (no tags, past date, empty title) show field errors and keep the input.
4. With a non-Polish computer time zone, an 18:00 event still shows 18:00.
5. A second account sees the event. Yesterday's events are hidden; today's earlier events still show.
6. Repeat steps 2 and 5 on the live Worker after Phase 6.

## Performance Considerations

There are about 100 events in one district, so all upcoming events are loaded in a single server query with an index on `starts_at`. No clustering or pagination is needed. Leaflet is about 40 KB and loads only on `/`, as a `client:only` island. The unit suite stays in the sub-second range.

## Migration Notes

This change adds a table and a view, with no data migration. Rollback is the manual SQL in the migration header. On hosted, `db push` may also apply F-01's pending profiles migration, so check `migration list` first. Smoke runs against local dev leave test events owned by `smoke-*` users in the local database; that is harmless, and `npx supabase db reset` clears them.

## References

- Research: `context/changes/post-event-on-map/research.md`
- Test plan: `context/foundation/test-plan.md` §2 (risks #1, #3 and Risk Response Guidance), §3 rollout Phase 2, §6.1, §7
- Roadmap: `context/foundation/roadmap.md` (S-03)
- RLS pattern: `supabase/migrations/20261120130049_profiles_rls.sql:18-34`
- API pattern: `src/pages/api/auth/signin.ts:1-26`
- RLS check harness: `scripts/rls-check.mjs:36-50,121-131`
- Smoke harness: `scripts/smoke.mjs:53-109`
- Unit-test example: `src/lib/auth-form.test.ts`
- PRD: `context/foundation/prd.md` FR-004, FR-006, FR-014, `:142-143`, `:156`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Events data foundation (test-first)

#### Automated

- [x] 1.1 Red first: before the migration exists, `npm run rls-check` against local Supabase fails on the new events steps — aa8951e
- [x] 1.2 Migration applies on a fresh local Supabase: `npx supabase db reset` — aa8951e
- [x] 1.3 RLS check passes against local Supabase: `npm run rls-check` — aa8951e
- [x] 1.4 Linting passes: `npm run lint` — aa8951e

#### Manual

- [x] 1.5 In local Supabase Studio, `events` shows RLS enabled with exactly 2 policies, and `upcoming_events` exists — aa8951e

### Phase 2: Domain logic (test-first, Vitest)

#### Automated

- [x] 2.1 Red first: each new `*.test.ts` fails before its module is implemented — 5bd955d
- [x] 2.2 Unit tests pass: `npm test` — 5bd955d
- [x] 2.3 Type checking passes: `npx astro check` — 5bd955d
- [x] 2.4 Linting passes: `npm run lint` — 5bd955d
- [x] 2.5 Deliberate break: changing the Warsaw offset logic in `warsawLocalToIso` (e.g. hardcoding +1 h) makes `npm test` fail, and so does removing the `isInsideArea` check from `parseCreateEvent` — 5bd955d

#### Manual

- [x] 2.6 Reviewer confirms that every expected value in `dates.test.ts` traces to the calendar table above, not to output from the code — 5bd955d

### Phase 3: Create-event API (test-first)

#### Automated

- [x] 3.1 Red first: before the route exists, `npm run smoke:local` fails on the new events steps — e2eb6af
- [x] 3.2 Build passes: `npm run build` — e2eb6af
- [x] 3.3 Smoke test passes against local preview: `npm run smoke:local` — e2eb6af
- [x] 3.4 Unit tests still pass: `npm test` — e2eb6af
- [x] 3.5 Type checking passes: `npx astro check` — e2eb6af
- [x] 3.6 Linting passes: `npm run lint` — e2eb6af
- [x] 3.7 Test-plan §6.2 no longer contains "TBD" — e2eb6af

#### Manual

- [x] 3.8 Signed in locally, the event created by the smoke run appears in Studio with the smoke user's `author_id` and the sent coordinates — e2eb6af

### Phase 4: Map view

#### Automated

- [x] 4.1 Build passes: `npm run build` — 0ca5b1f
- [x] 4.2 Type checking passes: `npx astro check` — 0ca5b1f
- [x] 4.3 Linting passes: `npm run lint` — 0ca5b1f
- [x] 4.4 Unit tests still pass: `npm test` — 0ca5b1f
- [x] 4.5 Smoke test still passes: `npm run smoke:local` — 0ca5b1f

#### Manual

- [x] 4.6 On a phone-sized viewport, the map fills the screen under the header, the user cannot pan or zoom far outside Włochy, and the OSM attribution is visible — 0ca5b1f
- [x] 4.7 Events created by the Phase 3 smoke run show as pins; tapping one opens a popup with the title, Polish date and Polish tag labels — 0ca5b1f
- [x] 4.8 An event dated earlier today still shows; one dated yesterday doesn't — 0ca5b1f
- [x] 4.9 Wyloguj still signs out — 0ca5b1f

### Phase 5: Create flow

#### Automated

- [x] 5.1 Build passes: `npm run build` — 6a253c8
- [x] 5.2 Type checking passes: `npx astro check` — 6a253c8
- [x] 5.3 Linting passes: `npm run lint` — 6a253c8
- [x] 5.4 Unit tests still pass: `npm test` — 6a253c8
- [x] 5.5 Smoke test still passes: `npm run smoke:local` — 6a253c8

#### Manual

- [x] 5.6 On a real phone (Chrome Android or Safari iOS) against local dev, the user can place a pin, fill the form with the keyboard open, save, and see the new pin with its popup, all without a reload — 6a253c8
- [x] 5.7 Submitting with no tags, an empty title or a past date shows the Polish field error and keeps the typed values — 6a253c8
- [x] 5.8 The bottom sheet always renders above the map's zoom controls and attribution — 6a253c8
- [x] 5.9 With the computer's time zone set to a non-Polish zone (e.g. London), an event entered for 18:00 shows 18:00 in its popup — 6a253c8
- [x] 5.10 A second user, in another browser, sees the new event after a refresh — 6a253c8

### Phase 6: Go live

#### Manual

- [x] 6.1 `supabase migration list --linked` shows both migrations applied on hosted — 818b1f3
- [x] 6.2 On `https://lokalsi.pborys.workers.dev`, from a phone, a signed-in user can post an event in Włochy and see it as a pin with a popup — 818b1f3
- [x] 6.3 A second account sees that event on the live site — 818b1f3
