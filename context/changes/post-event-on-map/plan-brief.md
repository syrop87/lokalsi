# Post an event with a map pin (S-03) — Plan Brief

> Full plan: `context/changes/post-event-on-map/plan.md`
> Research: `context/changes/post-event-on-map/research.md`

## What & Why

A logged-in neighbour can drop a pin on a map of Warszawa–Włochy and post a dated hobby event with tags. Everyone logged in sees upcoming events as pins. This is the first slice of the north-star path (S-03 → S-04 → S-05). Without events on a map, there is nothing to join.

The change also carries test-plan rollout Phase 2. It proves, test-first, that events keep their Warsaw time and place, and that the server rejects bad input. These are risks #1 and #3, the builder's top fear: "wrong place, wrong time".

## Starting Point

`/` is a placeholder card. The login wall (S-01), the profiles RLS pattern (F-01) and Vitest with `npm test` in CI (`testing-runner-bootstrap`) exist. There is no events table, no map library, no `src/types.ts`, and `zod` is not yet a direct dependency.

## Desired End State

On a phone, a user opens `/` and sees a full-height Włochy map (OSM tiles) with pins for every event whose Warsaw date is today or later. Tapping a pin shows the title, a Polish date and the tags. "Dodaj wydarzenie" → tap the map → fill a bottom-sheet form → the pin appears straight away. The typed time always means Warsaw time, even on a phone set to another zone. Only authors create events as themselves, and nobody can edit or delete them yet.

Unit tests, `rls-check` and smoke prove the time, place and validation rules in CI. The change is live on `lokalsi.pborys.workers.dev`.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Area | Warszawa–Włochy rectangle; the airport is ignored | Walkable density (≈11 events within 1 km vs <1 for all of Warsaw) | Research |
| Tags | 15 Polish hobby tags + `inne` (events only) | User-chosen list, shared with S-02 and S-06 | Research |
| Map | Leaflet 1.9.4 + react-leaflet 5.0.0, OSM tiles, pinned | Free, no key, simplest, Polish labels | Research + Plan |
| "Upcoming" | Visible until the end of its day, Warsaw time; DB view `upcoming_events` (security_invoker) | One definition, provable in CI | Plan |
| Create UX | Tap button → tap map → bottom sheet form | One screen; the user sees where the pin lands | Plan |
| Tag storage | `text[]` of slugs + DB check; labels in `src/lib/tags.ts` | One column; a unit test guards the duplication with the migration | Plan |
| Area check | API (zod) only, shared constant | Simple; the area is defined once | Plan |
| Writes | `POST /api/events` with zod; the key stays server-only | Matches the existing API pattern and `CLAUDE.md` | Plan |
| Time conversion | Pure `warsawLocalToIso`, independent of the device's zone | Removes the "phone is in Poland" assumption behind risk #1 | Plan (refine) |
| DST edges | Non-existent time moves forward; a doubled time takes the first (CEST) | Same rule as Temporal's default, pinned by tests | Plan (refine) |
| Integration layer | Extend `smoke.mjs`: read-back, 400 per field, 401 | Reuses the signed-in flow and CI job, and runs on the real Worker runtime | Plan (refine) |
| Upcoming boundary test | Relative `rls-check` steps (yesterday 23:59 vs today 00:01, Warsaw); no SQL helper | No schema addition; DST at the SQL level is not asserted | Plan (refine) |
| Test-first scope | Phases 1–3 via `/10x-tdd`; UI and go-live via `/10x-implement` | Only phases with an outcome assertable before the code exists | Plan (refine) |
| Rollout | Final manual go-live phase (hosted db push + deploy) | S-03 is done only when real users can post | Plan |

## Scope

**In scope:**
- the `events` table, RLS and tag check
- the `upcoming_events` view
- pure modules: tags, area, dates, validation, types
- `POST /api/events`
- the Leaflet map at `/` with pins and a popup
- the create flow
- Vitest unit tests
- `rls-check` and smoke extensions
- test-plan §6.2
- hosted push and deploy

**Out of scope:**
- event details and creator (S-04)
- joining (S-05)
- recommended pins (S-06)
- edit, cancel or delete (S-07)
- profile hobbies (S-02)
- a DB area check, a polygon or airport handling
- PostGIS or clustering
- a CSP
- generated DB types
- SQL-level fixed-date/DST boundary tests
- React component tests
- asserting Polish message wording

## Architecture / Approach

1. The SSR page `/` reads `upcoming_events` (RLS applies through the view) and passes the events to `EventMap` (`client:only="react"`).
2. `EventMap` renders the pins and drives the create flow through `useCreateEvent`.
3. `useCreateEvent` converts the typed time with `warsawLocalToIso`, then POSTs JSON to `/api/events`.
4. The API validates with `parseCreateEvent(input, now)` (zod, pure) and inserts through the user's Supabase session, with `author_id` filled by the DB.
5. Shared `src/lib/` modules hold the tags, the Włochy bounds and the date helpers. Each has a co-located Vitest file.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Events data foundation (test-first) | `rls-check` events steps first, then the migration, RLS and view | View missing `security_invoker` would bypass RLS |
| 2. Domain logic (test-first, Vitest) | tags, `isInsideArea`, `warsawLocalToIso`, `formatEventDate`, `parseCreateEvent`, types | DST/offset logic subtly wrong; expected values copied from the code |
| 3. Create-event API (test-first) | Smoke steps first, then `POST /api/events` and the service; test-plan §6.2 | Read-back mapping (lat/lng order, instant) drifts |
| 4. Map view | Full-height Leaflet map with pins and popups at `/` | Blank map (SSR or missing height), broken marker icons |
| 5. Create flow | Tap-to-pin and a bottom-sheet form; the pin appears | Sheet hidden under Leaflet's z-index; phone keyboard |
| 6. Go live | Hosted db push and deploy, checked on a phone | Hosted DB may lack F-01's migration; production touch |

**Prerequisites:** local Supabase (Docker), a phone for the manual checks, and hosted Supabase link and Wrangler auth for Phase 6.
**Estimated effort:** about 5–6 sessions across 6 phases.

## Open Risks & Assumptions

- Unit tests run in Node, while the app formats dates in workerd and the browser. A runtime ICU difference would only show in the smoke run or the manual checks.
- At the SQL level, the "upcoming" boundary is checked only relative to the current time, not on DST days (user decision).
- OSM tiles are best-effort with no SLA. The tile URL is in config so it can be swapped.
- A hosted `db push` may apply F-01's migration for the first time.

## Success Criteria (Summary)

- A neighbour posts an event from a phone on the live site, and it appears as a pin at the time they typed, Warsaw time, whatever the phone's zone.
- Another neighbour sees it until the end of that day, Warsaw time.
- CI proves the access rules, the time conversion, the area and tag validation, and the server-side rejection of bad input.
