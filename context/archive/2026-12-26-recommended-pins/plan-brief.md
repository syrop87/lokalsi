# Recommended Pins — Plan Brief

> Full plan: `context/changes/recommended-pins/plan.md`

## What & Why

Events that match one of the viewer's hobbies get a distinct pin on the map. This is the product's domain rule (FR-015): a newcomer should see at a glance which events are about their hobbies.

## Starting Point

Events already carry tags and profiles already store hobbies, from the same fixed list. The map does not read the viewer's profile, and all event pins look the same.

## Desired End State

A matching event has an amber pin with a white star, and its popup says "Pasuje do Twoich hobby". Everything else on the map looks as it does today.

## Key Decisions Made

| Decision             | Choice                      | Why (1 sentence)                                         |
| -------------------- | --------------------------- | -------------------------------------------------------- |
| Pin look             | Amber with a white star     | The difference does not rely on colour alone.            |
| Explanation          | Badge in the popup          | It says in words what the star means.                    |
| Viewer's own events  | Marked when they match      | The PRD applies the rule to every upcoming event.        |
| No hobbies set       | Plain pins, no hint         | Keeps the slice small.                                   |
| Hobbies fail to load | Log it and show plain pins  | The map still works without recommendations.             |
| Where matching runs  | In the map, while rendering | New events are marked without a reload or an API change. |

## Scope

**In scope:**

- Matching rule with unit tests
- Loading the viewer's hobbies on both map routes
- Recommended pin, accessible marker names, popup badge and `/dev/ui` states

**Out of scope:**

- Ranking, filtering and a map legend
- A marker in the details sheet
- A hint for users without hobbies, or a notice when hobbies fail to load
- Live updates when hobbies change in another tab

## Architecture / Approach

`MapPage.astro` loads events and hobbies in parallel, each with its own error handling, and passes both to `EventMap`. `EventMap` calls the pure `isRecommended(eventTags, hobbies)` for each event to pick the pin and the badge.

## Phases at a Glance

| Phase                     | What it delivers                              | Key risk                                      |
| ------------------------- | --------------------------------------------- | --------------------------------------------- |
| 1. Matching rule and data | Tested rule, and hobbies delivered to the map | A hobbies failure must not hide the events    |
| 2. Pin and popup          | Star pin, accessible name and badge           | The pin must be easy to tell apart on a phone |

**Prerequisites:** S-02 and S-03 (both done); Docker with local Supabase for the smoke test and manual checks.
**Estimated effort:** small, two short phases with a manual check after each.

## Open Risks & Assumptions

- The exact amber is chosen during Phase 2 and needs a check against the map tiles.
- `inne` never produces a match, as the PRD states.

## Success Criteria (Summary)

- A user with hobby `joga` sees `joga` events starred, and `szachy` and `inne` events plain.
- A new matching event is starred without a reload.
- Without hobbies, the map looks as it does today.
