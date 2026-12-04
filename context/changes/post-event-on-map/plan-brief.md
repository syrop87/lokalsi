# Post an event with a map pin (S-03) — Plan Brief

> Full plan: `context/changes/post-event-on-map/plan.md`
> Research: `context/changes/post-event-on-map/research.md`
>
> **Status: incomplete by user decision.** A unit-test phase will be added once the user has scoped the tests.

## What & Why

A logged-in neighbour can drop a pin on a map of Warszawa–Włochy and post a dated hobby event with tags. Everyone logged in sees upcoming events as pins. This is the first slice of the north-star path (S-03 → S-04 → S-05). Without events on a map, there is nothing to join.

## Starting Point

`/` is a placeholder card. The login wall (S-01) and the profiles RLS pattern (F-01) exist. There is no events table, no map library, no `src/types.ts`, and `zod` is not yet a direct dependency.

## Desired End State

On a phone, a user opens `/` and sees a full-height Włochy map (OSM tiles) with pins for every event whose Warsaw date is today or later. Tapping a pin shows the title, a Polish date and the tags. "Dodaj wydarzenie" → tap the map → fill a bottom-sheet form → the pin appears straight away. Only authors create events as themselves, and nobody can edit or delete them yet. The change is live on `lokalsi.pborys.workers.dev`.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Area | Warszawa–Włochy rectangle; the airport is ignored | Walkable density (≈11 events within 1 km vs <1 for all of Warsaw) | Research |
| Tags | 15 Polish hobby tags + `inne` (events only) | User-chosen list, shared with S-02 and S-06 | Research |
| Map | Leaflet 1.9.4 + react-leaflet 5.0.0, OSM tiles, pinned | Free, no key, simplest, Polish labels | Research + Plan |
| "Upcoming" | Visible until the end of its day, Warsaw time | Ongoing meetups stay findable | Plan |
| Upcoming logic | DB view `upcoming_events` (security_invoker) | One definition, provable in CI | Plan |
| Create UX | Tap button → tap map → bottom sheet form | One screen; the user sees where the pin lands | Plan |
| Pin tap | Popup: title, date, tags | S-03 can be checked by hand; S-04 extends it | Plan |
| Tag storage | `text[]` of slugs + DB check; labels in `src/lib/tags.ts` | One column; S-06 matching is a simple array overlap | Plan |
| Area check | API (zod) only, shared constant | Simple; the area is defined once | Plan |
| Writes | `POST /api/events` with zod; the key stays server-only | Matches the existing API pattern and `CLAUDE.md` | Plan |
| Testing | `rls-check` + smoke + manual; **unit tests open** | User will scope the unit tests separately | Plan |
| Rollout | Final manual go-live phase (hosted db push + deploy) | S-03 is done only when real users can post | Plan |

## Scope

**In scope:**
- the `events` table, RLS and tag check
- the `upcoming_events` view
- constants and types
- `POST /api/events`
- the Leaflet map at `/` with pins and a popup
- the create flow
- `rls-check` and smoke extensions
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

## Architecture / Approach

1. The SSR page `/` reads `upcoming_events` (RLS applies through the view) and passes the events to `EventMap` (`client:only="react"`).
2. `EventMap` renders the pins and drives the create flow through `useCreateEvent`.
3. `useCreateEvent` POSTs JSON to `/api/events`.
4. The API validates with `parseCreateEvent` (zod, a pure module) and inserts through the user's Supabase session, with `author_id` filled by the DB.
5. The tag list and Włochy bounds live in `src/lib/` and are shared by the map, the form and the API.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Events data foundation | Migration, RLS, view, constants, types, `rls-check` | View missing `security_invoker` would bypass RLS |
| 2. Create-event API | `POST /api/events` with Polish validation errors | Time zone handling of `startsAt` |
| 3. Map view | Full-height Leaflet map with pins and popups at `/` | Blank map (SSR or missing height), broken marker icons |
| 4. Create flow | Tap-to-pin and a bottom-sheet form; the pin appears | Sheet hidden under Leaflet's z-index; phone keyboard |
| 5. Go live | Hosted db push and deploy, checked on a phone | Hosted DB may lack F-01's migration; production touch |

**Prerequisites:** local Supabase (Docker), a phone for the manual checks, and hosted Supabase link and Wrangler auth for Phase 5.
**Estimated effort:** about 4–5 sessions across 5 phases, plus the unit-test phase once scoped.

## Open Risks & Assumptions

- **Unit-test scope is open.** The plan is incomplete until the user adds that phase.
- The browser's time zone is assumed to be Poland when converting the `datetime-local` value.
- OSM tiles are best-effort with no SLA. The tile URL is in config so it can be swapped.
- A hosted `db push` may apply F-01's migration for the first time.

## Success Criteria (Summary)

- A neighbour posts an event from a phone on the live site, and it appears as a pin.
- Another neighbour sees it until the end of that day, Warsaw time.
- The events access rules are proven in CI by `rls-check`.
