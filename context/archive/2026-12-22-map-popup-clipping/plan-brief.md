# Map Popup Clipping — Plan Brief

> Full plan: `context/changes/map-popup-clipping/plan.md`

## What & Why

Popups of pins near the edge of the map are cut off on desktop, and dragging the map to reveal them snaps back. This will show in a demo on a projector.

## Starting Point

Leaflet already pans to fit a popup, but `maxBounds` in `EventMap.tsx` pulls the map back as soon as that pan ends. On large screens the map is held centred on Włochy.

## Desired End State

Clicking any pin shows its whole popup straight away. The map stays there until the popup closes, then slides back to Włochy.

## Key Decisions Made

| Decision                   | Choice                                  | Why                                                                |
| -------------------------- | --------------------------------------- | ------------------------------------------------------------------ |
| How to make room           | Lift the bounds while a popup is open   | Works at every screen size and zoom, unlike padding or viscosity   |
| Dragging with a popup open | Free, slides back on close              | Accepted by the user; keeps the fix small                          |
| Switching between pins     | Restore the bounds on a cancelled timer | Avoids a bounce between two popups                                 |
| Testing                    | Manual browser checks                   | The fix is Leaflet event wiring and there is no browser test setup |

## Scope

**In scope:** `EventMap.tsx`, and correcting the two known-issue notes.

**Out of scope:** popup design, area bounds, zoom levels, event validation, opening popups below the pin.

## Architecture / Approach

A small child of `MapContainer` listens for `popupopen` and `popupclose` and switches the map's max bounds.

## Phases at a Glance

| Phase             | What it delivers                      | Key risk                                      |
| ----------------- | ------------------------------------- | --------------------------------------------- |
| 1. Fix and verify | Fully visible popups, corrected notes | Pan animations competing on pin-to-pin switch |

**Prerequisites:** none
**Estimated effort:** one phase, one small code change

## Open Risks & Assumptions

- The cause comes from reading the Leaflet source, not from a browser reproduction.
- A popup taller than the map area (such as a phone held sideways) still cannot fit.

## Success Criteria (Summary)

- Popups near any edge are fully visible without dragging.
- The map returns to Włochy when the popup closes.
- Phone use, the details sheet and placing events are unaffected.
