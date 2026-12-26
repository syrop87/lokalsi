# Recommended Pins Implementation Plan

## Overview

Mark upcoming events that share a tag with one of the viewer's hobbies with a distinct map pin (roadmap S-06, PRD FR-015, US-01), so a newcomer sees at a glance which events are about their hobbies.

## Current State Analysis

- Events reach the map with their tags (`EventDTO.tags`), and profiles store hobbies (`ProfileDTO.hobbies`). Both use the slugs in `src/lib/tags.ts`; `HOBBY_TAG_SLUGS` leaves out `inne`.
- `MapPage.astro` loads events only and never reads the viewer's profile.
- Every saved event uses the same `eventPinIcon`, and markers have no accessible name.
- No migration, API or access-rule change is needed: a user can already read their own profile.

## Desired End State

On `/` and `/wydarzenia/<id>`, each event with a tag matching a viewer's hobby has an amber pin with a white star, and its popup shows a "Pasuje do Twoich hobby" badge. All other events look as they do today. Verify with an account whose hobby is `joga` and events tagged `joga`, `szachy` and `inne`.

### Key Discoveries:

- `src/components/map/MapPage.astro` is shared by both map routes, so one load covers them.
- `getProfile` (`src/lib/services/profiles.ts:40`) already returns hobbies; it returns null when there is no profile row.
- `src/components/map/EventMap.tsx` appends created events to state, so choosing the icon during render also covers new events.
- `src/components/map/eventPin.ts` holds the Leaflet icons; pin styles live in `src/styles/global.css` under `.event-pin`.
- Leaflet sets the `title` option on any icon element, but `alt` only on `<img>` icons. These pins are `divIcon`s, so the accessible name must use `title`.

## What We're NOT Doing

- Ranking, filtering or a map legend.
- A marker in the event details sheet.
- A hint to users without hobbies: they see plain pins only.
- A visible notice when hobbies fail to load.
- Live updates when hobbies change in another tab; a reload picks them up.
- Excluding the viewer's own events: they are marked when they match, as the PRD says "every upcoming event".

## Implementation Approach

A small pure function owns the matching rule. The server loads the viewer's hobbies next to the events and passes them to the map island, which applies the rule to each event while rendering. Nothing about recommendations is stored or added to `EventDTO`.

## Critical Implementation Details

- **State sequencing**: the events and hobbies loads run in parallel but must fail separately. A shared `Promise.all` rejection would hide the events when only the hobbies fail.
- **User experience spec**: `/dev/ui` renders on the server, where importing Leaflet fails because it needs `window`. Pin markup shown there must come from a module that does not import `leaflet`.

## Phase 1: Matching rule and data

### Overview

Add the tested rule and deliver the viewer's hobbies to the map island. Nothing changes visually.

### Changes Required:

#### 1. Matching rule

**File**: `src/lib/recommendation.ts`

**Intent**: Keep the product's domain rule in one testable place.

**Contract**: `isRecommended(eventTags: readonly TagSlug[], hobbies: readonly TagSlug[]): boolean`. True when at least one slug is in both lists; `inne` never matches, even if it is in both. No `astro:*` imports.

#### 2. Unit tests

**File**: `src/lib/recommendation.test.ts`

**Intent**: Pin down the rule's boundaries.

**Contract**: Cases for one match, several matches, no match, no hobbies, no tags, `inne` in both lists, and `inne` alongside a real match.

#### 3. Load the viewer's hobbies

**File**: `src/components/map/MapPage.astro`

**Intent**: Load the signed-in user's hobbies in parallel with the events, and pass them to the map.

**Contract**: Uses `getProfile` with `Astro.locals.user.id`; hobbies default to `[]` for a missing user, profile or client. A failure is logged with `console.error` and leaves both `events` and `loadFailed` untouched.

#### 4. Map prop

**File**: `src/components/map/EventMap.tsx`

**Intent**: Accept the hobbies, ready for Phase 2.

**Contract**: New required prop `hobbies: TagSlug[]` on `EventMapProps`.

### Success Criteria:

#### Automated Verification:

- Unit tests pass, including the recommendation rule: `npm test`
- Linting passes: `npm run lint`
- Type checking passes: `npx astro check`
- Local-env build passes: `CLOUDFLARE_ENV=local npm run build`
- Smoke test passes against the local-env preview with local Supabase: `npm run smoke`

#### Manual Verification:

- The map and a shared event link look and work as before

**Implementation Note**: After the automated checks pass, pause for manual confirmation before the next phase. Before running smoke, confirm that `dist/server/.dev.vars` points at 127.0.0.1 (see `context/foundation/lessons.md`).

---

## Phase 2: Pin and popup

### Overview

Show recommended events with a distinct pin, an accessible name and a popup badge.

### Changes Required:

#### 1. Pin colour and style

**File**: `src/styles/global.css`

**Intent**: Give recommended pins their own amber colour and a white star, so the difference does not rely on colour alone.

**Contract**: New role token `--pin-recommended` in `:root` and `.dark`, published as `--color-pin-recommended` in `@theme inline`. New `.event-pin--recommended` styles: amber background, with an upright star in `--pin-border` (the dot itself is rotated by -45deg). Choose an amber with at least 3:1 contrast against the white star.

#### 2. Recommended icon

**File**: `src/components/map/eventPin.ts`, `src/components/map/pinMarkup.ts` (new)

**Intent**: Add the recommended icon, with its markup shared with `/dev/ui`.

**Contract**: `recommendedPinIcon` has the same `iconSize`, `iconAnchor` and `popupAnchor` as `eventPinIcon`, with class `event-pin event-pin--recommended`. `pinMarkup.ts` exports the pin HTML and does not import `leaflet`. The star is decorative (`aria-hidden`).

#### 3. Marker choice and accessible name

**File**: `src/components/map/EventMap.tsx`

**Intent**: Apply the rule to each event while rendering, so events created in this session are marked without a reload.

**Contract**: `EventMarker` receives `recommended: boolean` from `isRecommended(event.tags, hobbies)` and picks the icon from it. The marker `title` is the event title, followed by " – pasuje do Twoich hobby" when recommended. The draft pin is unchanged.

#### 4. Popup badge

**File**: `src/components/map/EventPopupContent.tsx`

**Intent**: Explain the star in words.

**Contract**: New optional prop `recommended?: boolean`; when true, shows the existing `Badge` component with "Pasuje do Twoich hobby".

#### 5. Kitchen sink

**File**: `src/pages/dev/ui.astro`

**Intent**: Show the new states next to the existing ones.

**Contract**: The default section shows the plain and recommended pins, and a popup with the badge.

### Success Criteria:

#### Automated Verification:

- Unit tests pass: `npm test`
- Linting passes: `npm run lint`
- UI token scan passes: `npm run ui:scan`
- Type checking passes: `npx astro check`
- Local-env build passes: `CLOUDFLARE_ENV=local npm run build`

#### Manual Verification:

- With hobby `joga`, a `joga` event has the star pin and badge, while `szachy` and `inne` events are plain
- A newly created event with a matching tag gets the star pin without a reload
- After removing the hobby and reloading, the event has a plain pin and no badge
- Plain and recommended pins are easy to tell apart at phone width
- `/dev/ui` shows both pins and the badge (run `npm run dev:local` in your own terminal)

**Implementation Note**: After the automated checks pass, pause for manual confirmation before closing the change.

---

## Testing Strategy

### Unit Tests:

- The matching rule and its boundaries, in `src/lib/recommendation.test.ts`.

### Integration Tests:

- No new ones. The existing smoke test covers the map page's server render and the profile API.

### Manual Testing Steps:

1. Set `joga` as the only hobby in `/profil`.
2. Open the map with events tagged `joga`, `szachy` and `inne`; compare pins and popups.
3. Create another `joga` event and check its pin before reloading.
4. Open a shared link to the `joga` event, close the sheet and check the pin.
5. Clear the hobbies, reload and check that every pin is plain.

## Performance Considerations

One extra primary-key read per map page load, in parallel with the events query. Matching compares at most 16 tags with 15 hobbies per event.

## Migration Notes

None. The change can be rolled back by reverting its commits.

## References

- Roadmap item: `context/foundation/roadmap.md` (S-06)
- Domain rule: `context/foundation/prd.md` (FR-015 and the business logic section)
- Similar implementation: draft pin in `src/components/map/eventPin.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Matching rule and data

#### Automated

- [x] 1.1 Unit tests pass, including the recommendation rule: `npm test` — 45dad4e
- [x] 1.2 Linting passes: `npm run lint` — 45dad4e
- [x] 1.3 Type checking passes: `npx astro check` — 45dad4e
- [x] 1.4 Local-env build passes: `CLOUDFLARE_ENV=local npm run build` — 45dad4e
- [x] 1.5 Smoke test passes against the local-env preview with local Supabase: `npm run smoke` — 45dad4e

#### Manual

- [x] 1.6 The map and a shared event link look and work as before — 45dad4e

### Phase 2: Pin and popup

#### Automated

- [x] 2.1 Unit tests pass: `npm test` — 2d3b548
- [x] 2.2 Linting passes: `npm run lint` — 2d3b548
- [x] 2.3 UI token scan passes: `npm run ui:scan` — 2d3b548
- [x] 2.4 Type checking passes: `npx astro check` — 2d3b548
- [x] 2.5 Local-env build passes: `CLOUDFLARE_ENV=local npm run build` — 2d3b548

#### Manual

- [x] 2.6 With hobby `joga`, a `joga` event has the star pin and badge, while `szachy` and `inne` events are plain — 2d3b548
- [x] 2.7 A newly created event with a matching tag gets the star pin without a reload — 2d3b548
- [x] 2.8 After removing the hobby and reloading, the event has a plain pin and no badge — 2d3b548
- [x] 2.9 Plain and recommended pins are easy to tell apart at phone width — 2d3b548
- [x] 2.10 `/dev/ui` shows both pins and the badge (run `npm run dev:local` in your own terminal) — 2d3b548
