# Event details with creator (S-04) — Plan Brief

> Full plan: `context/changes/event-details/plan.md`

## What & Why

A neighbour taps a pin and sees who created the event. A "Szczegóły" sheet shows the full event at a shareable `/wydarzenia/<id>` link. This is FR-005 and the second step of the north-star path (S-03 → **S-04** → S-05): before joining, a newcomer needs to know what the event is and who is behind it.

## Starting Point

S-03 is live: pins on a Włochy map, with a popup that shows title, date and tags. No user has a name: `profiles.display_name` is never written, signup collects only email and password, and email must never be shown to others. Older accounts may have no profile row. There is no return-to after login.

## Desired End State

The popup shows "Utworzone przez: <imię>" and a "Szczegóły" button. The bottom sheet shows the description and creator, and the address bar reads `/wydarzenia/<id>`. A "Udostępnij" button opens the phone's share sheet with that link (or copies it). The link opens straight into the sheet, also after signing in from a logged-out state. A past event is shown with "To wydarzenie już się odbyło", and an unknown id gets a 404 with a notice. Every account has a name: it is asked at signup, and existing accounts are prompted once and cannot use the site or API until they save one.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Creator name source | Required "Imię" at signup + one-time `/profil/imie` prompt for nameless accounts | Every creator (and every future S-05 participant) has a real name, and email never leaks |
| Nameless edge case | Name gate covers pages (redirect) and `/api/*` (403); display fallback "Sąsiad(ka)"; no DB rule | The forced name is the guarantee; the fallback is a one-line safety net |
| Details UI | Popup keeps title/date/tags + adds the creator; "Szczegóły" opens a bottom sheet | Reuses the create-flow Sheet; S-05's join button goes in the same sheet |
| Shareable URL | Path `/wydarzenia/<id>`, SSR map with the sheet open; pushState sync | A clean link with a real 404 for unknown ids |
| After login | Return to `next`, guarded by `safeNextPath` | Shared links work for logged-out neighbours, without an open redirect |
| Past / unknown links | Past opens with a note (no pin); unknown → map with a notice, 404 | Links never dead-end; PRD keeps past events |
| "Past" definition | Starts before today's 00:00 Warsaw, the exact complement of `upcoming_events` | One definition, tested with calendar values |
| Creator join | `security_invoker` view `events_with_author` (left join profiles); `upcoming_events` rebuilt on it | One source for list and details; RLS stays in force; `auth.users` never joined |
| Profile hardening | Name check (1–40 chars, trimmed, no `@`), column-level `update (display_name)`, backfill of missing rows | Lessons rule; the backfill is what makes the name prompt work for old accounts |
| Privacy tests | Slice-scoped: `rls-check` key set / no email; smoke payload keys; test-plan Phase 3 not opened | Proves the new exposure at the cheapest layer, like S-03 |
| Sharing the link | "Udostępnij" button: Web Share API, clipboard fallback (Phase 6, added after go-live) | Users don't discover the address bar, and mobile browsers hide it |
| Test-first scope | Phases 1–2 via `/10x-tdd`; 3–4 via `/10x-implement`; 5 manual | Only phases with outcomes assertable before code exists |

## Scope

**In scope:**
- one migration: name check, trigger, grants, backfill, `events_with_author`, rebuilt `upcoming_events`
- the pure modules `display-name`, `redirect`, `isPastEvent` and `access` (name gate / sign-in redirect)
- the signup name field, `/profil/imie` and `POST /api/profile/name`
- middleware return-to and the name gate
- `authorName` in `EventDTO` and `getEventById`
- `MapPage.astro` and `/wydarzenia/[id]`
- the popup creator, `EventDetailsSheet` and `useEventDetails`
- `rls-check` and smoke steps
- the "Udostępnij" share button (`share.ts`, `useShareLink`)
- hosted push and deploy

**Out of scope:**
- self-description, hobbies and the profile page (S-02)
- renaming yourself
- joining and participants (S-05)
- a DB rule requiring a name for events
- `next` through signup and email confirmation
- link-preview meta tags
- opening test-plan Phase 3 as a whole
- component tests

## Architecture / Approach

Signup stores `display_name` in user metadata. The trigger copies it, sanitised, into `profiles`. Middleware sends nameless users to `/profil/imie` (or returns 403 on the API), and sends anonymous visitors to `/auth/signin?next=…`. Both routes render `MapPage.astro`: it reads `upcoming_events` (now with `author_name`), and `/wydarzenia/[id]` also reads `getEventById` from `events_with_author`. `EventMap` shows the creator in the popup and drives the details sheet through `useEventDetails`, which keeps the URL in sync with `pushState`/`popstate`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Names and creators in the database (test-first) | `rls-check` steps, then migration: check, trigger, grants, backfill, views | Name rule drifts between the trigger, the check and zod; a failing trigger blocks signup |
| 2. Pure rules (test-first, Vitest) | `parseDisplayName`, `safeNextPath`, `isPastEvent`, `nameGate` / `signinRedirect` | Open-redirect bypass (`//`, `\`, tab); UTC vs Warsaw day |
| 3. Name and return-to flow | Signup field, `/profil/imie`, middleware gate + `next`, sign-in return, smoke | Redirect loop for an account without a profile row; touches S-01 auth code |
| 4. Event details and shareable link | Popup creator, details sheet, `/wydarzenia/[id]`, past/404, URL sync, smoke | History/back behaviour on a phone; sheet under Leaflet |
| 5. Go live | Hosted `db push` before deploy; phone checks | Deploying before the push breaks the map (`author_name` missing) |
| 6. Share button | "Udostępnij" in the sheet (native share, clipboard fallback); redeploy | Share API differences between phone browsers; no feedback when both fail |

**Prerequisites:** local Supabase (Docker), a phone for the manual checks, and the hosted Supabase link and Wrangler auth for Phase 5.
**Estimated effort:** about 5 sessions across 6 phases.

## Open Risks & Assumptions

- Existing hosted accounts must set a name before they can do anything; that is accepted as a one-time prompt.
- The name gate fails open on a lookup error, so a nameless user could briefly slip through; they would show as "Sąsiad(ka)".
- The name is free text (1–40 characters, no `@`); no profanity or real-name checks, and the admin handles misuse by hand (PRD).
- `next` is lost if a logged-out user goes through signup instead of sign-in.

## Success Criteria (Summary)

- On the live site, a neighbour taps a pin, sees the creator's name, opens "Szczegóły" and shares a link that opens the same event for another neighbour, even after they sign in.
- Every account has a name, and no user ever sees another user's email: CI proves it through `rls-check` and smoke.
