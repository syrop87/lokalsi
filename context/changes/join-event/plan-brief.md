# Join an event (S-05) — Plan Brief

> Full plan: `context/changes/join-event/plan.md`

## What & Why

Neighbours can join and leave an event from its details sheet. The author is always a participant, and everyone logged in sees who's coming. This is the roadmap's north star (S-05: FR-008, FR-009, FR-010, US-01): the smallest flow that proves the product works is that A posts, B joins, and A sees B. The change also closes test-plan Phase 3 (access and privacy), because this slice creates the first user-to-user data and new write paths.

## Starting Point

S-03 and S-04 are live: events on a map, a popup, and a details sheet at `/wydarzenia/<id>` showing the creator's name through `security_invoker` views that never touch `auth.users`. There's no participation data, the sheet has only Share and Close, and §6.3 of the test plan (access checks) is still TBD.

## Desired End State

The sheet shows "Uczestnicy (N)": the author first (marked "autor"), then the others in the order they joined, by name only. Before the event starts, a user taps "Dołącz" or "Wypisz się" and the list updates from the server's answer. The author sees "Jesteś autorem" and has no button. After the start, the list freezes and shows "Zapisy zamknięte". The popup shows "N uczestników" with the correct plural, updated after your own join or leave. The database enforces every rule. A smoke sweep proves that every page and API route is closed to anonymous visitors, including routes added later.

## Key Decisions Made

| Decision                    | Choice                                                    | Why (1 sentence)                                                                                  |
| --------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Author as participant       | Row inserted by a trigger on event insert, plus a backfill | One table is the single truth for "who is in": list, count and S-07's "those who joined".        |
| Join/leave window           | Only while `starts_at > now()`; enforced in RLS           | The list means "who planned to come"; nobody edits it after the event has happened.               |
| How the list loads          | Fetched when the sheet opens, through `/api/events/[id]/participants` | Keeps the map query light and the list current; GET, POST and DELETE return the same DTO.          |
| After tapping Join/Leave    | Wait for the server, then render its answer               | The list never shows something not stored (test-plan "optimistic UI" warning).                    |
| Extra surfaces              | Sheet, plus a count in the popup (`participant_count` on the event views) | Shows at a glance that people are coming; the count is patched locally after your own action. |
| Duplicate join / leave when not joined | Succeeds without changing anything               | Double taps and retries are harmless.                                                              |
| Test scope                  | All of test-plan Phase 3: two-user RLS, email-leak keys, route sweep | Closes risks #2, #6 and #7 where S-05 creates them; the sweep keeps catching new routes.          |

## Scope

**In scope:**
- `event_participants` table, RLS, grants, author trigger, backfill, names view, `participant_count`
- `participation.ts` rules (state, order, Polish plural) with Vitest
- Participants service and `/api/events/[id]/participants` (GET, POST, DELETE)
- Sheet list, Join/Leave button, popup count, `/dev/ui` states
- `rls-check` and smoke steps, the anonymous route sweep, test-plan §6.3 and Phase 3 closeout
- Hosted `db push`, deploy, two-account phone check

**Out of scope:**
- Self-description on the list (S-02), participant limit (FR-011), email notices (FR-012)
- Cancellation (S-07), "joined" pin markers (S-06 overlap), realtime updates, optimistic UI
- Joining after the start, profile pages for participants, component tests

## Architecture / Approach

The database carries the rules. RLS on `event_participants` allows only yourself, only before the start, and never the author leaving. A `security definer` trigger adds the author. The `event_participants_with_name` view joins `profiles` only. Pure rules in `src/lib/participation.ts` give the API clear 404/409 answers and the UI its button state. The service re-reads after every write, because RLS blocks writes silently. The sheet's `useParticipants` hook renders whatever the server returns, and `EventMap` patches the popup count.

## Phases at a Glance

| Phase                                  | What it delivers                                                    | Key risk                                                              |
| -------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1. Participation backend (test-first)  | Migration, rules, service, API, plus rls-check, Vitest and smoke    | Silent RLS failures misread as success; dropping and recreating views loses grants |
| 2. Sheet and popup UI                  | List, Join/Leave with pending and error states, popup count, `/dev/ui` | Stale responses when switching events quickly; token and focus rules |
| 3. Access sweep and go live            | Automatic anonymous route sweep, test-plan Phase 3 closed, hosted north-star check | `db push` must come before deploy; the sweep must not pass on zero routes |

**Prerequisites:** S-04 done (yes); local Supabase (Docker) for `rls-check`/smoke; two test accounts for manual checks; hosted Supabase and Wrangler access for Phase 3.
**Estimated effort:** ~3 sessions, one per phase. Phase 1 is the largest.

## Open Risks & Assumptions

- Until S-02 lands, participants show by name only. The PRD's self-description arrives with S-02.
- The popup count can go stale for other users' joins until reload; this is accepted (no realtime).
- The leave-after-start RLS check waits a few seconds in `rls-check` on an event that starts in about 3 s, which adds a little CI time.
- The 10 ms Worker CPU limit: the count subquery runs in Postgres, so the Worker cost should be negligible, but watch it after deploy.

## Success Criteria (Summary)

- On hosted, B joins A's event from a phone and A sees B among the participants.
- Nobody can add or remove another user, the author can't leave, and nothing changes after the start, all proven by `rls-check`.
- No participant payload contains an email, and every route is closed to anonymous visitors, proven by smoke in CI.
