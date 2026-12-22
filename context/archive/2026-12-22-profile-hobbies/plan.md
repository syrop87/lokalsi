# Profile and Hobbies Implementation Plan

## Overview

Roadmap slice S-02 (FR-003, FR-013). Each user gets a profile with an editable name, a short self-description and hobbies from the fixed tag list. Neighbours open it from the names on an event's participant list. The hobbies stored here are the input for S-06 (recommended pins).

## Current State Analysis

- `public.profiles` holds `id`, `display_name` and `created_at`. Every logged-in user can read every row; users can update only `display_name` on their own row (`supabase/migrations/20261211140000_event_authors.sql`).
- Every account already has a profile row: the same migration backfilled them and a trigger covers new sign-ups. The roadmap note asking for a backfill is outdated.
- `/profil/imie` sets the name once. The middleware sends users who already have a name away from it (`src/middleware.ts`).
- The map header shows the email and "Wyloguj" only (`src/components/map/MapPage.astro`).
- `ParticipantList` shows names without links. `ParticipantDTO` already carries `userId`, so linking needs no API or view change.
- Sign-up redirects to the public page `/auth/confirm-email`, which points to sign-in. Email confirmation is off, so `signUp` returns a session.

## Desired End State

- A logged-in user opens "Profil" from the map header, edits name, description and hobbies, saves, and sees the saved values after a reload.
- After signing up, a user lands on the profile page once, fills it in or chooses "Pomiń", and reaches the map.
- Each name on a participant list links to `/profil/<id>`, which shows that person's name, description and hobbies, and a way back to the event.
- Nobody can change another user's profile, through the app or directly through the database API.

### Key Discoveries:

- `HOBBY_TAG_SLUGS` in `src/lib/tags.ts` is the 15-slug list prepared for this slice.
- `src/lib/display-name.test.ts` and `src/lib/tags.test.ts` show how to keep code limits in sync with migration SQL.
- An open event sheet has its own address, `/wydarzenia/<id>` (`src/components/hooks/useEventDetails.ts`), so both a link and the browser's back button can return to it.
- `safeNextPath` (`src/lib/redirect.ts`) already validates same-site return paths.
- The route sweep in `scripts/smoke.mjs` picks up new pages and API routes automatically.

## What We're NOT Doing

- Recommended pins (S-06); this slice only stores hobbies.
- Descriptions or hobbies on the participant list itself; it shows linked names only.
- Blocking `@` or email addresses in self-descriptions. Names still reject `@`.
- Requiring a description or hobbies, or reminding users who skipped them.
- Storing whether a user has seen the sign-up step.
- Linking "Utworzone przez" (the author is already first on the participant list).
- Profile photos, or restyling `/profil/imie` and the auth pages.
- The map popup clipping fix.

## Implementation Approach

Add two columns to `profiles`, so all three fields save in one atomic update and the existing row policies keep applying. One pure validation module serves the API and the form. `/profil` is the owner's form; `/profil/[id]` is a server-rendered read-only page. Links and the sign-up step come last, once their targets exist.

## Critical Implementation Details

- **Name gate:** `/profil`, `/profil/[id]` and `/api/profile` must not be added to the exemptions in `src/lib/access.ts`. A user without a name still goes to `/profil/imie` first.
- **Local runs:** agents build and preview with `CLOUDFLARE_ENV=local` and confirm `dist/server/.dev.vars` points at 127.0.0.1 before smoke (`context/foundation/lessons.md`). `/dev/ui` checks are done by the human with `npm run dev:local`.

## Phase 1: Database and rules

### Overview

Store the description and hobbies safely, and define their validation once.

### Changes Required:

#### 1. Migration

**File**: `supabase/migrations/<timestamp>_profile_bio_hobbies.sql`

**Intent**: Add the two profile fields with database-level limits and explicit privileges. Include a header comment with the rules and manual rollback, as in earlier migrations.

**Contract**: `bio text` is nullable and, when set, has 1–300 characters and is not only spaces. `hobbies text[] not null default '{}'` contains only the 15 slugs of `HOBBY_TAG_SLUGS`, never `inne`. Revoke all on `profiles` from `anon` and `authenticated`, then grant `select` and `update (display_name, bio, hobbies)` to `authenticated`. Existing RLS policies stay as they are. The filename must not end in `_events.sql` or `_event_authors.sql`, because existing tests find migrations by those endings.

#### 2. Validation

**File**: `src/lib/profile-schema.ts`, `src/lib/profile-schema.test.ts`

**Intent**: One parser for untrusted profile input, reusing the name rule and returning Polish errors per field.

**Contract**: `BIO_MAX_LENGTH = 300`; `parseProfile(input: unknown)` returns `{ ok: true, command }` or `{ ok: false, errors }` with keys `name`, `bio`, `hobbies`. The name follows `parseDisplayName`. The description is trimmed and an empty one becomes `null`; `@` is accepted. Hobbies must be a duplicate-free array of hobby slugs, may be empty, and are returned in `HOBBY_TAG_SLUGS` order. Tests cover 300/301 characters, a description with an email, `inne`, an unknown slug, duplicates, an empty list and a non-object body, plus agreement of the limit and slugs with the migration.

#### 3. Types and service

**File**: `src/types.ts`, `src/lib/services/profiles.ts`

**Intent**: Read any profile by id and update the user's own.

**Contract**: `ProfileDTO { userId; name: string | null; bio: string | null; hobbies: TagSlug[] }` and `UpdateProfileCommand { name; bio; hobbies }`. `getProfile(supabase, userId)` returns the DTO or `null`; it selects named columns only. `updateProfile(supabase, userId, command)` updates all three fields at once and throws when no row was updated, like `updateDisplayName`.

#### 4. Two-user access check

**File**: `scripts/rls-check.mjs`

**Intent**: Prove the new columns follow the owner-only write rule, re-reading after each blocked write (test plan §6.3).

**Contract**: A sets their own `bio` and `hobbies`; B reads them but cannot change them; an anonymous visitor cannot read them. A 301-character description, `inne` and an unknown slug fail with `23514`. The step "user A can change only the name column of their profile" is renamed to reflect the three editable columns and still proves `created_at` is refused.

### Success Criteria:

#### Automated Verification:

- Migration applies to the local database without resetting it: `npx supabase migration up`
- Unit tests pass, including the migration sync tests: `npm test`
- Two-user access check passes against local Supabase: `npm run rls-check`
- Lint and type check pass: `npm run lint` and `npx astro check`

---

## Phase 2: Profile pages and saving

### Overview

Users can edit their own profile and view someone else's by address.

### Changes Required:

#### 1. Save endpoint

**File**: `src/pages/api/profile/index.ts`

**Intent**: Validate and save the signed-in user's profile, following `src/pages/api/events.ts`.

**Contract**: `PUT /api/profile` with JSON `{ name, bio, hobbies }`. Answers 200 with the saved `ProfileDTO`, 400 with `{ errors }`, 401, 503 or 500 with a Polish `message`. The user id comes only from the session. Exports `prerender = false`.

#### 2. Shared form pieces

**File**: `src/components/form/TagToggleGroup.tsx`, `src/components/form/FieldError.tsx`, `src/components/map/CreateEventSheet.tsx`, `src/pages/dev/ui.astro`

**Intent**: Move the tag toggles and field error out of `CreateEventSheet` so both forms share them, with no change to the event form.

**Contract**: `TagToggleGroup` takes the legend, the slugs to offer, the selected slugs, a change handler, `disabled` and an optional error. The event form offers `EVENT_TAGS`; the profile form offers `HOBBY_TAG_SLUGS`.

#### 3. Edit page

**File**: `src/pages/profil/index.astro`, `src/components/profile/ProfileForm.tsx`, `src/components/hooks/useProfileForm.ts`

**Intent**: The owner's form for name, description and hobbies, styled with the map's design tokens and usable on a phone.

**Contract**: `/profil` loads the stored values on the server; if loading fails it shows a Polish notice instead of an empty form, so saving cannot wipe data. The form shows a character counter for the description, disables controls while saving, keeps typed values after an error, and shows "Zapisano" on success. A link leads back to the map.

#### 4. View page

**File**: `src/pages/profil/[id].astro`

**Intent**: Show a neighbour's profile, read-only.

**Contract**: Shows the name (fallback `authorLabel`), description with line breaks, and hobbies through `TagList`; short Polish text stands in for an empty description or no hobbies. A malformed or unknown id gives 404 with a Polish message. A `next` parameter checked with `safeNextPath` gives "Wróć do wydarzenia" when it points to `/wydarzenia/…`, otherwise "Wróć do mapy". On your own id it also shows "Edytuj profil". No email is ever loaded or shown.

#### 5. Smoke checks

**File**: `scripts/smoke.mjs`

**Intent**: Prove saving, reading back and privacy through the running app.

**Contract**: Save and read back all three fields; clear description and hobbies; one 400 step each for `name`, `bio` and `hobbies`; the second user sees the first user's profile page without either account email in it; unknown and malformed ids give 404. If a step renames the user, it restores the name before later steps rely on it.

### Success Criteria:

#### Automated Verification:

- Unit tests pass: `npm test`
- Lint and type check pass: `npm run lint` and `npx astro check`
- UI scan passes: `npm run ui:scan`
- Local-env build succeeds: `CLOUDFLARE_ENV=local npm run build`
- Smoke passes against the local preview: `npm run smoke:local`

#### Manual Verification:

- On a phone-sized screen, name, description and hobbies can be edited, saved and seen again after a reload
- Validation errors appear next to their field and typed values are kept
- The create-event form looks and works as before

**Implementation Note**: Pause here for the human to confirm the manual checks before Phase 3.

---

## Phase 3: Links and sign-up step

### Overview

Make profiles discoverable and bring the documents in line with the decisions.

### Changes Required:

#### 1. Header link

**File**: `src/components/map/MapPage.astro`

**Intent**: Let users open their profile from the map at any time.

**Contract**: A "Profil" link to `/profil` beside "Wyloguj". On narrow screens the email truncates before the controls do.

#### 2. Participant links

**File**: `src/components/map/ParticipantList.tsx`, `src/components/map/EventDetailsSheet.tsx`, `src/lib/share.ts`

**Intent**: Open a participant's profile from the event, with a way back.

**Contract**: Each name links to `/profil/<userId>?next=/wydarzenia/<eventId>` (encoded), built by a unit-tested helper next to `eventPath`. The link has a visible full-opacity focus ring and a comfortable touch target. `ParticipantList` gains the event id; its uses in `/dev/ui` are updated.

#### 3. Sign-up step

**File**: `src/pages/api/auth/signup.ts`, `src/pages/profil/index.astro`, `src/components/profile/ProfileForm.tsx`

**Intent**: Offer the profile once, right after sign-up, without blocking anyone.

**Contract**: When `signUp` returns a session, redirect to `/profil?start=1`; otherwise keep redirecting to `/auth/confirm-email`. With `start=1` the page shows a short welcome and "Pomiń" (a link to `/`), and a successful save continues to `/`. Without it, saving stays on the page.

#### 4. Checks and kitchen sink

**File**: `scripts/smoke.mjs`, `scripts/ui-scan.mjs`, `src/pages/dev/ui.astro`

**Intent**: Cover the new flow and keep the new views on design tokens.

**Contract**: Both sign-up steps in smoke expect `/profil?start=1`, and a step proves the new session opens that page. `ui-scan` adds `src/components/profile`, `src/components/form`, `src/pages/profil/index.astro` and `src/pages/profil/[id].astro`, but not `/profil/imie`. `/dev/ui` shows linked participants and the profile form in its default, saving and error states.

#### 5. Documents

**File**: `context/foundation/prd.md`, `context/foundation/roadmap.md`, `context/foundation/test-plan.md`, `CLAUDE.md`

**Intent**: Record the product decisions made while planning this slice.

**Contract**: In the PRD, FR-010 and the US-01 criterion say the participant list shows names linking to profiles with the self-description; the email rule says the app never reveals an account's email, while users may type contact details into their own description; hobbies are visible to logged-in users. In the roadmap, the S-02 risk notes that the backfill is already done. Test plan §6.6 gains a note for this slice. `CLAUDE.md` lists the profile pages and the wider `ui:scan` scope.

### Success Criteria:

#### Automated Verification:

- Unit tests pass, including the profile link helper: `npm test`
- Lint, type check and UI scan pass: `npm run lint`, `npx astro check` and `npm run ui:scan`
- Smoke passes against a fresh local-env preview: `npm run smoke:local`

#### Manual Verification:

- After sign-up the profile step appears, and both "Pomiń" and saving lead to the map
- From an event, a participant's name opens their profile, and both the page's link and the browser's back button return to the event
- The header fits on a narrow phone screen with a long email
- New states look right in `/dev/ui`

**Implementation Note**: Pause here for the human to confirm the manual checks before Phase 4.

---

## Phase 4: Go live

### Overview

Put the slice on hosted in the safe order. Every hosted step needs the user's explicit go-ahead.

### Changes Required:

#### 1. Hosted rollout

**File**: none (operational)

**Intent**: Apply the database change before the code that depends on it.

**Contract**: After green CI: `npx supabase db push`, hosted `rls-check`, then a normal `npm run build` (without `CLOUDFLARE_ENV=local`) and `npx wrangler deploy`. Hosted `rls-check-*` test users are deleted afterwards from the Supabase console.

### Success Criteria:

#### Automated Verification:

- CI is green on the pull request
- Two-user access check passes against hosted after the migration: `npm run rls-check`

#### Manual Verification:

- On the live site, one account saves a profile and a second account opens it from an event
- An existing account created before this change can save its profile
- Hosted `rls-check-*` test users are deleted from the Supabase console

---

## Testing Strategy

### Unit Tests:

- `parseProfile` at each limit, and its agreement with the migration
- The profile link helper, including encoding of the return path

### Integration Tests:

- `rls-check`: owner-only writes, reads by others, database limits
- `smoke`: save and read back, second user's view, 404s, sign-up redirect, automatic anonymous sweep of the new routes

### Manual Testing Steps:

1. Sign up on a phone-sized screen, choose "Pomiń", then open "Profil" from the header.
2. Save a description with line breaks and two hobbies; reload.
3. As a second user, open the first user's profile from an event and go back.
4. Clear the description and hobbies; check the profile page's empty state.

## Performance Considerations

None: each profile page reads one row by primary key.

## Migration Notes

The migration only adds columns, so the current live code keeps working after `db push`. Existing rows start with no description and no hobbies. `wrangler rollback` does not undo the schema; the migration header carries the manual rollback.

## References

- Roadmap item S-02: `context/foundation/roadmap.md`
- Requirements FR-003, FR-010, FR-013: `context/foundation/prd.md`
- Access check patterns: `context/foundation/test-plan.md` §6.3
- Similar implementation: `src/pages/api/events.ts`, `src/lib/event-schema.ts`, `src/components/map/CreateEventSheet.tsx`
- Previous go-live order: `context/archive/2026-12-22-join-event/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Database and rules

#### Automated

- [x] 1.1 Migration applies to the local database without resetting it: `npx supabase migration up` — 991ab6e
- [x] 1.2 Unit tests pass, including the migration sync tests: `npm test` — 991ab6e
- [x] 1.3 Two-user access check passes against local Supabase: `npm run rls-check` — 991ab6e
- [x] 1.4 Lint and type check pass: `npm run lint` and `npx astro check` — 991ab6e

### Phase 2: Profile pages and saving

#### Automated

- [x] 2.1 Unit tests pass: `npm test` — 1db62eb
- [x] 2.2 Lint and type check pass: `npm run lint` and `npx astro check` — 1db62eb
- [x] 2.3 UI scan passes: `npm run ui:scan` — 1db62eb
- [x] 2.4 Local-env build succeeds: `CLOUDFLARE_ENV=local npm run build` — 1db62eb
- [x] 2.5 Smoke passes against the local preview: `npm run smoke:local` — 1db62eb

#### Manual

- [x] 2.6 On a phone-sized screen, name, description and hobbies can be edited, saved and seen again after a reload — 1db62eb
- [x] 2.7 Validation errors appear next to their field and typed values are kept — 1db62eb
- [x] 2.8 The create-event form looks and works as before — 1db62eb

### Phase 3: Links and sign-up step

#### Automated

- [x] 3.1 Unit tests pass, including the profile link helper: `npm test` — 10fca11
- [x] 3.2 Lint, type check and UI scan pass: `npm run lint`, `npx astro check` and `npm run ui:scan` — 10fca11
- [x] 3.3 Smoke passes against a fresh local-env preview: `npm run smoke:local` — 10fca11

#### Manual

- [x] 3.4 After sign-up the profile step appears, and both "Pomiń" and saving lead to the map — 10fca11
- [x] 3.5 From an event, a participant's name opens their profile, and both the page's link and the browser's back button return to the event — 10fca11
- [x] 3.6 The header fits on a narrow phone screen with a long email — 10fca11
- [x] 3.7 New states look right in `/dev/ui` — 10fca11

### Phase 4: Go live

#### Automated

- [x] 4.1 CI is green on the pull request
- [x] 4.2 Two-user access check passes against hosted after the migration: `npm run rls-check`

#### Manual

- [x] 4.3 On the live site, one account saves a profile and a second account opens it from an event
- [x] 4.4 An existing account created before this change can save its profile
- [x] 4.5 Hosted `rls-check-*` test users are deleted from the Supabase console
