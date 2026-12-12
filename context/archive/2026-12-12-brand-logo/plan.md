# Brand logo Implementation Plan

## Overview

Put the finished Lokalsi brand assets (handshake-pin mark and the Nunito Black wordmark, already in `public/brand/`) into the app. This means a favicon set with brand-green browser chrome, and the lockup in the map header in place of the plain "Lokalsi" text. Source: investor-demo-polish backlog item 5 (plus the `theme-color` part of item 11).

## Current State Analysis

- `public/brand/` holds five final SVGs (mark, mark-on-green, lockup 263×64, lockup-on-green, wordmark) with literal hex fills. The wordmark is outlined to paths, so no font is loaded. `context/changes/brand-logo/outline-wordmark.py` regenerates them.
- `public/favicon.png` is still the starter's. `src/layouts/Layout.astro:18` links only that file, and there is no `theme-color` meta.
- The header is text: `src/components/map/MapPage.astro:41` (`<span class="text-lg font-bold">Lokalsi</span>`), mirrored in the `/dev/ui` default state at `src/pages/dev/ui.astro:60`.
- `src/middleware.ts:9-10` is default-deny. `/favicon.png` is the only public static file by name, and `/_astro/` is the only public prefix.
- `scripts/ui-scan.mjs:12-13` scans `src/pages/index.astro`, `src/pages/dev/ui.astro` and `src/components/map/**`. It does not check files in `public/`.
- `.dark` is never switched on (`src/pages/dev/ui.astro:51`), so a static colour asset loses nothing today.
- `sharp` resolves from the repo's `node_modules` (transitive), so PNGs can be rendered without adding a dependency.

## Desired End State

- Browser tabs show the green handshake pin (SVG where supported, 32 px PNG fallback). Adding the page to an iOS home screen shows the pin on cream. Mobile browser chrome is brand green (`#2E7D32`).
- The map header (on `/` and `/wydarzenia/[id]`) shows the full lockup (mark and "lokalsi") at 32 px tall on every screen width. It links to `/`.
- Anonymous visitors (sign-in page) get the icons with status 200, not a redirect to sign-in.
- `npm run lint`, `ui:scan`, `astro check`, `npm test`, `npm run build` and `npm run smoke` all pass.

### Key Discoveries:

- `src/middleware.ts:10`: `PUBLIC_PATHS_EXACT` already lists `/favicon.png`. New icon paths and `/brand/` need the same treatment, or dev and any Worker-routed request redirects anonymous users.
- `scripts/smoke.mjs:116`: the `steps` table of `[name, () => request(path), { status }]` is where "anonymous asset is 200" checks go.
- `scripts/ui-scan.mjs:12`: `SCOPE_FILES` needs extending when a new view file is cleaned (CLAUDE.md `## UI`).
- Header layout is `flex items-center justify-between gap-3 px-4 py-2` (`MapPage.astro:40`). A 32 px tall lockup is about 132 px wide.

## What We're NOT Doing

- No logo on the sign-in or signup pages. That belongs to the auth-pages restyle (investor backlog items 1–2), and `Logo.astro` will be ready for it.
- No inline token-driven SVG and no dark-mode logo variant (`.dark` is unused).
- No mark-only variant on narrow screens. The full lockup shows everywhere (user decision).
- No web manifest, 192/512 icons or viewport `initial-scale` change (rest of backlog item 11).
- No changes to the SVG artwork or `outline-wordmark.py`, and no new npm dependency.
- The `*-on-green` variants are not used yet.

## Implementation Approach

Treat `public/brand/*.svg` as the single source of truth and reference them as files (`<img>`, `<link rel="icon">`) instead of duplicating path data. The PNGs are rendered once from `lokalsi-mark.svg` by a small script kept in the change folder, next to `outline-wordmark.py`, and committed as binaries. Phase 1 (icons) is independent of Phase 2 (header), so each phase ships and verifies on its own.

## Phase 1: Favicon set

### Overview

Generate the icon files from the mark, link them in the layout with a brand `theme-color`, and make sure anonymous visitors can fetch them.

### Changes Required:

#### 1. Icon render script

**File**: `context/changes/brand-logo/render-icons.mjs`

**Intent**: Reproducibly render the raster icons from `public/brand/lokalsi-mark.svg` using the already-installed `sharp`, so the PNGs can be regenerated if the mark changes.

**Contract**: `node context/changes/brand-logo/render-icons.mjs`, run from the repo root, writes `public/favicon.png` (32×32, transparent background) and `public/apple-touch-icon.png` (180×180, opaque cream `#F8F5F0` background with the mark centred at about 75% size, because iOS fills transparency with black and rounds the corners). It also writes `public/favicon.svg` as a byte copy of `lokalsi-mark.svg`. Render the SVG at a high density before resizing so the small sizes stay crisp.

#### 2. Generated icon files

**Files**: `public/favicon.svg` (new), `public/favicon.png` (replaced), `public/apple-touch-icon.png` (new)

**Intent**: Replace the starter favicon with the brand mark. These are the script's committed output.

**Contract**: Paths are served from the site root. The old starter `favicon.png` is overwritten, not kept.

#### 3. Layout head

**File**: `src/layouts/Layout.astro`

**Intent**: Link the icon set and colour the mobile browser chrome in brand green.

**Contract**: `<head>` gets `<link rel="icon" href="/favicon.png" sizes="32x32" type="image/png">`, then `<link rel="icon" href="/favicon.svg" type="image/svg+xml">` (SVG last, so supporting browsers prefer it), `<link rel="apple-touch-icon" href="/apple-touch-icon.png">` and `<meta name="theme-color" content="#2E7D32">`. The hex literal is accepted here: `Layout.astro` is outside `ui:scan` scope, and a meta tag can't read CSS tokens.

#### 4. Middleware allowlist

**File**: `src/middleware.ts`

**Intent**: Let anonymous visitors (sign-in page, link previews) fetch the icons and brand assets instead of being redirected.

**Contract**: `PUBLIC_PATHS_EXACT` gains `/favicon.svg` and `/apple-touch-icon.png`. `PUBLIC_PATH_PREFIXES` gains `/brand/`. Nothing else changes.

#### 5. Smoke steps

**File**: `scripts/smoke.mjs`

**Intent**: Guard against a future middleware change that hides the icons from signed-out users.

**Contract**: Three new `steps` entries near the top (anonymous, before signup): GET `/favicon.svg`, `/apple-touch-icon.png` and `/brand/lokalsi-lockup.svg` each expect `{ status: 200 }`.

### Success Criteria:

#### Automated Verification:

- Icon files exist with the right sizes: `public/favicon.svg`, `public/favicon.png` (32×32), `public/apple-touch-icon.png` (180×180), checked with sharp metadata
- Linting passes: `npm run lint`
- Type check passes: `npx astro check`
- Unit tests pass: `npm test`
- Build passes: `npm run build`
- Smoke passes against the running server, including the three new asset steps: `npm run smoke`

#### Manual Verification:

- The browser tab on `/auth/signin` (signed out) and `/` (signed in) shows the green handshake pin, not the starter icon, and it is legible at tab size
- `apple-touch-icon.png` looks right when opened: pin centred on cream, nothing clipped
- On a phone, the browser chrome is brand green

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Logo in the header

### Overview

Add a shared `Logo` component that renders the lockup asset and use it in the map header and the `/dev/ui` kitchen sink.

### Changes Required:

#### 1. Logo component

**File**: `src/components/Logo.astro` (new)

**Intent**: One place that renders the brand lockup, sized for the header and reusable by the later auth restyle.

**Contract**: Renders `<img src="/brand/lokalsi-lockup.svg" alt="Lokalsi" width="263" height="64">`. The intrinsic size prevents layout shift, and `h-8 w-auto` sets the default size. Accepts an optional `class` prop merged through `class:list`. No colour literals and no inline SVG.

#### 2. Map header

**File**: `src/components/map/MapPage.astro`

**Intent**: Replace the plain "Lokalsi" text with the lockup, linked to the map home.

**Contract**: The `<span class="text-lg font-bold">Lokalsi</span>` at line 41 becomes `<a href="/">` wrapping `<Logo />`. The link takes its accessible name from the image's `alt`, and it has a visible full-opacity focus style (`outline-ring`, per CLAUDE.md `## UI`). Add `shrink-0` so the email truncates before the logo. The full lockup shows at every width.

#### 3. Kitchen sink

**File**: `src/pages/dev/ui.astro`

**Intent**: Keep the `/dev/ui` default state matching the real header.

**Contract**: The header mock at line 60 uses `<Logo />` the same way as `MapPage.astro`.

#### 4. UI scan scope

**File**: `scripts/ui-scan.mjs`

**Intent**: The new view file follows the token rules, so put it under the guard (CLAUDE.md: extend scope when another view is cleaned).

**Contract**: `SCOPE_FILES` gains `src/components/Logo.astro`.

### Success Criteria:

#### Automated Verification:

- UI scan passes with `Logo.astro` in scope: `npm run ui:scan`
- Linting passes: `npm run lint`
- Type check passes: `npx astro check`
- Unit tests pass: `npm test`
- Build passes: `npm run build`

#### Manual Verification:

- On `/`, the header shows the lockup crisp at 32 px tall. The "lokalsi" text sits visually centred on the pin (the first rendered check of the lockup's text-to-pin alignment).
- At 360 px width, the lockup, the truncated email and "Wyloguj" fit on one line without overlap. The logo doesn't shrink.
- Clicking the logo on `/wydarzenia/<id>` goes to `/`. Tabbing to it shows a visible focus outline.
- `/dev/ui` default state shows the same lockup header

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful.

---

## Testing Strategy

### Unit Tests:

- None. The change is markup and static assets, with no logic to unit-test. The middleware allowlist is covered by smoke, because `middleware.ts` imports `astro:*`.

### Integration Tests:

- `npm run smoke`: anonymous GETs of `/favicon.svg`, `/apple-touch-icon.png` and `/brand/lokalsi-lockup.svg` return 200 (CI runs this against the production preview).

### Manual Testing Steps:

1. Signed out, open `/auth/signin` and check the tab icon.
2. Sign in and check the header lockup and its alignment on desktop and at 360 px (devtools device mode or phone via `--host`).
3. Open an event link, click the logo and land on `/`.
4. Open `/apple-touch-icon.png` directly and check the framing.

## Performance Considerations

The lockup SVG is about 5 KB and the favicons are a few KB each. `width`/`height` attributes prevent layout shift. Nothing else is significant.

## References

- Change notes and decisions: `context/changes/brand-logo/change.md`
- Backlog source: `context/foundation/investor-demo-polish.md` items 5 and 11
- Header: `src/components/map/MapPage.astro:40-41`
- Middleware allowlist: `src/middleware.ts:9-10`
- Smoke steps: `scripts/smoke.mjs:116`
- UI scan scope: `scripts/ui-scan.mjs:12-13`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Favicon set

#### Automated

- [x] 1.1 Icon files exist with the right sizes: `public/favicon.svg`, `public/favicon.png` (32×32), `public/apple-touch-icon.png` (180×180), checked with sharp metadata — 703ba36
- [x] 1.2 Linting passes: `npm run lint` — 703ba36
- [x] 1.3 Type check passes: `npx astro check` — 703ba36
- [x] 1.4 Unit tests pass: `npm test` — 703ba36
- [x] 1.5 Build passes: `npm run build` — 703ba36
- [x] 1.6 Smoke passes against the running server, including the three new asset steps: `npm run smoke` — 703ba36

#### Manual

- [x] 1.7 The browser tab on `/auth/signin` (signed out) and `/` (signed in) shows the green handshake pin, not the starter icon, and it is legible at tab size — 703ba36
- [x] 1.8 `apple-touch-icon.png` looks right when opened: pin centred on cream, nothing clipped — 703ba36
- [x] 1.9 On a phone, the browser chrome is brand green — 703ba36

### Phase 2: Logo in the header

#### Automated

- [x] 2.1 UI scan passes with `Logo.astro` in scope: `npm run ui:scan` — 9d95ad9
- [x] 2.2 Linting passes: `npm run lint` — 9d95ad9
- [x] 2.3 Type check passes: `npx astro check` — 9d95ad9
- [x] 2.4 Unit tests pass: `npm test` — 9d95ad9
- [x] 2.5 Build passes: `npm run build` — 9d95ad9

#### Manual

- [x] 2.6 On `/`, the header shows the lockup crisp at 32 px tall. The "lokalsi" text sits visually centred on the pin (the first rendered check of the lockup's text-to-pin alignment). — 9d95ad9
- [x] 2.7 At 360 px width, the lockup, the truncated email and "Wyloguj" fit on one line without overlap. The logo doesn't shrink. — 9d95ad9
- [x] 2.8 Clicking the logo on `/wydarzenia/<id>` goes to `/`. Tabbing to it shows a visible focus outline. — 9d95ad9
- [x] 2.9 `/dev/ui` default state shows the same lockup header — 9d95ad9
