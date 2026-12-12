# Map home view — nature theme and UI contract Implementation Plan

## Overview

Restyle the map home view (`/`) with the tweakcn **nature** preset through the token layer, fix the four confirmed charges (C1–C4 in `research.md`) using shared components, cover the 7-state matrix, and leave guards behind so the next view keeps to the contract: a kitchen sink at `/dev/ui`, a hardcoded-value scan in lint-staged and CI, and a UI block in `CLAUDE.md`.

## Current State Analysis

- Values live in `src/styles/global.css` (`:root` at `:5-38`, `.dark` at `:41-72`). `@theme inline` publishes them as `var(--…)` references, so the split shadcn expects is intact. The view files already use named token classes: the hardcoded-value scan finds 0 hits, and the counts are MapPage 8, CreateEventSheet 8, EventDetailsSheet 6, EventMap 5 (`research.md` Summary).
- The drift sits just outside the scan: pin colours hardcoded in `global.css:136-147` (C1), a hand-built sign-out button at `MapPage.astro:43` (C2), the tag pill built by hand 3 times (C3), and no empty or loading state (C4). C5 (`bg-cosmic` on the auth and profile pages) is deferred.
- No web font is loaded and the repo has no `--font-*` or `--shadow-*` tokens. Leaflet hardcodes its own font (`.leaflet-container`, `leaflet.css:275`) and a `white` popup (`leaflet.css:521-522`).
- The focus ring is drawn at 50% opacity: `outline-ring/50` in the base layer (`global.css:119`) and `ring-ring/50` in the shadcn components (e.g. `input.tsx:11`).
- There's no screenshot runner. The repo has Vitest only, with no Playwright. Middleware is default-deny (`src/middleware.ts:8-9`), so a new page needs a session with no allowlist change.

## Desired End State

On `/`, signed in, in light mode (the default; `.dark` is never switched on):
- Cream surfaces, warm brown text, green brand colour, Montserrat type and 0.5rem radius, all coming from the nature preset values in `:root`/`.dark`.
- Pins and Leaflet popups take their colours from tokens (`--pin`, `--popover`).
- The sign-out button and the tag chips and badges are repo components with a full-opacity focus ring.
- With zero upcoming events the map shows an empty-state card. While the map loads, a placeholder fills the map area. While an event is saving, the form fields and tags are disabled.
- `/dev/ui` shows every piece of the view in all 7 states.
- `npm run ui:scan` passes on the view files and fails on a literal.
- `CLAUDE.md` tells the next agent where the tokens and components live.

Verify with lint, `astro check`, tests, build and `ui:scan`, plus desktop and 390 px screenshots of `/` and `/dev/ui`.

### Key Discoveries:

- `@fontsource-variable/montserrat` (5.3.1) registers the family **`"Montserrat Variable"`**. The preset's `Montserrat, sans-serif` would not match it.
- At the repo's 50% opacity, the nature `--ring` reaches **2.01:1** against `--background`. At 100% it reaches 4.72:1 (both computed from `tweakcn-nature.json`). Visible focus needs ≥ 3:1, so the `/50` goes.
- `buttonVariants` is exported from `src/components/ui/button.tsx:50`, so Astro can use it without a React island.
- Leaflet's `.leaflet-popup-content-wrapper` and `.leaflet-popup-tip` set `background: white`. They have to be overridden in `global.css` for the popup to follow `--popover`.
- `CLAUDE.md:67` opens the `<!-- BEGIN @przeprogramowani/10x-cli -->` block, and the CLI rewrites it. The UI rules must go above it.

## What We're NOT Doing

- Restyling the auth, profile and confirm pages or removing `bg-cosmic` (C5, deferred: one view per change). They only need to stay readable.
- A dark-mode toggle. The `.dark` values are mapped but can't be seen, so dark mode is N/A in the matrix. The dark-mode contrast failures (destructive 2.67:1, accent-foreground 3.47:1) are recorded as deferred.
- Loading Merriweather or Source Code Pro (no view uses serif or mono).
- Pure-white surfaces (the user chose the preset's cream).
- Playwright or any screenshot test runner. The gate is a kitchen-sink page plus manual screenshots.
- The map popup clipping at the top edge (own change `map-popup-clipping`).
- Turning `z-[1000]` or `max-h-[85dvh]` into tokens (documented layout constraints, not colours or spacing).
- Removing the unused `LibBadge.astro`, and making the auth form fields shared (F9 in post-event-on-map).

## Implementation Approach

Contract before pixels. Phase 1 changes only the environment and the token layer, so the existing view re-themes without component edits, and the pin and Leaflet start reading tokens. Phase 2 swaps hand-built controls for repo components. Phase 3 fills in the states nobody designed, then builds the kitchen sink that shows them all and the guards that keep them.

The preset goes in with the user's CLI command (`npx shadcn@latest add https://tweakcn.com/r/themes/nature.json`), followed by a diff review against the token contract in Phase 1. The CLI doesn't know about this repo's font package or `--pin`, so the review is a required step, not optional.

After every visual phase: screenshot `/` at desktop (≈1280 px) and 390 px, and run `npm run ui:scan` (from Phase 3 on; before that, the `/10x-ui` grep).

## Critical Implementation Details

- **CLI output must be reviewed, not trusted.** `shadcn add` for a `registry:style` rewrites the CSS variables in `global.css`. After it runs, check that every colour in `@theme inline` is still a `var(--…)` reference. Raw values there break `.dark`. Also fix `--font-sans` to `"Montserrat Variable", sans-serif`, drop `--destructive-foreground` (nothing uses it), and keep `@custom-variant dark`, the `@layer base` rules and the pin and `.map-placing` rules below them intact. If the CLI mangles the file, map the values by hand from `tweakcn-nature.json` instead. Either way the file ends up the same.
- **The empty state must not lie on a load failure.** MapPage renders `events = []` both when there are no upcoming events and when the load failed (`MapPage.astro:19-33`). The empty-state card shows only on a successful load with zero events, so `EventMap` needs to know about the failure.

## Phase 1: Environment and token values (C1)

### Overview

Install the font and the two shadcn components. Apply the nature preset to the token source. Give the pin and Leaflet's chrome token-driven colours. Make the focus ring fully opaque. The view re-themes with no edits to view markup.

### Changes Required:

#### 1. Font and shadcn components

**File**: `package.json`, `package-lock.json`, `src/layouts/Layout.astro`, `src/components/ui/badge.tsx` (new), `src/components/ui/toggle.tsx` (new)

**Intent**: Self-host Montserrat (Latin + Latin-ext for Polish) and add the components Phase 2 needs, through the stack's own paths.

**Contract**: `npm i @fontsource-variable/montserrat`. Import it once, in `Layout.astro` (frontmatter `import "@fontsource-variable/montserrat";`). Run `npx shadcn@latest add badge toggle` so the files land in `src/components/ui/` with new-york styling. No other new dependencies, except `@radix-ui`/`radix-ui` pieces if shadcn pulls them in for Toggle.

#### 2. Nature preset values

**File**: `src/styles/global.css`

**Intent**: Replace the neutral starter values with the nature preset, keeping the contract where `:root`/`.dark` hold the values and `@theme inline` holds the references.

**Contract**:
- After `npx shadcn@latest add https://tweakcn.com/r/themes/nature.json`, the `:root` and `.dark` colour values equal `context/changes/map-home-ui/tweakcn-nature.json` (`cssVars.light` / `cssVars.dark`) for every existing name. `--radius: 0.5rem`.
- `--font-sans: "Montserrat Variable", sans-serif`. Font, shadow and tracking variables may be added. Every `--color-*` in `@theme inline` is a `var(--…)` reference. `--destructive-foreground` is absent.
- A source comment sits directly above `:root`, naming the preset URL, the raw copy path, the date 2026-12-12, and the local overrides (font name, `--pin`, `--pin-border`, the dropped `--destructive-foreground`).

#### 3. Pin and Leaflet chrome read tokens

**File**: `src/styles/global.css`

**Intent**: Remove the 5 pin literals and Leaflet's hardcoded font and popup colour, so the map follows the theme (C1).

**Contract**:
- New role tokens in `:root` and `.dark`: `--pin: var(--primary)` and `--pin-border: oklch(1 0 0)`. The literal is allowed here because this is the token source. Publish them as `--color-pin` and `--color-pin-border` in `@theme inline`.
- `.event-pin__dot` uses `var(--pin)`, `var(--pin-border)` and a preset shadow variable. `.event-pin--draft` derives its fill from `var(--pin)` (e.g. `color-mix(in oklch, var(--pin) 35%, transparent)`).
- `.leaflet-container` takes `font-family: var(--font-sans)`. `.leaflet-popup-content-wrapper` and `.leaflet-popup-tip` take `var(--popover)` / `var(--popover-foreground)`, and the wrapper takes `var(--radius)`.
- No hex, `rgb()` or raw `oklch()` remains in the pin or Leaflet rules.

#### 4. Full-opacity focus ring

**File**: `src/styles/global.css`, `src/components/ui/*.tsx`

**Intent**: The green ring at 50% gives 2.01:1, below the 3:1 needed for visible focus, so the focus indicator goes to full opacity on every shared control.

**Contract**: The base layer uses `outline-ring` (not `/50`). Every `ring-ring/50` in `src/components/ui/` becomes `ring-ring`, including the new badge and toggle. `grep -rn "ring-ring/50\|outline-ring/50" src` returns nothing.

### Success Criteria:

#### Automated Verification:

- Lint passes: `npm run lint`
- Types pass: `npx astro check`
- Unit tests pass: `npm test`
- Production build passes: `npm run build`
- `/10x-ui` hardcoded-value grep on `src/pages/index.astro src/components/map/*` returns 0 hits
- No half-opacity ring remains: `grep -rn "ring-ring/50\|outline-ring/50" src` returns nothing
- `global.css` pin and Leaflet rules contain no hex, `rgb(` or raw `oklch(` (grep on the lines after `/* Event map pin`)

#### Manual Verification:

- `/` at desktop and 390 px: cream surfaces, brown text, green "Dodaj wydarzenie", Montserrat (DevTools → Computed font = "Montserrat Variable"), green pins with a white border, cream popup
- Pins stay distinguishable against OSM green parks and streets. If not, tune `--pin` only, and record the value and the reason in the source comment
- Tab through the header and the "Dodaj wydarzenie" button: the ring is clearly visible
- `/auth/signin`, `/auth/signup` and `/profil/imie` are still readable (no white-on-cream text or invisible inputs). They are restyled later (C5)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: The view uses repo components (C2, C3)

### Overview

Replace the hand-built sign-out button and the three hand-built tag pills with repo components. Extract the popup content so the kitchen sink can render it without Leaflet.

### Changes Required:

#### 1. Sign-out button

**File**: `src/components/map/MapPage.astro`

**Intent**: The "Wyloguj" button gets the shared Button look and focus ring (C2).

**Contract**: The `<button type="submit">` keeps its form and markup but takes `class={buttonVariants({ variant: "outline", size: "sm" })}` imported from `@/components/ui/button`. No hand-written colour, border or padding classes remain on it.

#### 2. Shared tag display

**File**: `src/components/map/TagList.tsx` (new), `src/components/map/EventMap.tsx`, `src/components/map/EventDetailsSheet.tsx`

**Intent**: One component renders an event's tags in the popup and the details sheet (C3, display copies).

**Contract**: `TagList({ tags: TagSlug[] })` renders a `<ul>` of `<li>`, each with `<Badge variant="secondary">` and the label from `tagLabel()`. It renders nothing for an empty array. Both call sites drop their inline `bg-secondary rounded-full px-2 py-0.5 text-xs` markup.

#### 3. Selectable tag chips

**File**: `src/components/map/CreateEventSheet.tsx`

**Intent**: Tag selection uses the shadcn Toggle, which brings `aria-pressed`, focus and disabled states (C3, selectable copy).

**Contract**: Each chip is `<Toggle variant="outline" size="sm" pressed={selected} onPressedChange={() => toggleTag(slug)}>`. A `rounded-full` class is allowed for shape. The selected look comes from Toggle's own `data-[state=on]` classes, with no `bg-primary`/`bg-background` conditionals. The `fieldset` and `legend`, `FieldError` and the `aria-describedby` wiring stay.

#### 4. Popup content extracted

**File**: `src/components/map/EventPopupContent.tsx` (new), `src/components/map/EventMap.tsx`

**Intent**: The popup body can be rendered outside a Leaflet `<Popup>` (by the kitchen sink in Phase 3). Behaviour doesn't change.

**Contract**: `EventPopupContent({ event: EventDTO, onShowDetails: (e: EventDTO) => void })` renders the title, date, `TagList`, author and the "Szczegóły" Button. It must not import `leaflet` or `react-leaflet`. `EventMarker` renders it inside `<Popup>`.

### Success Criteria:

#### Automated Verification:

- Lint passes: `npm run lint`
- Types pass: `npx astro check`
- Unit tests pass: `npm test`
- Production build passes: `npm run build`
- Hardcoded-value grep on `src/pages/index.astro src/components/map/*` returns 0 hits
- No hand-built pills remain: `grep -rn "rounded-full px-2 py-0.5\|rounded-full border px-3" src/components/map` returns nothing
- `EventPopupContent.tsx` does not import Leaflet: `grep -n "leaflet" src/components/map/EventPopupContent.tsx` returns nothing

#### Manual Verification:

- `/` at desktop and 390 px: "Wyloguj" matches the other outline buttons; popup and details-sheet tags look identical
- In the create sheet: click and Space/Enter toggle a tag; the selected tag is visibly different; the screen reader / DevTools shows `aria-pressed` changing
- Tab reaches "Wyloguj" and every tag chip with a visible ring
- Creating an event with tags still works end to end (the pin appears, its popup lists the tags)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: States, visual gate and guard (C4)

### Overview

Add the missing empty and loading states and the disabled-while-saving state. Then build the kitchen sink that shows the view in all 7 states, and the scan script and rule that keep the contract.

### Changes Required:

#### 1. Empty state

**File**: `src/components/map/MapEmptyState.tsx` (new), `src/components/map/EventMap.tsx`, `src/components/map/MapPage.astro`

**Intent**: A user who lands on a map with no upcoming events is told so and pointed to "Dodaj wydarzenie" (C4).

**Contract**:
- `EventMap` gains the prop `loadFailed?: boolean`, which MapPage passes.
- `MapEmptyState` renders when `events.length === 0 && !loadFailed && create.status === "idle"`. It's a card at the top of the map using `bg-card text-card-foreground`, border and shadow tokens, above the map with the existing `z-[1000]` layer.
- The card has `role="status"`. Its wrapper is `pointer-events-none`, so the map stays draggable under it.
- Copy (Polish): "Brak nadchodzących wydarzeń w okolicy." and "Dodaj pierwsze — kliknij „Dodaj wydarzenie”."
- The card disappears when the first event is added (`events.length` becomes 1).

#### 2. Loading state

**File**: `src/components/map/MapLoading.astro` (new), `src/components/map/MapPage.astro`

**Intent**: While the map island loads, a placeholder fills the map area instead of a bare line of text, with no layout jump (C4).

**Contract**: `MapLoading` (prop `initialOpenEvent?: EventDTO`) fills `h-full` with `bg-muted` and `motion-safe:animate-pulse`. It keeps the existing centred content: the event title and author when `initialOpenEvent` is set, and "Ładowanie mapy…" with `role="status"`. MapPage's `slot="fallback"` renders it.

#### 3. Disabled while saving

**File**: `src/components/map/CreateEventSheet.tsx`

**Intent**: The user can't change the form while the event is saving (the disabled state, C3 remainder).

**Contract**: While `submitting`, the title, description and date fields and every tag Toggle get `disabled`. Save and Cancel are already disabled (`:169,172`). Export `FieldError` and `CreateEventForm` for the kitchen sink. Their behaviour doesn't change.

#### 4. Map notices extracted

**File**: `src/components/map/MapNotice.astro` (new), `src/components/map/MapPage.astro`

**Intent**: The two error banners become one component the kitchen sink can render.

**Contract**: `MapNotice` (slot content) renders the existing `<p role="alert">` with `bg-destructive/10 text-destructive`. MapPage uses it for both `notice` and `loadFailed`.

#### 5. Kitchen sink

**File**: `src/pages/dev/ui.astro` (new)

**Intent**: One page shows every piece of the map view in all 7 states side by side. It's the visual gate and review evidence. It's **dev-only** (user decision, 2026-12-12): it exists on `npm run dev` and returns 404 in any production build. It's still behind the normal login, because the middleware runs first.

**Contract**: The frontmatter's first statement is `if (!import.meta.env.DEV) return new Response(null, { status: 404 });`, which Vite replaces at build time, so production never renders the page. To check it on a phone, use the local dev server with `--host`. The page uses `Layout`, has the title "Stany widoku mapy", and uses static fixture `EventDTO`s defined in the page. Its sections map to the matrix below. Interactive React pieces use `client:load`. It contains no hardcoded colours (it is in `ui:scan` scope). It's linked from nowhere in the UI.

| State | What the kitchen sink shows |
|---|---|
| default | header with "Wyloguj"; Button variants; TagList; EventPopupContent with a fixture; CreateEventForm empty |
| hover | the same controls (hover by pointer), with token-driven `hover:` classes |
| focus-visible | a note "Tab through this section" above the controls; every control shows the full-opacity ring |
| disabled | Buttons, Input and tag Toggles with `disabled`; CreateEventForm with `submitting` |
| error | MapNotice (load failure and unknown event); Input with `aria-invalid` and FieldError; the placing-banner error text |
| empty | MapEmptyState |
| loading | MapLoading, both with and without `initialOpenEvent` |

Dark mode: N/A. `.dark` is never switched on, as noted on the page.

#### 6. Hardcoded-value scan

**File**: `scripts/ui-scan.mjs` (new), `package.json`, `.github/workflows/ci.yml`

**Intent**: A failing check enforces "no literal colours, palette classes or px/rem arbitrary values" on the cleaned view. A rule alone wouldn't hold.

**Contract**:
- Dependency-free Node script using the `/10x-ui` regex.
- Default scope: `src/pages/index.astro`, `src/pages/dev/ui.astro`, and `src/components/map/**/*.{ts,tsx,astro}` (via `fs.readdirSync(…, { recursive: true })`). When given file arguments, it scans only those inside that scope.
- It prints each hit as `path:line: text` and exits 1 on any hit, 0 otherwise. Never run it on `src/styles/global.css`.
- `package.json`: `"ui:scan": "node scripts/ui-scan.mjs"`, plus a lint-staged entry for `src/components/map/**/*.{ts,tsx,astro}` and `src/pages/{index,dev/ui}.astro` running `node scripts/ui-scan.mjs`.
- `ci.yml` `ci` job: `- run: npm run ui:scan` after `npm run lint`.

#### 7. Agent rule

**File**: `CLAUDE.md`

**Intent**: The next agent knows where tokens and components live and doesn't reintroduce literals or half-opacity rings.

**Contract**: A new `## UI` section **above** the `<!-- BEGIN @przeprogramowani/10x-cli -->` line (`CLAUDE.md:67`). It states:
- tokens live in `src/styles/global.css`: values in `:root`/`.dark` (tweakcn nature preset; raw copy in `context/archive/…/map-home-ui/` once archived), published via `@theme inline` as `var()` references only;
- components live in `src/components/ui/`: check there before creating one, and add missing ones with `npx shadcn@latest add <name>`;
- views use no literal colours, Tailwind palette classes or px/rem arbitrary values; use role tokens, and `--pin` for map markers;
- focus rings stay full opacity (`ring-ring`, `outline-ring`);
- `npm run ui:scan` enforces this on the map view; extend its scope when another view is cleaned;
- the kitchen sink is `/dev/ui` (dev server only, 404 in production); add a state there when the map view gains one.

No existing rule invites one-off values, so nothing needs removing.

### Success Criteria:

#### Automated Verification:

- Lint passes: `npm run lint`
- Types pass: `npx astro check`
- Unit tests pass: `npm test`
- Production build passes: `npm run build`
- `npm run ui:scan` exits 0 on the view scope
- `ui:scan` fails on a literal: `echo 'const c = "bg-blue-500";' > src/components/map/__scan_probe.tsx && node scripts/ui-scan.mjs src/components/map/__scan_probe.tsx; test $? -eq 1; rm src/components/map/__scan_probe.tsx`
- `ci.yml` contains the `npm run ui:scan` step, and `package.json` has the `ui:scan` script and lint-staged entry
- The `CLAUDE.md` UI section sits before the `BEGIN @przeprogramowani/10x-cli` marker (`grep -n "## UI\|BEGIN @przeprogramowani" CLAUDE.md` shows `## UI` first)

#### Manual Verification:

- `/dev/ui` at desktop and 390 px shows all 7 states from the matrix; screenshots saved as review evidence
- Tabbing through `/dev/ui` shows a visible ring on every control (Wyloguj, Buttons, Inputs, Textarea, tag Toggles, "Szczegóły")
- `/` with zero upcoming events (local DB): the empty card shows, the map still drags under it, and the card disappears after adding an event
- `/` with the load forced to fail (e.g. Supabase stopped): only the error banner shows, with no empty card
- Throttled network (DevTools "Slow 4G"): the loading placeholder fills the map area, and the map replaces it without a layout jump
- During save, the fields and tags can't be changed
- Signed out, `/dev/ui` redirects to `/auth/signin`
- Production build (`npm run build && npm run preview`), signed in: `/dev/ui` returns 404

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to `/10x-impl-review`.

---

## Testing Strategy

### Unit Tests:

- None new: the changed logic is presentational, and the repo's Vitest setup covers `src/lib/**` (no component test environment). The one non-visual predicate, the empty-state condition, is checked manually and in the kitchen sink.

### Integration Tests:

- `ui:scan` probe (Phase 3 automated) proves the guard fails on a literal.
- CI's existing `smoke` job runs against the production preview on the PR. It covers the font dependency not breaking the build or auth flow.

### Manual Testing Steps:

1. Phase 1: screenshot `/` at desktop and 390 px; check the font in DevTools; tab through the header and FAB; open the auth pages.
2. Phase 2: open the popup and the details sheet and compare the tags; create an event with tags using the keyboard only.
3. Phase 3: `/dev/ui` screenshots at both widths; zero-event and load-failure runs of `/`; slow-network load; save in progress.

## Performance Considerations

The variable Montserrat files are self-hosted and split by `unicode-range` (Latin and Latin-ext load on demand). Expect about 30–60 KB on first visit, cached after that. No other runtime cost.

## Migration Notes

Not applicable: no data or schema changes. Rollback = revert the branch.

## References

- Research and charges: `context/changes/map-home-ui/research.md`
- Preset raw values: `context/changes/map-home-ui/tweakcn-nature.json`
- Change identity and UI contract: `context/changes/map-home-ui/change.md`
- Stacking pattern for map overlays: `context/archive/2026-12-04-post-event-on-map/plan.md:83`
- Shared button styles: `src/components/ui/button.tsx:50`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Environment and token values (C1)

#### Automated

- [x] 1.1 Lint passes: `npm run lint` — ae923da
- [x] 1.2 Types pass: `npx astro check` — ae923da
- [x] 1.3 Unit tests pass: `npm test` — ae923da
- [x] 1.4 Production build passes: `npm run build` — ae923da
- [x] 1.5 `/10x-ui` hardcoded-value grep on `src/pages/index.astro src/components/map/*` returns 0 hits — ae923da
- [x] 1.6 No half-opacity ring remains: `grep -rn "ring-ring/50\|outline-ring/50" src` returns nothing — ae923da
- [x] 1.7 `global.css` pin and Leaflet rules contain no hex, `rgb(` or raw `oklch(` — ae923da

#### Manual

- [x] 1.8 `/` at desktop and 390 px shows the nature theme (cream, brown, green, Montserrat, green pins, cream popup) — ae923da
- [x] 1.9 Pins stay distinguishable against OSM green parks and streets (tune `--pin` only if needed) — ae923da
- [x] 1.10 Tab through header and "Dodaj wydarzenie": ring clearly visible — ae923da
- [x] 1.11 Auth and profile pages still readable — ae923da

### Phase 2: The view uses repo components (C2, C3)

#### Automated

- [x] 2.1 Lint passes: `npm run lint` — 63e3b2c
- [x] 2.2 Types pass: `npx astro check` — 63e3b2c
- [x] 2.3 Unit tests pass: `npm test` — 63e3b2c
- [x] 2.4 Production build passes: `npm run build` — 63e3b2c
- [x] 2.5 Hardcoded-value grep on `src/pages/index.astro src/components/map/*` returns 0 hits — 63e3b2c
- [x] 2.6 No hand-built pills remain in `src/components/map` — 63e3b2c
- [x] 2.7 `EventPopupContent.tsx` does not import Leaflet — 63e3b2c

#### Manual

- [x] 2.8 "Wyloguj" matches outline buttons; popup and sheet tags identical (desktop and 390 px) — 63e3b2c
- [x] 2.9 Tag chips toggle by click and keyboard; `aria-pressed` changes — 63e3b2c
- [x] 2.10 Tab reaches "Wyloguj" and every tag chip with a visible ring — 63e3b2c
- [x] 2.11 Creating an event with tags still works end to end — 63e3b2c

### Phase 3: States, visual gate and guard (C4)

#### Automated

- [x] 3.1 Lint passes: `npm run lint` — 3ee5ec0
- [x] 3.2 Types pass: `npx astro check` — 3ee5ec0
- [x] 3.3 Unit tests pass: `npm test` — 3ee5ec0
- [x] 3.4 Production build passes: `npm run build` — 3ee5ec0
- [x] 3.5 `npm run ui:scan` exits 0 on the view scope — 3ee5ec0
- [x] 3.6 `ui:scan` fails on a literal (probe file exits 1) — 3ee5ec0
- [x] 3.7 `ci.yml` has the `ui:scan` step; `package.json` has the script and lint-staged entry — 3ee5ec0
- [x] 3.8 `CLAUDE.md` UI section sits before the 10x-cli BEGIN marker — 3ee5ec0

#### Manual

- [x] 3.9 `/dev/ui` at desktop and 390 px shows all 7 states; screenshots saved — 3ee5ec0
- [x] 3.10 Tabbing `/dev/ui` shows a visible ring on every control — 3ee5ec0
- [x] 3.11 Zero events on `/`: empty card shows, map drags under it, card disappears after adding an event — 3ee5ec0
- [x] 3.12 Forced load failure on `/`: only the error banner, no empty card — 3ee5ec0
- [x] 3.13 Slow network: loading placeholder fills the map area, no layout jump — 3ee5ec0
- [x] 3.14 During save, fields and tags can't be changed — 3ee5ec0
- [x] 3.15 Signed out, `/dev/ui` redirects to `/auth/signin` — 3ee5ec0
- [x] 3.16 Production preview, signed in: `/dev/ui` returns 404 — 3ee5ec0
