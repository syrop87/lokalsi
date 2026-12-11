<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Post an event with a map pin (S-03)

- **Plan**: context/changes/post-event-on-map/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-12-11
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 4 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

Success criteria were re-run on 2026-12-11:
- `npm test` 39/39
- `astro check` 0 errors
- lint and build pass
- `rls-check` passes locally and on hosted
- `smoke:local` passes once the dev server is restarted

Running `npm run build` while the dev server is up leaves its dependency cache stale, and every request then returns 500. That is an environment problem, not a code failure.

Scope extras, all documented:
- the `20261211120000_api_grants.sql` migration
- the `global.css` pin styles
- the `radix-ui` dependency added by shadcn
- the "(czas polski)" label

## Findings

### F1 — The database checks only the tag rule; insert is granted on every column

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261211083417_events.sql:18-49, supabase/migrations/20261211120000_api_grants.sql:18
- **Detail**: Only `parseCreateEvent` checks title and description length, the area and the future date. `grant select, insert on public.events to authenticated` covers every column. Anyone with a user JWT plus the Supabase URL and anon key can insert straight into PostgREST, bypassing the API. They can send any-length text, pins anywhere in the world, past dates, and their own `id` and `created_at`. The URL and key are server-only secrets today, which lowers the risk without removing it. The plan chose API-only checks for the area, but not for text length or column scope.
- **Fix A ⭐ Recommended**: A new migration that grants insert only on the user-writable columns, `grant insert (title, description, starts_at, lat, lng, tags)`, and adds `char_length` checks on title (1–80) and description (1–1000).
  - Strength: The database enforces the size limits and locks `id`, `author_id` and `created_at` to their defaults. It follows the existing tag-check pattern.
  - Tradeoff: The length limits are then duplicated between zod and SQL and need a sync test, as the tags have.
  - Confidence: HIGH — Postgres column-level grants and check constraints are standard and work with RLS.
  - Blind spot: There may already be over-long rows on hosted; the constraint would fail on them. Unlikely, since there's no direct-insert client.
- **Fix B**: Accept the risk and add a line to the migration header and the plan saying the API is the only validator.
  - Strength: No change now, and it keeps to the plan's "check in the API" decision.
  - Tradeoff: Defence depends on the anon key and URL staying secret.
  - Confidence: MED — this holds only while the browser never gets a Supabase client.
  - Blind spot: Later slices such as realtime would expose the key to the browser.
- **Decision**: FIXED (Fix A) — migration 20261211130000_events_hardening.sql: column-level insert grant + NOT VALID length checks; sync test in event-schema.test.ts; rls-check step "a direct insert cannot bypass the API rules"; pushed to hosted, rls-check green

### F2 — Local and CI keep the default broad privileges; hosted has the minimal grants

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261211120000_api_grants.sql:1-19
- **Detail**: The migration only adds grants. Locally, `anon` and `authenticated` still have ALL privileges on events, upcoming_events and profiles, so only RLS protects the data there. The gap that hid the hosted 42501 error (local passes, hosted fails) is still open, so the next table can repeat it.
- **Fix**: A new migration that first runs `revoke all on public.profiles, public.events, public.upcoming_events from anon, authenticated;` and then re-grants. Local, CI and hosted then match, and rls-check would catch a missing grant locally.
- **Decision**: FIXED — same migration revokes all from anon/authenticated before minimal re-grant; local and hosted rls-check green

### F3 — The home page hides why events failed to load

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/index.astro:16-18
- **Detail**: `catch { loadFailed = true; }` discards the error. A grant or RLS failure such as today's 42501 shows users the notice and leaves nothing in the Worker logs. The API route logs its errors (`src/pages/api/events.ts:38-40`).
- **Fix**: Use `catch (error) { console.error("listUpcomingEvents failed", error); loadFailed = true; }`.
- **Decision**: FIXED — index.astro logs `listUpcomingEvents failed` (eslint-disable comment as in api/events.ts)

### F4 — A pin placed outside the area traps the user in the form

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/hooks/useCreateEvent.ts:66-69
- **Detail**: `placeDraft` accepts any click. At zoom 11 the map can show land outside `AREA_BOUNDS`. The server's `location` error then returns the user to `editing` with no way to move the pin, so "Anuluj", which discards the typed values, is the only way out.
- **Fix**: In `placeDraft`, check `isInsideArea(lat, lng)`. If it fails, stay in `placing` and show the hint "Wybierz miejsce we Włochach.".
- **Decision**: FIXED — placeDraft rejects clicks outside isInsideArea, stays in placing; hint bar shows the Polish message

### F5 — Validation errors surface one batch at a time

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/lib/event-schema.ts:36, src/components/hooks/useCreateEvent.ts:76-81
- **Detail**: In zod 4 the object-level area refine is skipped while any field already has an error, so `location` shows only after the other fields are fixed. Separately, the client's early return for an empty date shows only `startsAt`. Users fix their errors over several submits.
- **Fix**: Move the area check into `fieldOf`-compatible per-field checks (a `superRefine` that always runs), and merge the client date error with the server's errors.
- **Decision**: SKIPPED

### F6 — The hosted rls-check leaves test events on the production map

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/rls-check.mjs:5-6
- **Detail**: Today's two hosted runs created four `rls-check-*` users, and their "rls-check …" events (7 days ahead, at the map centre) are visible to real users until someone deletes them.
- **Fix**: Delete the four `rls-check-*@example.com` users in the Supabase dashboard (Authentication → Users); their events go with them.
- **Decision**: ACCEPTED — test users left on hosted for now (6 rls-check-* users after 3 hosted runs); user to delete later

### F7 — The grants rollback would also break profiles

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261211120000_api_grants.sql:12-15
- **Detail**: The rollback SQL in the header revokes `select, update` on profiles too. Hosted has no default grants, so following it while rolling back only S-03 would also break F-01's profiles.
- **Fix**: Note in the header comment that the profiles revoke applies only when rolling back F-01 as well.
- **Decision**: FIXED — header comment notes the profiles revoke is only for rolling back F-01 too

### F8 — The test-plan rollout table still shows Phase 2 as "planned"

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: context/foundation/test-plan.md:83
- **Detail**: Rollout Phase 2 (Event time and place correctness) is delivered and verified by this change, but its Status cell says `planned`.
- **Fix**: Set it to `complete`, matching Phase 1's wording.
- **Decision**: FIXED — test-plan rollout Phase 2 set to complete

### F9 — The create form has its own field and error components instead of the shared ones

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/map/CreateEventSheet.tsx:86-93, 180-187
- **Detail**: `FieldError` and the form-error block re-implement `src/components/auth/FormField.tsx` and `ServerError.tsx`. Both have proper aria wiring, but the app now has two error styles.
- **Fix**: Move `FormField` and `ServerError` to a shared folder such as `src/components/form/` and reuse them; low priority, possibly in S-02.
- **Decision**: SKIPPED — proposed fix does not fit: auth/FormField.tsx is hard-styled for the dark auth pages (white text, icon slot, input only) and cannot render the light sheet's textarea/datetime/fieldset. Revisit in S-02, when a second shadcn-styled form exists to extract a shared FieldError/FormAlert from.
