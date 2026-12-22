# Profile and Hobbies — Plan Brief

> Full plan: `context/changes/profile-hobbies/plan.md`

## What & Why

Users get a profile with a name, a short self-description and hobbies from the fixed tag list (S-02; FR-003, FR-013). A bare name tells a newcomer little about a neighbour, and the hobbies are what recommended pins (S-06) will match on.

## Starting Point

Profiles hold only a name, set once at `/profil/imie`. Every account already has a profile row, so no backfill is needed. Participant lists show names without links.

## Desired End State

Users edit their profile from a "Profil" link on the map, and new users are offered it once after sign-up. Tapping a name on an event's participant list opens that neighbour's profile, with a way back to the event.

## Key Decisions Made

| Decision | Choice | Why |
| --- | --- | --- |
| Hobby visibility | All logged-in users | Neighbours can see shared interests; one simple table |
| `@` in descriptions | Allowed | Sharing contact details is the owner's choice; names still reject `@` |
| Description length | Optional, up to 300 characters | Room for two or three sentences |
| Name | Editable on the profile page | Users can fix typos themselves |
| Getting there | Header link plus a skippable step after sign-up | Reaches new and existing users without blocking anyone |
| Participant list | Names only, linking to profiles | Keeps the list short |
| Page style | Map design tokens | Follows the repo's UI rules |
| Seen the sign-up step? | Not stored; it is a redirect | No extra data to maintain |

## Scope

**In scope:**

- Two new `profiles` columns, validation and access checks
- `/profil` (edit), `/profil/<id>` (view) and `PUT /api/profile`
- Header link, participant links and the sign-up step
- PRD and roadmap updates, and the hosted rollout

**Out of scope:**

- Recommended pins (S-06)
- Descriptions or hobbies on the participant list itself
- Photos, and restyling `/profil/imie` or the auth pages
- The map popup clipping fix

## Architecture / Approach

`bio` and `hobbies` join `display_name` on `profiles`, so one update saves everything and the existing owner-only write rule applies. One validation module serves the form and the API, and tests keep it in step with the database limits. The view page is rendered on the server.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Database and rules | Columns, limits, validation, access checks | Wrong privileges on hosted; the migration sets them explicitly |
| 2. Profile pages and saving | Edit form, view page, save endpoint | Sharing the tag toggles must not change the event form |
| 3. Links and sign-up step | Header and participant links, sign-up step, documents | The changed sign-up redirect affects existing smoke steps |
| 4. Go live | Hosted migration, deploy, live check | The migration must go before the deploy |

**Prerequisites:** local Supabase (Docker) for Phases 1–3; hosted Supabase and Cloudflare access, plus your go-ahead, for Phase 4.
**Estimated effort:** four phases, with manual checks after Phases 2 and 3 and on the live site.

## Open Risks & Assumptions

- The PRD changes: descriptions move from the participant list to the profile page, hobbies become visible to others, and an email typed by its owner may be seen.
- Renaming takes effect everywhere at once, including on past events.
- Users who skip the step may never add hobbies, so S-06 would have nothing to recommend to them.
- If email confirmation is turned on later, sign-up falls back to the existing confirmation page and the profile step is not offered.

## Success Criteria (Summary)

- A new user can sign up, fill in or skip the profile, and reach the map on a phone.
- A neighbour can open that profile from an event and return to the event.
- Nobody can change another user's profile, and the app never reveals an account's email.
