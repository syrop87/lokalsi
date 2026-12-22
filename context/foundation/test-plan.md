# Test Plan

> Phased test rollout for this project. Strategy is frozen at the top
> (§1–§5); cookbook patterns at the bottom (§6) fill in as phases ship.
> Read before writing any new test.
>
> Refresh: re-run `/10x-test-plan --refresh` when stale (see §8).
>
> Last updated: 2026-12-22

## 1. Strategy

Tests follow three non-negotiable principles for this project:

1. **Cost × signal.** The cheapest test that gives a real signal for the
   risk wins. Do not promote to e2e because e2e "feels safer." Do not put a
   vision model on top of a deterministic visual diff that already catches
   the regression.
2. **User concerns are first-class evidence.** Risks anchored in "the
   team is worried about X, and the failure would surface somewhere in
   <area>" carry the same weight as PRD lines or hot-spot data. The
   builder's top fear: a neighbour arrives at the wrong place, at the wrong
   time, or at an event that was cancelled.
3. **Risks are scenarios, not code locations.** This plan documents _what
   could fail_ and _why we believe it's likely_ — drawn from documents,
   interview, and codebase _signal_ (churn, structure, test base). It does
   NOT claim to know which line owns the failure. That knowledge is
   produced by `/10x-research` during each rollout phase. If the plan and
   research disagree about where the failure lives, research is the
   ground truth.

Hot-spot scope used for likelihood weighting: `src/`, `supabase/migrations/`,
`scripts/` (8 commits in the 30 days to 2026-12-04; thin history, so
likelihood also leans on the roadmap and the interview).

## 2. Risk Map

The top failure scenarios this project must protect against, ordered by
risk = impact × likelihood. Risks are failure scenarios in user / business
terms, not test names. The Source column cites the _evidence that surfaced
this risk_ — never a specific file as "where the failure lives" (that is
research's job, see §1 principle #3).

| #   | Risk (failure scenario)                                                                                                                                                                              | Impact | Likelihood | Source (evidence — not anchor)                                                                                                                                                                                |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | An event shows or stores the wrong date or time, or the "upcoming" cut-off is wrong (time zone, DST, end of the Warsaw day), so neighbours arrive at the wrong time or never see it                  | High   | High       | interview Q1; PRD US-01 AC "map shows only upcoming events"; PRD NFR Polish date formats; S-03 plan-brief open risk "browser's time zone is assumed to be Poland"                                             |
| 2   | A logged-in user changes or cancels another user's event                                                                                                                                             | High   | Medium     | interview Q1; PRD Guardrails "only the author can change an event"; roadmap F-01 risk "per-role access rules are easy to get wrong"                                                                           |
| 3   | An event lands at the wrong place: the stored pin differs from where the author tapped, or the server accepts an out-of-area location, a past date or missing tags when the client check is bypassed | High   | Medium     | interview Q1; PRD FR-006; S-03 plan-brief (server-side zod validation is new code)                                                                                                                            |
| 4   | A deploy ships the wrong thing to production: code needing a migration the hosted database lacks, a non-`main` build or wrong config, or a deploy that bypassed CI                                   | High   | Medium     | interview Q3; roadmap Done note "F-01 archived with hosted-project proof not ticked"; S-03 plan-brief "hosted db push may apply F-01's migration for the first time"; hot-spot dir `scripts/` (8 commits/30d) |
| 5   | A cancelled event is not shown as cancelled (with the author's message) to those who joined, or still shows as active to everyone else                                                               | High   | Medium     | interview Q1; PRD FR-007; PRD US-01 AC on cancellation                                                                                                                                                        |
| 6   | A user's email address reaches another user through a participant list, event payload or error body                                                                                                  | High   | Medium     | PRD NFR "no user's email address is ever visible to another user"; PRD FR-010; hot-spot dir `src/lib/` (3 commits/30d)                                                                                        |
| 7   | A newly added page or API route is reachable without login                                                                                                                                           | High   | Low        | PRD Access Control "whole site requires login"; hot-spot dir `src/pages/api/` (5 commits/30d)                                                                                                                 |

Abuse / security rows: #2 (authorization), #3 (untrusted input, server-side
validation parity), #6 (PII leakage), #7 (access). Resource abuse (event
spam, rate limits) is deliberately not a test risk — see §7.

### Risk Response Guidance

| Risk | What would prove protection                                                                                                                                                                                                     | Must challenge                                                                                    | Context `/10x-research` must ground                                                                                                                                | Likely cheapest layer                                                                  | Anti-pattern to avoid                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| #1   | A fixed Warsaw wall-clock date/time (including across a DST change and just before/after midnight) is stored, read back and rendered as the same moment; an event from earlier today is still listed, one from yesterday is not | "The browser is in Poland" and "it looks right in my browser, so it is stored right"              | Where the local→stored conversion happens, how "upcoming" is defined (DB view vs app code), the storage type of the timestamp, how dates are formatted for display | unit (conversion, formatting) + integration (upcoming boundary against local Supabase) | Expected values computed with the same conversion code under test — take them from the calendar and the PRD |
| #2   | User B cannot modify or cancel user A's event via the app API or directly via the database API, and A's row is unchanged afterwards                                                                                             | "Authenticated means authorized"; "an empty response means it was blocked" (RLS filters silently) | Write paths for events (API route and direct REST), RLS policies per operation, which key the server uses                                                          | integration — two-user checks in the `rls-check` style                                 | Happy-path-only (author edits own event) and asserting on status code instead of on the row afterwards      |
| #3   | A posted event reads back with exactly the coordinates, date and tags sent; out-of-area coordinates, past dates and empty tags are rejected by the server even when the client is bypassed                                      | "The pin appeared on the map, so it was saved correctly" (optimistic UI)                          | Validation schema and where the area constant lives, coordinate order (lat/lng), what the client sends vs what the server accepts                                  | unit (validation) + integration (POST then read back)                                  | Testing validation only through the UI, or mocking the validator                                            |
| #4   | Production is deployed only from `main` after green CI; the hosted database has every migration the deployed code expects; a smoke run against the live Worker passes after deploy                                              | "CI green means production works" — CI runs against a local Supabase, not hosted                  | How deploys are triggered (manual `wrangler deploy` vs CI on merge), how hosted migrations are applied, which env/secrets each path uses                           | CI gate + post-deploy smoke + runbook step                                             | Running the full suite against production, or e2e where a one-command check suffices                        |
| #5   | A participant still sees the cancelled event, marked cancelled with the message, until its original date passes; a non-participant does not see it                                                                              | "What the author sees is what everyone sees"                                                      | Cancellation state model, visibility rules per role (author / participant / other), interaction with the "upcoming" boundary                                       | integration — visibility checks per user role                                          | Checking only the author's view                                                                             |
| #6   | No response visible to another user contains an email address (participant list, event details, API errors)                                                                                                                     | "Fields we did not select cannot appear"                                                          | Which views/joins expose profile data, what error bodies return, whether `auth.users` is ever joined                                                               | integration — inspect real responses as a second user                                  | Snapshot tests that would also freeze a leaked field                                                        |
| #7   | Every new route answers 401 or redirects to sign-in when called anonymously                                                                                                                                                     | "The default-deny middleware covers routes added later"                                           | Middleware allowlist, list of current pages and API routes                                                                                                         | extend the existing smoke script                                                       | Hand-written per-route tests that nobody updates when routes are added                                      |

## 3. Phased Rollout

Each row is a discrete rollout phase that will open its own change folder
via `/10x-new`. Status moves left-to-right through the values below; the
orchestrator updates Status as artifacts appear on disk.

Phase 2 is the exception to "own change folder": it runs inside S-03
(`post-event-on-map`) test-first with `/10x-tdd`, after Phase 1 has put the
runner in place.

| #   | Phase name                       | Goal (one line)                                                                                                                                   | Risks covered  | Test types                           | Status      | Change folder                                        |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------ | ----------- | ---------------------------------------------------- |
| 1   | Test runner bootstrap            | Install and configure Vitest for Astro/Workers, `npm test` in CI, one seed test on existing code, cookbook §6.1 — so S-03 can be built test-first | enables #1, #3 | unit (seed), CI gate                 | complete    | context/archive/2026-12-04-testing-runner-bootstrap/ |
| 2   | Event time and place correctness | Prove events keep their Warsaw date/time, upcoming boundary and location, and the server rejects bad input — built test-first inside S-03         | #1, #3         | unit + integration                   | complete    | context/archive/2026-12-04-post-event-on-map/        |
| 3   | Access and privacy               | Prove the author-only rule, no email leakage and the login wall on every new route                                                                | #2, #6, #7     | integration (two-user checks), smoke | complete    | context/archive/2026-12-22-join-event/               |
| 4   | Deploy pipeline safety           | Prove production gets only CI-green `main`, with matching hosted migrations and a passing live smoke                                              | #4             | CI gate, post-deploy smoke, runbook  | not started | —                                                    |
| 5   | Cancellation lifecycle           | Prove who sees a cancelled event, with its message, and until when                                                                                | #5             | integration                          | not started | —                                                    |

Ordering: Phase 1 lands before S-03 implementation starts. Phase 3 grows
with S-04/S-05. Phase 4 must land before real users. Phase 5 waits for S-07.

## 4. Stack

| Layer              | Tool                                            | Version                   | Notes                                                                                                        |
| ------------------ | ----------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| unit + integration | Vitest                                          | 5.1.x                     | Node runtime; `getViteConfig` not used (Cloudflare plugin crashes under Vitest); pool-workers needs Vitest 4 |
| data access checks | `scripts/rls-check.mjs` (plain Node, zero deps) | n/a                       | Two-user RLS checks on `profiles`, `events`, `event_participants`; CI runs it against local Supabase         |
| auth-flow smoke    | `scripts/smoke.mjs` (plain Node, zero deps)     | n/a                       | Runs in CI against the production preview with local Supabase                                                |
| static             | ESLint (type-checked) + `astro check`           | eslint ^10, typescript ^6 | Already a CI gate                                                                                            |
| e2e                | none                                            | —                         | Not planned; manual phone checks cover mobile flows until a risk needs a browser                             |

Test-base profile: `none` — no test runner config and no app test files;
two zero-dependency check scripts run in CI.

**Stack grounding tools (current session):**

- Docs: none (no Context7 or docs MCP exposed) — Vitest/Astro setup to be grounded in Phase 1 research; checked: 2026-12-04
- Search: web search available on demand, not used for this plan; checked: 2026-12-04
- Runtime/browser: Claude in Chrome skill available — possible manual mobile/visual check, not used; checked: 2026-12-04
- Provider/platform: none (no GitHub, Cloudflare or Supabase MCP) — Phase 4 relies on CLI evidence; checked: 2026-12-04

## 5. Quality Gates

| Gate                                      | Where                    | Required?                 | Catches                                          |
| ----------------------------------------- | ------------------------ | ------------------------- | ------------------------------------------------ |
| lint + typecheck                          | local (lint-staged) + CI | required                  | syntactic / type drift                           |
| auth-flow smoke                           | CI (smoke job)           | required                  | broken login wall on existing routes             |
| RLS two-user check                        | CI (smoke job)           | required                  | author-only rule regressions on `profiles`       |
| unit + integration (`npm test`)           | local + CI (`ci` job)    | required                  | logic regressions in time, place and validation  |
| route anonymity sweep + email-leak checks | CI (smoke job)           | required (active)         | unauthenticated routes, PII in responses         |
| deploy-from-main + hosted migration check | CI / deploy path         | required after §3 Phase 4 | wrong build or schema mismatch in production     |
| post-deploy live smoke                    | after deploy             | required after §3 Phase 4 | environment-specific failures on the live Worker |

## 6. Cookbook Patterns

How to add new tests in this project. Each sub-section is filled in once
the relevant rollout phase ships; before that, the sub-section reads
"TBD — see §3 Phase <N>."

### 6.1 Adding a unit test

- Runner: Vitest 5, Node env, `vitest.config.ts`.
- Location and naming: co-located `src/**/<module>.test.ts`.
- Imports: explicit `from "vitest"`.
- Commands: `npm test` (one-shot, CI), `npm run test:watch`.
- Boundary: modules importing `astro:*` are not unit-loadable, so keep
  testable logic in plain `src/lib/*.ts` modules and pass config in as
  arguments.
- Expected values: from docs/spec/calendar, never computed by the code
  under test. The seed test `src/lib/auth-form.test.ts` is the example.

### 6.2 Adding a date/time or validation test

- Warsaw wall-clock conversion: a hand-derived table of input → expected
  UTC, built from CET = UTC+1, CEST = UTC+2 and that year's DST dates
  (winter, summer, year boundary, spring gap, autumn overlap, malformed
  input), plus one run with a non-Warsaw process time zone
  (`process.env.TZ`) to prove the device's zone is ignored.
- Validation: the validator is a pure function that takes an explicit
  `now`; tests use a fixed `now` and assert which error keys are present,
  never the Polish wording (§7). Test each rule at its boundary
  (e.g. 80/81 chars, `now` vs `now + 1 s`).
- Server-side rejection and read-back: smoke steps against the preview
  (`scripts/smoke.mjs`, `requestJson`), signed in via the cookie jar. One
  valid POST must read back the same coordinates, instant
  (`Date.parse` equality, sent with an explicit offset) and tags; each
  invalid field gets its own 400 step asserting `errors.<field>`.
- "Upcoming" boundary: an `rls-check` step with events at yesterday 23:59
  and today 00:01 Warsaw, midnight computed in the script via `Intl`, not
  by the view's SQL.
- Examples: `src/lib/dates.test.ts`, `src/lib/event-schema.test.ts`,
  `scripts/smoke.mjs`, `scripts/rls-check.mjs`.

### 6.3 Adding an access or privacy check

- Two-user "B cannot change A's row": `rls-check` signs up users A and B
  (plus an anonymous visitor) and drives PostgREST directly with each
  token. Every blocked write is followed by a re-read that asserts the row
  is unchanged or still there; RLS filters silently (a blocked `delete`
  returns 0 rows, not an error), so never assert on the status code alone.
  Cover each operation separately (insert as someone else, update, delete
  someone else's row, the rule's own exception such as the author leaving)
  and the time rules with a row inserted directly in the past or a few
  seconds ahead.
- No email anywhere: views and DTOs are checked against an exact key list
  (`CREATOR_VIEW_KEYS`, `PARTICIPANT_VIEW_KEYS` in `rls-check`;
  `EVENT_DTO_KEYS`, `PARTICIPATION_KEYS`, `PARTICIPANT_KEYS` in smoke), and
  the serialized body is string-searched for every test user's email. A new
  field means updating the key list on purpose.
- Second user in smoke: `request`/`requestJson` take a `cookies` jar; the
  default `jar` is the first user's, `jar2` the second's. Sign the second
  user up and in with `cookies: jar2`, then act as them on the first user's
  data.
- Login wall: the anonymous route sweep at the top of smoke walks
  `src/pages/` (`[param]` → a fixed uuid, `index` → its folder, `_*`
  skipped), skips paths in `SWEEP_PUBLIC_RULES` (kept equal to the
  allowlist in `src/middleware.ts`), and expects 302 to `/auth/signin` for
  pages and 401 for `/api/*` on GET plus every exported method. New routes
  are covered without editing smoke; a new public route needs both lists
  changed. It fails if it finds zero routes and prints the swept count.
- Examples: `scripts/rls-check.mjs` (profiles, events and participants
  steps), `scripts/smoke.mjs` (sweep, participation steps).

### 6.4 Adding a deploy-safety check

- TBD — see §3 Phase 4.

### 6.5 Adding a visibility-by-role test

- TBD — see §3 Phase 5 (author / participant / other view of a cancelled event).

### 6.6 Per-rollout-phase notes

(Appended after each phase lands.)

- 2026-12-04 — Phase 1 (test runner bootstrap): Vitest 5.1.2 with a
  standalone `vitest.config.ts`; `npm test` is a required step in the CI
  `ci` job; seed test `src/lib/auth-form.test.ts` covers `readCredentials`.
- 2026-12-11 — Phase 2 (event time and place correctness), inside
  `post-event-on-map`: Vitest tables for `warsawLocalToIso`,
  `formatEventDate`, `isInsideArea`, `parseCreateEvent` and the tag list vs
  the migration; `rls-check` covers `events` RLS and the upcoming boundary;
  `smoke` covers `POST /api/events` read-back, per-field 400s and 401.
- 2026-12-22 — Phase 3 (access and privacy), inside `join-event`:
  `rls-check` covers `event_participants` (only yourself, only before the
  start, the author never leaves, no duplicates) and the names view with
  exact keys and no email; smoke gained per-user cookie jars, a second
  user joining and leaving, the email string search and the anonymous
  route sweep (11 requests across 7 routes at close). The sweep and
  email-leak gate is now required in the CI smoke job. Evidence for
  Phase 4 (risk #4): S-05 was deployed by hand from `feat/join-event`
  before merge; an agent-run `npm run build` without `CLOUDFLARE_ENV=local`
  pointed smoke at hosted (lessons.md); this PC's clock ran ~3 s ahead of
  hosted, so time-boundary checks need a margin against the database clock.
- 2026-12-22 — S-02 (`profile-hobbies`), outside the phased rollout: Vitest
  tables for `parseProfile`, its limits vs the migration, and
  `participantProfilePath`; `rls-check` covers owner-only writes to `bio`
  and `hobbies` and the database limits; `smoke` covers saving and reading
  back, per-field 400s, the second user's view without an account email,
  404s and the sign-up step (`/profil?start=1`). Smoke signs out after
  sign-up, so the later signed-in steps rest on sign-in. An email typed
  into a self-description is allowed: leak checks search for account emails.

## 7. What We Deliberately Don't Test

- **Exact Polish wording of messages** — checked by eye; tests would break on every copy tweak. Tests may assert that a Polish field error is shown, not its text. Re-evaluate if wording carries legal or safety meaning. (Source: Phase 2 interview Q5.)
- **Resource abuse (event spam, rate limits)** — about a hundred users and the admin removes misuse by hand (PRD Access Control). Re-evaluate if sign-ups grow beyond one neighbourhood.
- **Map tiles and pixel rendering** — OSM tiles are external and best-effort; covered by manual phone checks in slice plans.

## 8. Freshness Ledger

- Strategy (§1–§5) last reviewed: 2026-12-04
- Stack versions last verified: 2026-12-04
- AI-native tool references last verified: 2026-12-04

Refresh (`/10x-test-plan --refresh`) when:

- a new top-3 risk surfaces from the roadmap or archive,
- a recommended tool's `checked:` date is older than three months,
- the project's tech stack changes (new framework, new test runner),
- §7 negative-space no longer matches what the team believes.
