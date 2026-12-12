<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Map home view — nature theme and UI contract

- **Plan**: context/changes/map-home-ui/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-12
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 2 warnings, 4 observations

## Triage (2026-12-12)

- Fixed: F2, F3, F4, F5
- Skipped: F1 (chip look kept), F6

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

Evidence:
- **Plan adherence:** every planned change is MATCH; nothing on the "What We're NOT Doing" list was done.
- **Scope discipline:** the extras are harmless: `PlacingBanner.tsx`, `CreateEventFormDemo.tsx`, the ESLint workaround in `ui.astro`, the CI line in `CLAUDE.md`, and `px-3` on the tag Toggles.
- **Success criteria:** re-run on HEAD `ff13904`. Lint, `astro check`, tests, build and `ui:scan` pass; all greps return 0; the scan probe exits 1. All 16 manual rows were confirmed by the user during implementation.
- **Safety:** no XSS surface found. The `/dev/ui` DEV guard holds in the production build (verified with the production preview, and no page markup in `dist/`). The middleware still protects the page.

## Findings

### F1 — Hovered tag chip looks the same as a selected one

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/ui/toggle.tsx:7,11; src/components/map/CreateEventSheet.tsx:150-162
- **Detail**:
  - The outline variant's `hover:bg-accent hover:text-accent-foreground` is the same as `data-[state=on]:bg-accent data-[state=on]:text-accent-foreground`.
  - With a mouse, a hovered unselected chip looks selected, and deselecting a chip shows no change until the pointer leaves.
  - Before this change, a selected chip was solid `bg-primary`.
  - This was raised at the Phase 2 manual check, and the user kept the look then. It is recorded here because the review pass flagged it independently.
- **Fix A ⭐ Recommended**: Give the tag chips their own selected look: `data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:border-primary` on the Toggles in CreateEventSheet.tsx (and the /dev/ui copies).
  - Strength: Restores the old, clear selected state using tokens only; touches one view and leaves the shared Toggle alone.
  - Tradeoff: The chips diverge from the stock Toggle on-state.
  - Confidence: HIGH — primary on white has a measured contrast of 5.13:1.
  - Blind spot: Hover on an already-selected chip stays solid green (no hover feedback).
- **Fix B**: Change the Toggle outline variant's hover to `hover:bg-muted hover:text-muted-foreground` in src/components/ui/toggle.tsx.
  - Strength: Fixes it for every future Toggle at the source.
  - Tradeoff: Edits a shared shadcn component, and the selected state stays a soft green tint.
  - Confidence: MEDIUM — muted vs accent on cream is a subtle difference.
  - Blind spot: No other Toggle usages exist yet to compare.
- **Decision**: SKIPPED — user kept the current chip look (also decided at the Phase 2 manual check)

### F2 — Focused field in error shows a 20% ring

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/ui/input.tsx:12; src/components/ui/textarea.tsx:9; src/components/ui/button.tsx:8; src/components/ui/toggle.tsx:7
- **Detail**:
  - `aria-invalid:ring-destructive/20` (stock shadcn, present on main) is emitted after `focus-visible:ring-ring`.
  - So a focused field with `aria-invalid` gets a 20% opacity ring, which contradicts this change's full-opacity focus rule (plan Phase 1 §4, CLAUDE.md `## UI`).
  - The create form's title, description and date fields hit this whenever validation fails.
- **Fix**: Change `aria-invalid:ring-destructive/20` to `aria-invalid:ring-destructive` in the four ui components; check by tabbing the error-state input on /dev/ui.
- **Decision**: FIXED — aria-invalid:ring-destructive/20 → aria-invalid:ring-destructive in badge, button, input, textarea, toggle (dark: variant untouched)

### F3 — Empty-state card covers the map's zoom buttons

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/map/MapEmptyState.tsx:5
- **Detail**:
  - The full-width wrapper (`inset-x-2 top-2 z-[1000]`) sits above Leaflet's top-left +/− control, which has the same z-index and comes earlier in the DOM.
  - The buttons stay clickable because of `pointer-events-none`, but they're hidden, mostly at 390 px.
  - PlacingBanner had the same overlap before this change.
- **Fix**: Offset the wrapper past the zoom control (e.g. `left-14` instead of the left inset) so the card starts right of the +/− buttons.
- **Decision**: FIXED — wrapper inset-x-2 → right-2 left-14, card starts right of the zoom control

### F4 — ESLint rule switched off for the whole /dev/ui file

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/pages/dev/ui.astro:2
- **Detail**:
  - `/* eslint @typescript-eslint/no-misused-promises: "off" */` works around a real ESLint crash ("Expected node to have a parent") on the top-level frontmatter `return` (verified during Phase 3).
  - A line-level disable wouldn't stop a crashing rule.
  - The page has no promises, so nothing is lost, but rule config now lives in a page file instead of `eslint.config.js`.
- **Fix**: Move it to an override in eslint.config.js scoped to `src/pages/dev/**`, or leave as is.
- **Decision**: FIXED — devPagesConfig override in eslint.config.js (src/pages/dev/**/*.astro, rule off, reason commented); in-file comment removed

### F5 — Dev-only form wrapper lives in the production map folder

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/map/CreateEventFormDemo.tsx:14
- **Detail**:
  - `CreateEventFormDemo` exists only for /dev/ui (no-op handlers, because Astro can't pass functions to an island).
  - It sits next to production components.
  - It required exporting `CreateEventForm`, `CreateEventFormProps` and `FieldError` from CreateEventSheet.tsx. The plan anticipated those exports.
  - Its island bundle is probably still emitted in production builds, though it's never reachable.
- **Fix**: Move it to `src/components/dev/` (and widen nothing else), or leave as is.
- **Decision**: FIXED — moved to src/components/dev/CreateEventFormDemo.tsx (git mv); /dev/ui import updated

### F6 — ui:scan hex pattern can match non-colour anchors

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/ui-scan.mjs:18
- **Detail**:
  - `#[0-9a-fA-F]{3,8}\b` also matches hex-looking anchors or ids (`href="#add"`, `#cafe`), which would fail the scan for no real reason.
  - Nothing in scope triggers it today.
- **Fix**: Add a comment documenting the limitation (or skip `href="#` matches) so the next false positive is easy to diagnose.
- **Decision**: SKIPPED — address when a false positive actually occurs
