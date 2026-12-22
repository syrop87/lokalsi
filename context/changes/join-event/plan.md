# Join an event (S-05) Implementation Plan

## Overview

A logged-in neighbour opens an event's details and taps **"Dołącz"**; they appear on the event's participant list, and the author, along with everyone else logged in, sees them there. They can tap **"Wypisz się"** to leave until the event starts. The author is on the list automatically and cannot leave. The map popup shows how many people are coming. This is roadmap S-05 (FR-008, FR-009, FR-010, US-01), the north-star slice on the path S-03 → S-04 → **S-05** → S-07. The change also closes test-plan Phase 3 (access and privacy: risks #2, #6, #7).

## Current State Analysis

- **No participation data exists.** The migrations hold `profiles`, `events` and the `security_invoker` views `events_with_author` and `upcoming_events` (`supabase/migrations/20261211140000_event_authors.sql:93-123`). The views join `profiles` only, never `auth.users`, so no email reaches a reader (`:91-92`).
- **Privileges are explicit.** Every migration revokes from `anon`/`authenticated` and grants back only what the policies allow, with column-level insert grants (`20261211130000_events_hardening.sql:15-20`; lessons.md "Set table privileges explicitly in every migration").
- **Event reads and writes** go through `src/lib/services/events.ts` (`EVENT_COLUMNS` at `:19`, `toEventDTO` at `:21`). `POST /api/events` (`src/pages/api/events.ts`) is the only API pattern: JSON in, `{ errors }`/`{ message }` out, the cause logged with `console.error`.
- **The details sheet** (`src/components/map/EventDetailsSheet.tsx`) shows title, date, a past-event note, tags, description, creator, and Share/Close buttons. It receives an `EventDTO` from the SSR list (`src/components/map/MapPage.astro:24`) or from `/wydarzenia/[id]` (`src/pages/wydarzenia/[id].astro`), which may be a past event. `EventMap` keeps `events` in state (`src/components/map/EventMap.tsx:36`), so a count can be patched locally.
- **Popup** content is `src/components/map/EventPopupContent.tsx`, which shows title, date, tags and creator.
- **Middleware** (`src/middleware.ts`) already answers anonymous `/api/*` with 401 and nameless users with 403, so the new route gets both for free. Public paths are an explicit allowlist (`:9-17`).
- **Test assets**: `scripts/rls-check.mjs` runs two-user REST steps via `step(...)`, with `CREATOR_VIEW_KEYS` exact-key checks (`:66`). `scripts/smoke.mjs` is a steps table with a single cookie jar (`:14`, `:116`) and `EVENT_DTO_KEYS` (`:13`). Vitest tests sit next to their modules. Test-plan §6.3 is still "TBD — see §3 Phase 3".
- **No self-description yet.** `profiles` has only `display_name`; S-02 adds the description, and the list shows names only until then (roadmap S-02 risk).

## Desired End State

On a phone, a user opens a neighbour's upcoming event. The sheet shows **"Uczestnicy (N)"** with the author first (marked "autor") and then the others in the order they joined, each by name (`"Sąsiad(ka)"` when there is no name), never by email. A **"Dołącz"** button adds them. While the request runs, the button is disabled and shows progress. On success the list re-renders from the server's answer, and the button becomes **"Wypisz się"**. A failure shows a Polish error line and keeps the previous state. The author sees the list and the note "Jesteś autorem", with no button. Once the event has started, or for a past event opened from a link, the list shows with no button and the note "Zapisy zamknięte". The popup shows the count with the correct Polish plural ("1 uczestnik", "3 uczestnicy", "5 uczestników"), and that count updates after joining or leaving without a reload.

Every rule holds in the database, not only in the UI. Nobody can add or remove another user, the author cannot leave, nobody joins or leaves after the start, and a duplicate join changes nothing. No payload any user sees contains an email. Every page and API route, current and future, answers anonymous requests with a redirect to sign-in or a 401, and the smoke sweep checks that automatically.

Verify with: `npm test`, `npm run lint`, `npx astro check`, `npm run build`, plus `rls-check` and `smoke` against local Supabase (CI runs all of them). Then run the Phase 3 two-account phone check on `lokalsi.pborys.workers.dev`.

### Key Discoveries:

- A `security definer` trigger owned by the migration role bypasses RLS, as `handle_new_user` does (`20261120130049_profiles_rls.sql:36-50`). So the author's row can be inserted even though authors don't satisfy the insert policy's "before start" rule for backfilled past events.
- `security_invoker` views keep table RLS in force (`20261211083417_events.sql:70`). A count subquery in `events_with_author` therefore needs `select` on the new table for `authenticated`.
- `upcoming_events` is `select *` from `events_with_author` (`20261211140000_event_authors.sql:114-118`). Adding a column means dropping and recreating **both** views, in dependency order, and re-applying their grants.
- RLS filters silently: a blocked `delete` returns 0 rows, not an error (test-plan §2 risk #2 "must challenge"). The service must re-read state rather than trust the write's result, and checks must assert on rows.
- The events table does not check that an event is in the future (`20261211130000_events_hardening.sql:9`), so `rls-check` can insert a past event directly to test the "after start" rule.

## What We're NOT Doing

- Self-description on the list (S-02 adds it; the list shows names only until then).
- Participant limit (FR-011, parked) and email notices (FR-012, parked).
- Cancellation, and how cancelled events look to joiners (S-07, test-plan Phase 5).
- A "joined" marker on pins, and any per-user flag in the map list (overlaps S-06).
- Optimistic updates; the UI always waits for the server's answer.
- Realtime updates. Another user's join shows up the next time the sheet opens or the page reloads.
- Joining or leaving after the event's start, including late arrivals to a running event.
- A profile page for participants, or links from names to profiles.
- React component tests, or asserting Polish wording (test-plan §7).

## Implementation Approach

The database is the source of truth. One migration adds `event_participants`, keyed on the (event, user) pair, with per-operation RLS that carries every rule: only yourself, only before the start, the author never leaves. A trigger makes the author a participant, and a backfill does the same for existing events. A names view joins `profiles` only, and the event views gain `participant_count`. Pure rules in `src/lib/participation.ts` (whether the user can change their participation, list order) give the API clear 404/409 answers and the UI its button state. The database stays the backstop. One route, `/api/events/[id]/participants`, has GET, POST and DELETE, and every method returns the fresh `ParticipationDTO`, so the client simply renders what the server says.

Phase 1 is test-first (`/10x-tdd`), like S-03 and S-04: `rls-check`, Vitest and smoke steps come before the code. Phase 2 is UI work (`/10x-implement`). Phase 3 adds the route sweep, closes test-plan Phase 3 and goes live.

## Critical Implementation Details

- **Hosted ordering:** run `supabase db push` before `wrangler deploy`. The new code selects `participant_count` and calls the new route. The old code keeps working against the new schema, because it selects named columns only.
- **Silent RLS on writes:** a join that duplicates an existing row fails with `23505`, which counts as success. A blocked insert fails with `42501` and a blocked delete affects 0 rows. The service checks the event first (exists, not started, author or not) to answer 404/409, then re-reads the list after every write. It never infers success from the write's response alone.
- **Count type:** cast the count to `int` in the view. PostgREST returns `bigint` as a string in some setups, which would break `participantCount: number`.

## Phase 1: Participation backend (test-first)

### Overview

Everything below the UI: the migration, the pure rules, the service, the API route, plus their `rls-check`, Vitest and smoke coverage. Write each check first and watch it fail before writing the code that makes it pass.

### Changes Required:

#### 1. Participants migration

**File**: `supabase/migrations/20261222090000_event_participants.sql`

**Intent**: Store who takes part in which event and enforce FR-008/FR-009 in the database. The author is a participant from the moment the event exists, nobody acts for anyone else, and nothing changes after the start. Expose names through a view that never touches `auth.users`, and give both event views a participant count.

**Contract**:
- Table `public.event_participants(event_id uuid not null references events(id) on delete cascade, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, joined_at timestamptz not null default now(), primary key (event_id, user_id))`, plus an index on `user_id`.
- RLS enabled. `select` to `authenticated` using `true`. `insert` to `authenticated` with check `user_id = auth.uid()` and the event exists with `starts_at > now()`. `delete` to `authenticated` using `user_id = auth.uid()` and the event exists with `author_id <> auth.uid()` and `starts_at > now()`. No update policy, and nothing for `anon`.
- Privileges: `revoke all … from anon, authenticated`, then `grant select, delete` and `grant insert (event_id)` to `authenticated`. `user_id` and `joined_at` always come from their defaults.
- Trigger `on_event_created`, `after insert on public.events`. It runs `public.handle_new_event()` (`security definer`, `set search_path = ''`), which inserts `(new.id, new.author_id)`.
- Backfill: insert `(id, author_id, created_at)` for every existing event, `on conflict do nothing` (idempotent).
- View `public.event_participants_with_name` (`security_invoker`): `event_id, user_id, joined_at, display_name, is_author` (`user_id = events.author_id`). It joins `profiles` with a left join and `events`, never `auth.users`.
- Drop `upcoming_events`, then `events_with_author`. Recreate `events_with_author` with its current columns plus `participant_count` (an `int` count subquery on `event_participants`). Recreate `upcoming_events` unchanged on top of it. Re-apply `revoke all` + `grant select` to `authenticated` on all three views.
- A header comment states the rules and a manual rollback, following the existing migrations.

#### 2. RLS checks (write first)

**File**: `scripts/rls-check.mjs`

**Intent**: Prove risk #2 for participation with two real users and an anonymous visitor, asserting on rows afterwards and never on status codes alone.

**Contract**: new steps, run after the existing events steps:
- A's new event already lists A as a participant.
- B joins A's future event, and the row exists with `user_id` = B.
- B joining again fails, and there is still exactly one B row.
- B cannot insert a row with `user_id` = A (the column is not insertable, or the check rejects it).
- A cannot delete B's row, and the row is still there afterwards.
- A, the author, cannot delete their own row, and it is still there.
- B leaves, and the row is gone.
- On a past event that A inserted directly (the database does not require a future date), B cannot join, and no B row exists afterwards.
- Leave after start: A inserts an event starting about 3 s from now, B joins it, the script waits until the start has passed, and then B's delete removes nothing (the row is still there).
- `event_participants_with_name` exposes exactly `PARTICIPANT_VIEW_KEYS` (`display_name, event_id, is_author, joined_at, user_id`) and no value that equals a test user's email.
- `CREATOR_VIEW_KEYS` gains `participant_count`, and A's event shows the expected count in both event views.
- An anonymous visitor sees no participants and cannot insert or delete any.

#### 3. Participation rules (write tests first)

**File**: `src/lib/participation.ts`, `src/lib/participation.test.ts`

**Intent**: Keep the decisions that are easy to get wrong in pure functions: what the viewer may do, the list order, the Polish count label. The API and the UI then share one answer.

**Contract**:
- `participationState(event: { authorId: string; startsAt: string }, viewerId: string, joined: boolean, now: Date): "author" | "closed" | "can-join" | "can-leave"`. `closed` means `startsAt <= now`, and it takes priority over every other state except `author`.
- `sortParticipants(list)`: author first, then by `joinedAt` ascending, then by `userId` as a stable tiebreak.
- `participantCountLabel(n)`: the Polish plural. 1 gives "1 uczestnik". A last digit of 2–4, except when the last two digits are 12–14, gives "N uczestnicy" (2, 3, 4, 22, 34). Everything else gives "N uczestników" (0, 5, 11, 12, 14, 21, 25). Take the expected strings from the grammar, not from the code.
- Tests use a fixed `now`, check the boundary (`startsAt` equal to `now` gives `closed`, and 1 s later gives `can-join`/`can-leave`), and include a tie in `joinedAt`.

#### 4. Types and service

**File**: `src/types.ts`, `src/lib/services/participants.ts`, `src/lib/services/events.ts`

**Intent**: One DTO for what a viewer sees about participation, and one service that reads and changes it, re-reading after every write.

**Contract**:
- `EventDTO` gains `participantCount: number`. `EVENT_COLUMNS` and `toEventDTO` map `participant_count`.
- `ParticipantDTO { userId: string; name: string | null; isAuthor: boolean; joinedAt: string }`. Never an email.
- `ParticipationDTO { participants: ParticipantDTO[]; joined: boolean; state: "author" | "closed" | "can-join" | "can-leave" }`.
- `getParticipation(supabase, eventId, viewerId, now)`, `joinEvent(...)` and `leaveEvent(...)` all return `ParticipationDTO`, or throw typed errors `EventNotFoundError` / `ParticipationClosedError` / `AuthorCannotLeaveError`. A join that hits `23505` counts as success. Every write ends by re-reading.

#### 5. API route

**File**: `src/pages/api/events/[id]/participants.ts`

**Intent**: The single HTTP surface for participation, following the `POST /api/events` conventions.

**Contract**:
- `export const prerender = false`. `GET`, `POST` (join) and `DELETE` (leave). The id is validated with `z.uuid()`, and a malformed id gets 404.
- 200 returns `ParticipationDTO`. 404 returns `{ message: "Nie znaleziono wydarzenia." }`. 409 returns `{ message }`, with "Zapisy na to wydarzenie są już zamknięte." or "Autor nie może wypisać się z własnego wydarzenia.". A missing Supabase client gets 503, and an unexpected error gets 500 "Nie udało się zapisać. Spróbuj ponownie.", with the cause sent to `console.error`.
- The viewer id is `context.locals.user.id`; the middleware guarantees a user and a name.

#### 6. Smoke steps (write first)

**File**: `scripts/smoke.mjs`

**Intent**: Prove the API behaviour end to end against the built app, including the north-star flow with a second account.

**Contract**:
- The cookie jar becomes per-user: `request`/`requestJson` take an optional jar, and the current behaviour stays the default.
- `EVENT_DTO_KEYS` gains `participantCount`, and a new `PARTICIPATION_KEYS` / `PARTICIPANT_KEYS` holds the exact key sets.
- Steps, using the smoke-created event:
  - The author's GET lists only them, with `isAuthor` set and state `author`.
  - The author's DELETE gets 409, and a following GET still lists them.
  - A second signed-up user ("Smoke Drugi") POSTs a join, gets 200, joined, state `can-leave`, and appears in the list.
  - A repeated POST gets 200 with exactly one entry for them.
  - The author's GET now shows both, with the author first.
  - The second user's DELETE gets 200, and they're no longer listed.
  - An unknown uuid and a malformed id both get 404.
  - Anonymous GET, POST and DELETE get 401.
  - No participation response body contains either test email (string search over the serialized body).

### Success Criteria:

#### Automated Verification:

- Migration applies cleanly on local Supabase: `npx supabase db reset`
- RLS check passes, including the new participant steps: `npm run rls-check` (local)
- Unit tests pass, including `participation.test.ts`: `npm test`
- Lint and type checks pass: `npm run lint` and `npx astro check`
- Production build succeeds: `npm run build`
- Smoke passes against the local preview, including the participation steps: `npm run smoke:local`

#### Manual Verification:

- Each new check was seen failing before its code existed (TDD red step noted in the commit or PR)
- `GET /api/events/<id>/participants` returns the author for an event created before this migration (backfill), checked in local Studio or with curl

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Sheet and popup UI

### Overview

Users see the list and join or leave from the details sheet, and the popup shows the count. All visuals use role tokens and existing `ui/` components (the CLAUDE.md UI rules, which `ui:scan` enforces).

### Changes Required:

#### 1. Participation hook

**File**: `src/components/hooks/useParticipants.ts`

**Intent**: Load the participation state when the sheet opens for an event, and run join/leave, waiting for the server before showing anything new.

**Contract**:
- `useParticipants(eventId: string | null)` returns `{ status: "idle" | "loading" | "ready" | "error"; data: ParticipationDTO | null; pending: boolean; actionError: string | null; join(): Promise<ParticipationDTO | null>; leave(): Promise<ParticipationDTO | null>; reload() }`.
- It fetches on `eventId` change and ignores a response for an event that's no longer open. On success it replaces `data` with the server's DTO. On failure it keeps the old `data` and sets a Polish `actionError` (409 → server message, 401 → "Sesja wygasła. Zaloguj się ponownie.", network error → the `useCreateEvent` message).

#### 2. Details sheet

**File**: `src/components/map/EventDetailsSheet.tsx`, `src/components/map/ParticipantList.tsx`

**Intent**: Show who is coming and the one action the viewer may take.

**Contract**:
- `ParticipantList` renders "Uczestnicy (N)" and one row per participant: `authorLabel(name)`, plus an "autor" badge for the author. It never renders an email.
- The sheet renders the list (loading line, or an error line with a retry button) between the description and the creator line. The footer gets a primary **"Dołącz"** / **"Wypisz się"** button for `can-join` / `can-leave`, disabled with a pending label while `pending`. For `author` it shows the note "Jesteś autorem" and for `closed` the note "Zapisy zamknięte", with no button in either case. `actionError` shows as a `role="status"` line. Share and Close stay.
- New prop `onParticipationChange?: (eventId: string, count: number) => void`, called after a successful join or leave.

#### 3. Popup count and local map state

**File**: `src/components/map/EventPopupContent.tsx`, `src/components/map/EventMap.tsx`

**Intent**: Show the number of people coming at a glance, and keep it right after the viewer's own join or leave.

**Contract**:
- The popup adds a line with `participantCountLabel(event.participantCount)` under the creator line.
- `EventMap` passes `onParticipationChange` to the sheet and updates `participantCount` of that event in `events` state.
- A newly created event starts with `participantCount: 1` (from the API read-back).

#### 4. Kitchen sink states

**File**: `src/pages/dev/ui.astro` (and `src/components/dev/` if a demo wrapper is needed)

**Intent**: Every new state can be checked by eye without real data, as CLAUDE.md requires when the map view gains a state.

**Contract**: static renders of `ParticipantList` (author only, several participants, a nameless participant) and of the sheet footer in each state: `can-join`, `can-leave`, `pending`, `author`, `closed`, the action error, and the loading and error states of the list.

### Success Criteria:

#### Automated Verification:

- Lint, the UI token scan and type checks pass: `npm run lint`, `npm run ui:scan` and `npx astro check`
- Unit tests pass: `npm test`
- Production build succeeds: `npm run build`
- Smoke still passes against the local preview: `npm run smoke:local`

#### Manual Verification:

- With two local accounts on a phone-width viewport, B opens A's event, taps "Dołącz", sees themselves listed after A, and the popup count goes from 1 to 2 without a reload
- A opens the same event and sees B on the list, with "Jesteś autorem" and no button
- B taps "Wypisz się" and disappears from the list; the count goes back to 1
- A past event opened via `/wydarzenia/<id>` shows the list with "Zapisy zamknięte" and no button
- With the network cut off (DevTools offline), tapping "Dołącz" shows the error line and the list stays unchanged
- All new states look right on `/dev/ui` in light and dark mode, with visible focus rings on the button

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Access sweep and go live

### Overview

Close test-plan Phase 3 with an automatic anonymous route sweep and the cookbook entry, then ship to hosted and check the north star with two real accounts.

### Changes Required:

#### 1. Anonymous route sweep

**File**: `scripts/smoke.mjs`

**Intent**: Prove risk #7 for every route, including ones added later, without a hand-kept list.

**Contract**:
- At startup, smoke walks `src/pages/` and turns each file into a request path: `[param]` becomes a fixed uuid, `index` becomes `/`, and both `.astro` and `.ts` count.
- Each path that isn't public (the same allowlist as `src/middleware.ts`: `/auth/*` and `/api/auth/{signin,signup,signout}`) is requested anonymously. Pages must answer 302 to `/auth/signin` and `/api/*` routes 401, for GET and for each HTTP method the route exports (detected with a regex on `export const (GET|POST|PUT|PATCH|DELETE)`).
- It fails if it finds zero routes, which guards against a broken walk, and it prints the swept count.
- This also covers `/api/profile/name` and the new participants route.

#### 2. Test plan closeout

**File**: `context/foundation/test-plan.md`

**Intent**: Record the access and privacy pattern so later slices (S-07 and others) reuse it.

**Contract**:
- §6.3 is filled in: the two-user "B cannot change A's row" pattern asserting on rows, the exact-key view and DTO checks plus the email string search, the per-user cookie jar in smoke, and the route sweep. Examples: `scripts/rls-check.mjs` and `scripts/smoke.mjs`.
- §3 Phase 3 gets Status `complete` and Change folder `context/changes/join-event/`.
- §5 notes that the route sweep and email-leak gate is now active.
- §6.6 gets a dated note.

#### 3. Go live

**File**: none (runbook steps)

**Intent**: Put S-05 on hosted in the safe order and prove the north star there.

**Contract**: `npx supabase db push` (hosted), then `npm run build` + `npx wrangler deploy` from `feat/join-event` after green CI (or from `main` after merge), then hosted `rls-check`, then deletion of the hosted `rls-check-*` users.

### Success Criteria:

#### Automated Verification:

- Smoke passes against the local preview, including the route sweep, which reports at least 8 swept routes: `npm run smoke:local`
- CI is green on the PR (lint, ui:scan, astro check, tests, build, smoke, rls-check)
- Hosted RLS check passes after `supabase db push`: `npm run rls-check` with hosted env

#### Manual Verification:

- On `lokalsi.pborys.workers.dev`, account B joins an event posted by account A on a phone; A sees B among the participants (north star)
- The popup count on hosted matches the list
- Hosted `rls-check-*` test users are deleted from the Supabase console
- Test-plan §3 Phase 3 reads `complete` and §6.3 is filled in

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- `participationState` at the start boundary (equal to `now` gives `closed`, +1 s is open), with `author` taking priority over `closed`
- `sortParticipants` puts the author first even when they joined later than others (backfill sets their `joinedAt` to the event's creation), with a `joinedAt` tie
- `participantCountLabel` for 0, 1, 2, 4, 5, 12, 14, 21, 22 and 25, with expected strings from Polish grammar

### Integration Tests:

- `rls-check`: two users plus anonymous on `event_participants` and its view, covering the insert, delete and duplicate rules, after-start, exact keys and no email
- `smoke`: the API with two signed-in users, idempotence, 404/409/401, exact DTO keys, the email string search, and the anonymous route sweep

### Manual Testing Steps:

1. Two accounts on two phones (or one phone and a desktop): B joins A's event, A sees B.
2. B leaves; the list and popup count update.
3. Open a past event's link: the list shows, with no button.
4. Offline join attempt: error line, no change.

## Performance Considerations

`participant_count` adds one indexed count per event to the map list query. That's negligible at ~100 users, but watch the free plan's 10 ms CPU limit (`context/foundation/infrastructure.md` risk register). The CPU cost is in the database, not the Worker. The list is fetched only when a sheet opens.

## Migration Notes

The backfill makes every existing event's author a participant, with `joined_at` set to the event's `created_at`. It is idempotent. The view drop and recreate happens in one migration, so `upcoming_events` is briefly gone only inside that transaction. Rollback is manual (header comment): drop the trigger and function, the three views, and the table, then recreate the two event views without `participant_count` along with their grants.

## References

- Roadmap item: `context/foundation/roadmap.md` S-05
- PRD: `context/foundation/prd.md` FR-008, FR-009, FR-010, US-01; NFR "no email visible to another user"
- Test plan: `context/foundation/test-plan.md` §2 risks #2, #6, #7; §3 Phase 3
- Lessons: `context/foundation/lessons.md` (explicit privileges)
- Prior slice: `context/archive/2026-12-11-event-details/plan.md` (view and grant pattern, smoke and rls-check structure)
- Patterns: `supabase/migrations/20261211140000_event_authors.sql`, `src/lib/services/events.ts`, `src/pages/api/events.ts`, `src/components/hooks/useCreateEvent.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Participation backend (test-first)

#### Automated

- [ ] 1.1 Migration applies cleanly on local Supabase
- [x] 1.2 RLS check passes, including the new participant steps — b94c343
- [x] 1.3 Unit tests pass, including participation.test.ts — b94c343
- [x] 1.4 Lint and type checks pass — b94c343
- [x] 1.5 Production build succeeds — b94c343
- [x] 1.6 Smoke passes against the local preview, including the participation steps — b94c343

#### Manual

- [x] 1.7 Each new check was seen failing before its code existed — b94c343
- [x] 1.8 Participants GET returns the author for a pre-migration event (backfill) — b94c343

### Phase 2: Sheet and popup UI

#### Automated

- [x] 2.1 Lint, the UI token scan and type checks pass — 3113526
- [x] 2.2 Unit tests pass — 3113526
- [x] 2.3 Production build succeeds — 3113526
- [x] 2.4 Smoke still passes against the local preview — 3113526

#### Manual

- [x] 2.5 B joins A's event on a phone viewport and the popup count goes from 1 to 2 without reload — 3113526
- [x] 2.6 A sees B on the list with "Jesteś autorem" and no button — 3113526
- [x] 2.7 B leaves and the list and count go back — 3113526
- [x] 2.8 A past event via link shows "Zapisy zamknięte" and no button — 3113526
- [x] 2.9 An offline join shows the error line and leaves the list unchanged — 3113526
- [x] 2.10 New states look right on /dev/ui in light and dark mode with visible focus — 478c0eb

### Phase 3: Access sweep and go live

#### Automated

- [x] 3.1 Smoke passes, including the route sweep, with at least 8 routes swept — bf56e9d
- [x] 3.2 CI is green on the PR — 478c0eb
- [x] 3.3 Hosted RLS check passes after supabase db push — 478c0eb

#### Manual

- [x] 3.4 North star on hosted: B joins A's event and A sees B — 478c0eb
- [x] 3.5 Hosted popup count matches the list — 478c0eb
- [x] 3.6 Hosted rls-check test users deleted — 478c0eb
- [x] 3.7 Test-plan Phase 3 is complete and §6.3 is filled in — bf56e9d
