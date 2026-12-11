# Event details with creator (S-04) Implementation Plan

## Overview

A logged-in neighbour taps a pin and sees who created the event. A "Szczegóły" button opens a bottom sheet with the full event at a shareable `/wydarzenia/<id>` link. To have a creator name to show at all, every user gets a name: it is asked at signup, and existing users are prompted once before they can use the site. Roadmap S-04 (FR-005, US-01), on the north-star path S-03 → **S-04** → S-05.

## Current State Analysis

- S-03 is live. `/` (`src/pages/index.astro`) reads `upcoming_events` at SSR and renders `EventMap` (`client:only="react"`). The popup shows only title, date and tags (`src/components/map/EventMap.tsx:121-140`).
- **No user has a name.** `profiles.display_name` is nullable and never written (`supabase/migrations/20261120130049_profiles_rls.sql:12`); the trigger inserts only `id` (`:42`); signup takes only email and password (`src/pages/api/auth/signup.ts:13`, `src/lib/auth-form.ts`). The PRD forbids showing an email to another user (prd.md:140, test-plan risk #6).
- **Some accounts have no profile row**: those created before F-01's trigger (roadmap S-02 risk).
- `events.author_id` references `auth.users`, not `profiles` (`20261211083417_events.sql:20`); `upcoming_events` is `select * from events` (`:70-73`), so there is no path from an event to a name yet.
- `authenticated` may update **every** profile column (`20261211130000_events_hardening.sql:20`), which conflicts with the lessons rule on column-level grants once users write their own name.
- There is no return-to after login: the middleware redirects anonymous page requests to a fixed `/auth/signin` (`src/middleware.ts:35`) and sign-in redirects to a fixed `/` (`src/pages/api/auth/signin.ts:25`).
- Test assets to extend: `scripts/rls-check.mjs` (two-user REST checks, signs up through GoTrue at `:22`), `scripts/smoke.mjs` (steps table with `location` prefix and `body` predicates, `:106`), co-located Vitest files that read migration SQL to keep constants in sync (`src/lib/tags.test.ts:10`).

## Desired End State

On a phone, a user taps a pin: the popup shows title, Polish date, tags and **"Utworzone przez: <imię>"**, plus a **"Szczegóły"** button. The button opens a bottom sheet with title, date, tags, the full description and the creator, and the address bar changes to `/wydarzenia/<id>`. A **"Udostępnij"** button in the sheet opens the phone's share sheet with that link (or copies it where sharing is not available). Closing the sheet, or pressing back, returns to `/`. Opening that link directly renders the map with the sheet already open. A past event opens with "To wydarzenie już się odbyło". An unknown or malformed id shows the map with "Nie znaleziono wydarzenia." (HTTP 404). A logged-out person who opens the link signs in and lands on the event.

Every new account enters "Imię" at signup. An existing account without a name is sent to `/profil/imie` on its next page request and cannot create events (`/api/*` answers 403) until it saves one. No payload any user sees contains another user's email.

Verify with: `npm test`, `npm run lint`, `npx astro check`, `npm run build`, `rls-check` and `smoke` against local Supabase (CI runs all of them), then the Phase 5 phone checks on `lokalsi.pborys.workers.dev`.

### Key Discoveries:

- GoTrue `signUp` accepts `options.data` (REST: `data`), stored in `auth.users.raw_user_meta_data`, which the `security definer` trigger can read (`20261120130049_profiles_rls.sql:36-50`).
- `security_invoker` views keep table RLS in force (`20261211083417_events.sql:70`); profiles are readable by every logged-in user (`20261120130049_profiles_rls.sql:21`), so a join exposes only what is selected.
- The shadcn `Sheet` with `side="bottom"` is already used inside `EventMap`'s isolated stacking context (`src/components/map/CreateEventSheet.tsx:40`, `EventMap.tsx:44`).
- Smoke `location` checks are prefix matches (`scripts/smoke.mjs:169`), so `/auth/signin?next=…` still satisfies existing `/auth/signin` expectations; keep `/` redirects without `next` anyway, so the plain case is unchanged.

## What We're NOT Doing

- Self-description, hobbies and a full profile page (S-02); `/profil/imie` holds only the name.
- Changing your name after setting it (beyond the one-time prompt).
- Joining, the participant list or a join button in the sheet (S-05).
- A database rule refusing events from authors without a name; the name gate plus a display fallback (`"Sąsiad(ka)"`) is enough (user decision).
- Carrying `next` through signup and email confirmation; return-to works for sign-in only.
- Adding pins for past events, or centring the map on a past event beyond the initial view.
- Open Graph or link-preview meta tags for shared links.
- Opening test-plan Phase 3 as a whole: no §6.3 cookbook, no full route sweep, and Phase 3 status stays `not started`. Only slice-scoped privacy checks are added.
- React component tests, or asserting Polish wording (test-plan §7).

## Implementation Approach

The database first: one migration gives profiles a validated name (filled by the trigger from signup metadata, a column-level update grant, a backfill of missing rows) and adds a `security_invoker` view `events_with_author`, events plus `author_name` from profiles, never `auth.users`. `upcoming_events` is rebuilt on top of it, so the map list and the details share one source.

Pure, unit-tested rules in `src/lib/` carry the logic that is easy to get wrong: name validation, the open-redirect guard, "past in Warsaw" and the name-gate decision. The middleware and the pages only wire them up. Phases 1–2 are test-first (`/10x-tdd`), like S-03 Phases 1–3. Phases 3–4 are UI and flow work with smoke extensions (`/10x-implement`). Phase 5 is the manual go-live.

## Critical Implementation Details

- **Ordering on hosted:** `supabase db push` must land before `wrangler deploy`. The new code selects `author_name` and reads `events_with_author`. The old code keeps working against the new schema, because its column list is unchanged.
- **Name rule must match in three places:** `parseDisplayName` (zod), the `profiles` check constraint and the trigger's sanitising. The trigger sets an invalid name to `null` and never raises an error, because a failing trigger would block signup. A Vitest test reads the max length from the migration SQL, following the `tags.test.ts` pattern.
- **Name gate fails open:** if the profile lookup in middleware errors, log it and let the request through, so a database outage cannot lock everyone out. The UI fallback covers the missing name.
- **Open redirect:** reject `next` values containing whitespace or control characters. Browsers strip tabs and newlines, so `/\t/evil.com` becomes `//evil.com`.

## Phase 1: Names and creators in the database (test-first)

### Overview

Write the `rls-check` steps first (they fail), then the migration that makes them pass.

### Changes Required:

#### 1. RLS check steps

**File**: `scripts/rls-check.mjs`

**Intent**: Prove that the name and the creator join are readable only by logged-in users, expose no email and cannot be abused through the REST API.

**Contract**: `signUp(label, displayName?)` sends `data: { display_name }` when given. New steps:
- A user who signs up with a name gets `profiles.display_name` equal to the trimmed name. A name that is invalid at signup (`"a@b.pl"`, 41 characters, blank) leaves `null`, and signup still succeeds.
- User B reads A's event from `events_with_author` and from `upcoming_events` with `author_name` equal to A's name.
- Rows from both views have exactly the expected key set (event columns + `author_name`), and their JSON contains neither user's email.
- A can set a valid `display_name` on their own row. A setting it to a value with `@`, blank or over 40 characters is rejected, and the row is unchanged afterwards.
- A cannot update any other profile column (e.g. `created_at`): the request is rejected and the row is unchanged.
- An anonymous request reads nothing from `events_with_author`.

Existing steps stay green (the `"A renamed"` update is a valid name).

#### 2. Migration

**File**: `supabase/migrations/20261211140000_event_authors.sql`

**Intent**: Give profiles a validated name from signup, close the all-columns update grant, backfill missing profile rows, and add the creator join for events.

**Contract**:
- `profiles_display_name_check`: `display_name is null or (char_length(btrim(display_name)) between 1 and 40 and display_name = btrim(display_name) and position('@' in display_name) = 0)`.
- `handle_new_user()` replaced: inserts `(id, display_name)`, where `display_name` is the trimmed `raw_user_meta_data->>'display_name'` if it passes the same rule, else `null`.
- Backfill: `insert into public.profiles (id) select id from auth.users on conflict (id) do nothing`.
- `events_with_author` (`security_invoker = true`): every `events` column, then `profiles.display_name as author_name`, via a left join on `author_id`.
- `upcoming_events` dropped and recreated as a `select` from `events_with_author` with the unchanged Warsaw-midnight condition.
- Grants, following the lessons rule: `revoke all` on `profiles`, `events_with_author` and `upcoming_events` from `anon` and `authenticated`, then `grant select, update (display_name) on profiles`, `grant select on events_with_author` and `grant select on upcoming_events` to `authenticated`.
- Header comment with the rules and a manual rollback, as in the earlier migrations.

### Success Criteria:

#### Automated Verification:

- New `rls-check` steps fail before the migration exists (red run recorded)
- Migration applies cleanly on local Supabase: `npx supabase db reset`
  - Note (2026-12-11, user decision): satisfied without wiping local data. It was applied with `supabase migration up --local` on the existing data, and CI's fresh Supabase applied every migration from scratch (PR #5 run 48782876634).
- `rls-check` passes against local Supabase, old and new steps
- CI passes (lint, astro check, tests, build, rls-check, smoke)

#### Manual Verification:

- In local Studio, `events_with_author` and `upcoming_events` show `author_name` and no email column; every `auth.users` row has a `profiles` row

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Pure rules (test-first, Vitest)

### Overview

Vitest tables first, then the pure modules. None of them import `astro:*` (test-plan §6.1).

### Changes Required:

#### 1. Display name

**File**: `src/lib/display-name.ts` (+ `display-name.test.ts`)

**Intent**: One validation rule for the name, shared by signup, the name page and (by test) the migration.

**Contract**: `DISPLAY_NAME_MAX = 40`; `parseDisplayName(input: unknown): { ok: true; name: string } | { ok: false; error: string }`. Trims; rejects non-strings, blank values, over 40 characters, or any `@` (Polish error). Tests: `"  Ania  "` → `"Ania"`, 40 vs 41 characters, `"ania@x.pl"`, `""`, `"   "`, `null`. A migration sync test reads the `40` from `*_event_authors.sql`.

#### 2. Safe next path

**File**: `src/lib/redirect.ts` (+ `redirect.test.ts`)

**Intent**: Guard the `next` parameter against open redirects.

**Contract**: `safeNextPath(raw: unknown): string`. Returns `raw` only if it is a string up to 512 characters that starts with `/`, does not start with `//` or `/\`, contains no `\`, whitespace or control characters, and does not start with `/api/` or `/auth/`. Otherwise it returns `"/"`. Tests: `/wydarzenia/<uuid>` and `/?a=b` are kept; `//evil.com`, `/\evil.com`, `/\t/evil.com`, `https://evil.com`, `javascript:alert(1)`, `/api/events`, `/auth/signin`, `""`, `null` and a 513-character path all return `/`.

#### 3. Past event

**File**: `src/lib/dates.ts` (+ `dates.test.ts`)

**Intent**: Define "past" exactly as the complement of `upcoming_events`: starts before today's 00:00 in Warsaw.

**Contract**: `isPastEvent(startsAtIso: string, now: Date): boolean`. Expected values are taken from the calendar, not computed with the code under test:
- winter, now `2026-12-11T10:00Z`: `2026-12-10T22:59Z` is past, `2026-12-10T23:00Z` is not;
- summer, now `2026-07-01T10:00Z`: `2026-06-30T21:59Z` is past, `2026-06-30T22:00Z` is not;
- now `2026-12-10T23:30Z` (00:30 on 11 Dec in Warsaw, still 10 Dec in UTC): `2026-12-10T22:00Z` is past.

#### 4. Name-gate and login-return decisions

**File**: `src/lib/access.ts` (+ `access.test.ts`)

**Intent**: Keep the middleware's routing decisions pure and tested.

**Contract**:
- `signinRedirect(pathname: string, search: string): string` returns `/auth/signin` for `/`, otherwise `/auth/signin?next=<encoded path+search>`.
- `nameGate({ pathname, search, hasName }): { kind: "allow" } | { kind: "redirect"; location: string } | { kind: "forbidden" }`:
  - `allow` when `hasName`, or when the path is exempt (`/profil/imie`, `/api/profile/name`, `/api/auth/*`, `/auth/*`, `/_astro/*`, `/favicon.png`);
  - `forbidden` for other `/api/*`;
  - otherwise `redirect` to `/profil/imie`, with `next` encoded unless the path is `/`.

### Success Criteria:

#### Automated Verification:

- New Vitest cases fail before the modules exist (red run recorded)
- Unit tests pass: `npm test`
- Lint and types pass: `npm run lint` and `npx astro check`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Name and return-to flow

### Overview

Wire the name into signup, the once-only prompt, the name gate (pages and API) and sign-in's return to `next`.

### Changes Required:

#### 1. Signup with a name

**Files**: `src/lib/auth-form.ts` (+ test), `src/components/auth/SignUpForm.tsx`, `src/pages/api/auth/signup.ts`

**Intent**: A required "Imię" field, validated on the client and the server, stored through signup metadata.

**Contract**: `readSignUp(request): Promise<{ email; password; displayName } | null>`, built on `readCredentials` + `parseDisplayName`. Signup calls `supabase.auth.signUp({ email, password, options: { data: { display_name } } })`. An invalid name redirects back with `?error=` (Polish). Unit tests cover a missing or invalid name.

#### 2. Name page and API

**Files**: `src/pages/profil/imie.astro`, `src/components/profile/DisplayNameForm.tsx`, `src/pages/api/profile/name.ts`, `src/lib/services/profiles.ts`

**Intent**: Users without a name enter it once, then continue to where they were going.

**Contract**:
- `POST /api/profile/name` (form POST; `prerender = false`) takes fields `display_name` and `next`. Validates with `parseDisplayName`, then `updateDisplayName(supabase, userId, name)`, which updates the own row and errors when 0 rows changed.
- On success: 302 to `safeNextPath(next)`. On invalid input: 302 to `/profil/imie?error=…&next=…`.
- The page shows "Jak masz na imię?" and explains that neighbours will see it. A user who already has a name is redirected to `safeNextPath(next)`.

#### 3. Middleware: login return and name gate

**File**: `src/middleware.ts`

**Intent**: Remember where an anonymous visitor was going, and keep nameless users out of the site and the API until they set a name.

**Contract**: anonymous page requests redirect to `signinRedirect(pathname, search)`. For logged-in users on non-public paths: read their own `display_name`, apply `nameGate`, and return a 302 (`redirect`) or a 403 JSON `{ message: "Uzupełnij imię, aby kontynuować." }` (`forbidden`). On a lookup error, log and allow. Expose the result as `context.locals.displayName` (`src/env.d.ts`). A signed-in user on `/auth/signin?next=X` redirects to `safeNextPath(X)`.

#### 4. Sign-in returns to `next`

**Files**: `src/pages/auth/signin.astro`, `src/components/auth/SignInForm.tsx`, `src/pages/api/auth/signin.ts`

**Intent**: Bring a user who opened a shared link back to it after signing in.

**Contract**: the page passes `next` from its URL to the form as a hidden field. The API redirects to `safeNextPath(next)` on success and keeps `next` in the error redirect.

#### 5. Smoke steps

**File**: `scripts/smoke.mjs`

**Intent**: Prove the new flow on the real Worker runtime.

**Contract**:
- Signup sends `display_name` (a fixed smoke name); signup without a name is rejected (302 with `error`).
- Anonymous `GET /wydarzenia/<uuid>` → 302 to `/auth/signin?next=%2Fwydarzenia%2F<uuid>`.
- Sign-in with `next=/wydarzenia/<uuid>` → 302 to that path; sign-in with `next=//evil.example` → 302 to `/`.
- `GET /profil/imie` for the named smoke user → 302 away from it.

### Success Criteria:

#### Automated Verification:

- Unit tests pass: `npm test`
- Lint, types and build pass: `npm run lint`, `npx astro check` and `npm run build`
- Smoke passes against local Supabase: `npm run smoke:local`, including the new steps
- `rls-check` still passes

#### Manual Verification:

- Signing up locally requires a name, and the name appears in Studio `profiles`
- A local account with `display_name` cleared in Studio is sent to `/profil/imie` on any page; after saving, it lands on the page it asked for
- Opening `/wydarzenia/<some-id>` while logged out, then signing in, lands back on that path

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: Event details and shareable link

### Overview

The creator in the popup, a "Szczegóły" sheet, the `/wydarzenia/[id]` page with past and not-found handling, and URL sync.

### Changes Required:

#### 1. Event data with the author

**Files**: `src/types.ts`, `src/lib/services/events.ts`

**Intent**: Every event the UI receives carries the creator's name and nothing else about them.

**Contract**:
- `EventDTO.authorName: string | null`.
- `EVENT_COLUMNS` adds `author_name`; `listUpcomingEvents` is unchanged otherwise.
- New `getEventById(supabase, id): Promise<EventDTO | null>` reads `events_with_author` (any date).
- `createEvent` inserts, then returns `getEventById` of the new id, so the API response includes `authorName`.

#### 2. Shared map page

**Files**: `src/components/map/MapPage.astro`, `src/pages/index.astro`, `src/pages/wydarzenia/[id].astro`

**Intent**: One server component renders the header, the load notice and `EventMap` for both routes.

**Contract**:
- `MapPage` takes the props `initialOpenEvent?: EventDTO` and `notice?: string`, and loads the upcoming list itself.
- `[id].astro` checks the id with `z.string().uuid()` and calls `getEventById`. When the id is invalid or not found, it sets `Astro.response.status = 404` and passes `notice: "Nie znaleziono wydarzenia."`.
- The page title is the event title, or `Lokalsi`.

#### 3. Popup, details sheet and URL sync

**Files**: `src/components/map/EventMap.tsx`, `src/components/map/EventDetailsSheet.tsx`, `src/components/hooks/useEventDetails.ts`

**Intent**: Tap pin → popup with the creator → "Szczegóły" → bottom sheet, with an address the user can share.

**Contract**:
- The popup adds "Utworzone przez: {authorName ?? "Sąsiad(ka)"}" and a "Szczegóły" button.
- `EventDetailsSheet` (`side="bottom"`, inside the existing isolated container) shows title, `formatEventDate`, tags, description (line breaks kept), creator (same "Sąsiad(ka)" fallback), and "To wydarzenie już się odbyło" when `isPastEvent(startsAt, new Date())`.
- `useEventDetails(events, initialOpenEvent)` returns `{ openEvent, open(event), close() }`:
  - `open` calls `pushState` to `/wydarzenia/<id>`;
  - `close` calls `history.back()` if the sheet was pushed by the app, else `replaceState` to `/`;
  - a `popstate` listener syncs the sheet with the path;
  - an `initialOpenEvent` opens on mount without a push.
- The map centres on `initialOpenEvent` when given.

#### 4. Smoke steps

**File**: `scripts/smoke.mjs`

**Intent**: Prove the details route and the shape of the event payload.

**Contract**:
- `POST /api/events` returns `authorName` equal to the smoke name, and the response keys are exactly the `EventDTO` keys.
- `GET /wydarzenia/<created id>` → 200, and the HTML contains the title and the smoke name.
- `GET /wydarzenia/<random uuid>` → 404 and `GET /wydarzenia/not-a-uuid` → 404.

### Success Criteria:

#### Automated Verification:

- Unit tests pass: `npm test`
- Lint, types and build pass: `npm run lint`, `npx astro check` and `npm run build`
- Smoke passes against local Supabase: `npm run smoke:local`, including the new steps
- `rls-check` still passes

#### Manual Verification:

- On a phone-sized viewport, the pin popup shows the creator, and "Szczegóły" opens the sheet with the full description, above the map
- The address bar shows `/wydarzenia/<id>` while the sheet is open; back and close both return to `/` with the map intact
- Pasting the link in a new tab opens the map with the sheet open; a past event shows the "już się odbyło" note; an unknown id shows the notice
- A just-created event shows the author's own name in its popup

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 5: Go live

### Overview

Apply the migration to hosted, deploy, and check the real flow on a phone.

### Changes Required:

#### 1. Hosted rollout

**Intent**: S-04 is done only when real users see creators and can share links.

**Contract**: run `npx supabase db push` (hosted) **before** `npx wrangler deploy` from `main` after the merge. No code changes.

### Success Criteria:

#### Manual Verification:

- `supabase db push` applies `20261211140000_event_authors.sql` on hosted without errors
- Hosted SQL check: no `auth.users` row lacks a `profiles` row
- Deploy from `main` succeeds, and the live site loads
- On a phone: an existing account is sent to `/profil/imie`; after saving a name, it returns to the map, and its events show that name
- On a phone: a pin shows the creator, "Szczegóły" opens the sheet, and a copied `/wydarzenia/<id>` link opened logged out leads through sign-in back to the event

**Implementation Note**: After completing this phase, pause for manual confirmation before closing the change.

---

## Phase 6: Share button

### Overview

Added after go-live (user decision, 2026-12-11): users do not discover that the address bar holds a shareable link, and mobile browsers often hide it. A "Udostępnij" button in the details sheet makes sharing explicit. It stays inside S-04; link-preview (Open Graph) tags remain out of scope.

### Changes Required:

#### 1. Share rules

**File**: `src/lib/share.ts` (+ `share.test.ts`)

**Intent**: One definition of an event's link, and a pure choice of how to share it.

**Contract**:
- `eventPath(id: string): string` returns `/wydarzenia/<encoded id>`; `eventShareUrl(origin: string, id: string): string` returns the absolute URL. `useEventDetails` uses `eventPath`.
- `pickShareMethod(nav): "native" | "clipboard" | "none"`: `native` when `nav.share` is a function, else `clipboard` when `nav.clipboard?.writeText` is a function, else `none`.
- Tests: the path and URL for a UUID; each branch of `pickShareMethod` with stub navigators.

#### 2. Share hook and button

**Files**: `src/components/hooks/useShareLink.ts`, `src/components/map/EventDetailsSheet.tsx`

**Intent**: One tap shares the canonical link; the user always gets feedback.

**Contract**:
- `useShareLink()` returns `{ status, share(event) }`, `status: "idle" | "copied" | "failed"`.
- `native` → `navigator.share({ title, text: "<title> – <date>", url })`; a cancel (`AbortError`) stays `idle`, any other error falls back to the clipboard.
- `clipboard` → `writeText(url)` then `copied`; failure or `none` → `failed`. `copied`/`failed` reset to `idle` after about 3 s.
- The sheet's footer shows "Udostępnij" next to "Zamknij". `copied` shows "Skopiowano link"; `failed` shows a status line with the URL as selectable text.
- The URL is built from the event id and `window.location.origin`, never read from the address bar.

#### 3. Rollout

**Intent**: Ship it the same way as Phase 5.

**Contract**: PR to `main`, CI green, then `npx wrangler deploy` from `main`. No migration.

### Success Criteria:

#### Automated Verification:

- Unit tests pass: `npm test`
- Lint, types and build pass: `npm run lint`, `npx astro check` and `npm run build`
- Smoke passes against local Supabase: `npm run smoke:local`

#### Manual Verification:

- On a phone (live site), "Udostępnij" opens the system share sheet with the event's `/wydarzenia/<id>` link, and the shared link opens the event for another account
- On a desktop browser, "Udostępnij" copies the link and shows "Skopiowano link"

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- `parseDisplayName` boundaries and the sync of the max length with the migration
- `safeNextPath`: accepted paths and open-redirect attacks, including tab and backslash tricks
- `eventPath` / `eventShareUrl` and `pickShareMethod` branches
- `isPastEvent`: winter, summer and the "already tomorrow in Warsaw, still today in UTC" case, with calendar-derived values
- `signinRedirect` and `nameGate`: every branch (exempt paths, API → forbidden, `/` without `next`)
- `readSignUp`: a missing or invalid name

### Integration Tests:

- `rls-check`: the name set from signup metadata, invalid metadata → `null`, the cross-user read of `author_name` through both views, the exact key set with no email, the name check, the column-level update grant, anonymous access denied
- `smoke`: signup with a name, return-to after sign-in, the open-redirect fallback, `authorName` in the create response, the details page 200, the 404s

### Manual Testing Steps:

1. Sign up a new local account: the name is required and shows on your own new event's pin.
2. Clear a name in Studio: the next page load goes to `/profil/imie`, and `POST /api/events` answers 403 until a name is saved.
3. Open a pin → "Szczegóły" → copy the URL → open it in a private window → sign in → the sheet is open on that event.
4. Open a past event's link: it shows the "już się odbyło" note and adds no pin.

## Performance Considerations

The name gate adds one primary-key `profiles` lookup per signed-in, non-public request. That is negligible for about 100 users. The views add one left join on a primary key.

## Migration Notes

- The backfill is idempotent (`on conflict do nothing`); hosted users from before F-01 get a profile row with a `null` name and are prompted at their next login.
- `upcoming_events` is dropped and recreated in the same migration and re-granted, so no deploy window exists in which it is missing (`db push` runs in one transaction per file).
- Rollback steps go in the migration header: restore the previous `handle_new_user`, recreate `upcoming_events` from `events`, drop `events_with_author` and the check, and re-grant `update` on `profiles`.

## References

- Roadmap item: `context/foundation/roadmap.md` (S-04)
- PRD: `context/foundation/prd.md` (FR-005, US-01, NFR on email visibility)
- Test plan: `context/foundation/test-plan.md` (risks #1, #6, #7; §6.1)
- Lessons: `context/foundation/lessons.md` ("Set table privileges explicitly in every migration")
- Previous slice: `context/archive/2026-12-04-post-event-on-map/plan.md`
- Patterns: `src/lib/tags.test.ts:10` (migration sync), `scripts/rls-check.mjs:22` (signup), `scripts/smoke.mjs:106` (steps), `src/components/map/CreateEventSheet.tsx:40` (bottom sheet)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Names and creators in the database (test-first)

#### Automated

- [x] 1.1 New `rls-check` steps fail before the migration exists (red run recorded) — 9a8567f
- [x] 1.2 Migration applies cleanly on local Supabase: `npx supabase db reset` — 9a8567f
- [x] 1.3 `rls-check` passes against local Supabase, old and new steps — 9a8567f
- [x] 1.4 CI passes (lint, astro check, tests, build, rls-check, smoke) — 9a8567f

#### Manual

- [x] 1.5 In local Studio, `events_with_author` and `upcoming_events` show `author_name` and no email column; every `auth.users` row has a `profiles` row — 9a8567f

### Phase 2: Pure rules (test-first, Vitest)

#### Automated

- [x] 2.1 New Vitest cases fail before the modules exist (red run recorded) — 6cc0615
- [x] 2.2 Unit tests pass: `npm test` — 6cc0615
- [x] 2.3 Lint and types pass: `npm run lint` and `npx astro check` — 6cc0615

### Phase 3: Name and return-to flow

#### Automated

- [x] 3.1 Unit tests pass: `npm test` — c189b5b
- [x] 3.2 Lint, types and build pass: `npm run lint`, `npx astro check` and `npm run build` — c189b5b
- [x] 3.3 Smoke passes against local Supabase: `npm run smoke:local`, including the new steps — c189b5b
- [x] 3.4 `rls-check` still passes — c189b5b

#### Manual

- [x] 3.5 Signing up locally requires a name, and the name appears in Studio `profiles` — c189b5b
- [x] 3.6 A local account with `display_name` cleared in Studio is sent to `/profil/imie` on any page; after saving, it lands on the page it asked for — c189b5b
- [x] 3.7 Opening `/wydarzenia/<some-id>` while logged out, then signing in, lands back on that path — c189b5b

### Phase 4: Event details and shareable link

#### Automated

- [x] 4.1 Unit tests pass: `npm test` — 4e1a2e7
- [x] 4.2 Lint, types and build pass: `npm run lint`, `npx astro check` and `npm run build` — 4e1a2e7
- [x] 4.3 Smoke passes against local Supabase: `npm run smoke:local`, including the new steps — 4e1a2e7
- [x] 4.4 `rls-check` still passes — 4e1a2e7

#### Manual

- [x] 4.5 On a phone-sized viewport, the pin popup shows the creator, and "Szczegóły" opens the sheet with the full description, above the map — 4e1a2e7
- [x] 4.6 The address bar shows `/wydarzenia/<id>` while the sheet is open; back and close both return to `/` with the map intact — 4e1a2e7
- [x] 4.7 Pasting the link in a new tab opens the map with the sheet open; a past event shows the "już się odbyło" note; an unknown id shows the notice — 4e1a2e7
- [x] 4.8 A just-created event shows the author's own name in its popup — 4e1a2e7

### Phase 5: Go live

#### Manual

- [x] 5.1 `supabase db push` applies `20261211140000_event_authors.sql` on hosted without errors — 9bdf56d
- [x] 5.2 Hosted SQL check: no `auth.users` row lacks a `profiles` row — 9bdf56d
- [x] 5.3 Deploy from `main` succeeds, and the live site loads — 9bdf56d
- [ ] 5.4 On a phone: an existing account is sent to `/profil/imie`; after saving a name, it returns to the map, and its events show that name
- [ ] 5.5 On a phone: a pin shows the creator, "Szczegóły" opens the sheet, and a copied `/wydarzenia/<id>` link opened logged out leads through sign-in back to the event

### Phase 6: Share button

#### Automated

- [x] 6.1 Unit tests pass: `npm test` — 9bdf56d
- [x] 6.2 Lint, types and build pass: `npm run lint`, `npx astro check` and `npm run build` — 9bdf56d
- [x] 6.3 Smoke passes against local Supabase: `npm run smoke:local` — 9bdf56d

#### Manual

- [ ] 6.4 On a phone (live site), "Udostępnij" opens the system share sheet with the event's `/wydarzenia/<id>` link, and the shared link opens the event for another account
- [x] 6.5 On a desktop browser, "Udostępnij" copies the link and shows "Skopiowano link" — 9bdf56d
