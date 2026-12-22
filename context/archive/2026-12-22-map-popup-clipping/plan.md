# Map Popup Clipping Implementation Plan

## Overview

Popups of pins near the edge of the map are cut off because the map is pulled back inside the Włochy bounds right after Leaflet pans to fit them. Lift the bounds while a popup is open and restore them when it closes.

## Current State Analysis

`EventMap` passes `maxBounds={MAX_BOUNDS}` and `maxBoundsViscosity={1}` to `MapContainer`. Leaflet's popup auto-pan does run, but its `moveend` triggers `_panInsideMaxBounds`, which pans back. On large screens the view is bigger than the bounds (at zoom 12 Włochy is about 495 × 546 px), so Leaflet forces the map to stay centred on them.

The cause was found by reading the Leaflet 1.9.4 source; it has not been reproduced in a browser yet.

## Desired End State

Clicking any pin shows its whole popup without dragging, provided the map area is larger than the popup. The map stays there until the popup closes, then slides back to Włochy. With no popup open, the map behaves as before.

### Key Discoveries:

- `src/components/map/EventMap.tsx:58-65`: the bounds are set once, as `MapContainer` props.
- `leaflet-src.js:3559` (`setMaxBounds`): `null` removes the `moveend` enforcement; setting bounds again pans back inside them.
- `leaflet-src.js:10217` (`Popup.openOn`): the previous popup is removed before the next one is added, so `popupclose` fires just before `popupopen`.
- `leaflet-src.js:13790`: dragging reads `options.maxBounds` at each drag start, so lifting the bounds also frees dragging.
- `PlacementHandler` in `EventMap.tsx` is the pattern for a `useMapEvents` child.

## What We're NOT Doing

- Lower viscosity: it only affects dragging, not the pull-back.
- Static padding of the bounds: the amount needed depends on screen size and zoom.
- Opening popups below the pin: Leaflet 1.9.4 has no built-in option for it.
- Changes to popup design, `AREA_BOUNDS`, zoom levels or event validation.
- A new unit test: the fix is Leaflet event wiring and the repo has no browser test setup.
- Limiting dragging while a popup is open: the user accepted free dragging, with the map sliding back on close.

## Implementation Approach

A small child component of `MapContainer` listens for `popupopen` and `popupclose` and switches the map's max bounds.

## Critical Implementation Details

- **Timing & lifecycle**: restore on a zero-delay timer that `popupopen` cancels. An immediate restore on pin-to-pin switching would start a pan that competes with the next popup's auto-pan. Clear the timer on unmount.

## Phase 1: Fix and verify

### Overview

Lift the bounds while a popup is open, and correct the known-issue notes.

### Changes Required:

#### 1. Map bounds

**File**: `src/components/map/EventMap.tsx`

**Intent**: Let the popup auto-pan move past the Włochy bounds and stay there until the popup closes.

**Contract**: A null-rendering component inside `MapContainer`, using `useMapEvents`. `popupopen` cancels a pending restore and calls `map.setMaxBounds(null)`; `popupclose` schedules `map.setMaxBounds(MAX_BOUNDS)`. `MapContainer` props are unchanged.

#### 2. Known-issue notes

**File**: `context/foundation/roadmap.md`, `context/foundation/investor-demo-polish.md`

**Intent**: Mark the issue fixed and record the actual cause.

**Contract**: The popup-clipping entry in "Known Issues" and item 4 in Tier 1.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Type checking passes: `npx astro check`
- Unit tests pass: `npm test`
- UI scan passes: `npm run ui:scan`
- Local-env build passes: `CLOUDFLARE_ENV=local npm run build`

#### Manual Verification:

- Desktop, zoom 11, 12 and 14: popups for pins near the top, left and right edges are fully visible and stay put
- Closing by ×, map click and Escape returns the map to Włochy, and pin-to-pin switching does not bounce
- A newly created event near the top edge opens a fully visible popup
- Phone: popups, the details sheet and placing a new event still work

**Implementation Note**: After automated verification passes, pause for manual confirmation from the human.

---

## Testing Strategy

### Unit Tests:

- None added; the existing suite must stay green.

### Manual Testing Steps:

1. On a desktop-size window, open a pin near the top edge at each listed zoom level.
2. Switch directly to another pin, then close the popup in each of the three ways.
3. Create an event near the top edge and check its popup.
4. Repeat the basics on a phone.

## References

- Known issue: `context/foundation/roadmap.md` ("Known Issues")
- Backlog item: `context/foundation/investor-demo-polish.md` (Tier 1, item 4)
- Similar implementation: `PlacementHandler` in `src/components/map/EventMap.tsx`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Fix and verify

#### Automated

- [x] 1.1 Linting passes: `npm run lint` — 558d8c5
- [x] 1.2 Type checking passes: `npx astro check` — 558d8c5
- [x] 1.3 Unit tests pass: `npm test` — 558d8c5
- [x] 1.4 UI scan passes: `npm run ui:scan` — 558d8c5
- [x] 1.5 Local-env build passes: `CLOUDFLARE_ENV=local npm run build` — 558d8c5

#### Manual

- [x] 1.6 Desktop, zoom 11, 12 and 14: popups for pins near the top, left and right edges are fully visible and stay put — 558d8c5
- [x] 1.7 Closing by ×, map click and Escape returns the map to Włochy, and pin-to-pin switching does not bounce — 558d8c5
- [x] 1.8 A newly created event near the top edge opens a fully visible popup — 558d8c5
- [x] 1.9 Phone: popups, the details sheet and placing a new event still work — 558d8c5
