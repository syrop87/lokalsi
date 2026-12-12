---
date: 2026-12-12T14:53:19+01:00
researcher: Claude (Opus 5.5) for Pawel Borys
git_commit: 6e6aae1a592fa828175c824ed95825fe69b37aca
branch: feat/map-home-ui
repository: syrop87/lokalsi
topic: "Two-way UI audit of the map home view (/) against the tweakcn Supabase preset"
tags: [research, ui, design-tokens, map, tweakcn, shadcn]
status: complete
last_updated: 2026-12-12
last_updated_by: Claude (Opus 5.5)
last_updated_note: "Motif switched from tweakcn supabase to nature (user decision); preset findings superseded, charges C1–C5 unchanged — see Follow-up 2026-12-12"
---

# Research: Two-way UI audit of the map home view (/) against the tweakcn Supabase preset

**Date**: 2026-12-12T14:53:19+01:00
**Researcher**: Claude (Opus 5.5) for Pawel Borys
**Git Commit**: 6e6aae1 (working tree: only `context/changes/map-home-ui/` added)
**Branch**: feat/map-home-ui
**Repository**: syrop87/lokalsi

## Research Question

For the map home view (`/`), confirm or drop the five `/10x-ui` pre-audit candidates and record 3–5 charges (file:line + user impact) in `## Charges`; establish what the tweakcn "supabase" preset (https://tweakcn.com/editor/theme?theme=supabase) changes when mapped onto the repo's existing tokens, so `/10x-plan` can order phases environment → token values → one view → states.

## Summary

- **The view already reads the design system.** The scan regex on the inspected view files (`src/pages/index.astro`, `src/components/map/{MapPage.astro,EventMap.tsx,CreateEventSheet.tsx,EventDetailsSheet.tsx,eventPin.ts}`, `src/layouts/Layout.astro`) returns 0 hits. Token-class counts: MapPage 8, CreateEventSheet 8, EventDetailsSheet 6, EventMap 5. Shared `Button`/`Input`/`Label`/`Sheet`/`Textarea` are imported. Variant: **existing design system — extend it**.
- **The drift sits just outside the scan:** 5 colour literals in the pin rules in `src/styles/global.css:136-147`, one hand-built button, three copies of a tag pill, and two states (empty, loading) that were never designed.
- **5 charges confirmed:** C1–C4 go into the plan, C5 is deferred (out of the one-view scope).
- ~~Supabase preset findings~~: **superseded** — the motif is now the tweakcn **nature** preset (see *Follow-up 2026-12-12*). Charges C1–C5 do not depend on the preset and stand unchanged.

## Charges

| # | Category | Evidence | User impact | Status |
|---|---|---|---|---|
| C1 | Missing tokens | `src/styles/global.css:138,146,147` pin colour `oklch(0.55 0.22 264)` ×3, `:136` `#fff` border, `:139` `rgb(0 0 0 / 40%)` shadow. Leaflet's own popup background is `white` (`node_modules/leaflet/dist/leaflet.css`, `.leaflet-popup-content-wrapper`), not overridden in `global.css`. | The pin and popup ignore the theme: after the Supabase swap, buttons turn mint while pins stay blue and popups stay pure white, so the map looks like it belongs to a different app. | planned (token phase + view phase) |
| C2 | Missing shared component | `src/components/map/MapPage.astro:43` — "Wyloguj" is a raw `<button>` with `rounded-lg border px-3 py-1 text-sm hover:bg-accent`; `buttonVariants` is exported from `src/components/ui/button.tsx:50` and can be called from Astro without an island. | The sign-out control does not match the rest of the buttons and has no focus-visible ring of its own (it relies only on the global `outline-ring/50` at `global.css:119`), so a keyboard user barely sees where focus is in the header. | planned (view phase) |
| C3 | Missing shared component | One pill, built by hand 3 times: selectable chip `src/components/map/CreateEventSheet.tsx:147-160` (`<button aria-pressed>` + `rounded-full border px-3 py-1`), display chips `src/components/map/EventMap.tsx:142` and `src/components/map/EventDetailsSheet.tsx:48` (`bg-secondary rounded-full px-2 py-0.5 text-xs`). The chips get no `disabled` while `submitting` (only the two Buttons do: `CreateEventSheet.tsx:169,172`). | Tags look different in the form, popup and sheet. The selectable chip has no visible keyboard focus, and the user can still change tags while the event is saving. | planned (component in view phase, disabled/focus in states phase) |
| C4 | Accidental architecture (entry state) | Empty: `src/components/map/EventMap.tsx:62` renders `events.map(...)` with no branch for `events.length === 0`. Loading: `src/components/map/MapPage.astro:61-68` fallback is the text `Ładowanie mapy…` only. | A first-time user on a quiet week lands on a bare map with no pins and no hint to add the first event, which can read as "broken". While the map loads they see a line of grey text instead of a placeholder shaped like the map. | planned (states phase) |
| C5 | Accidental architecture (two identities) | `src/styles/global.css:113` `@utility bg-cosmic` (hex gradient) came with the starter (`f0e5bfa bootstrap done`) and is used on `src/pages/auth/{signin,signup,confirm-email}.astro` and `src/pages/profil/imie.astro`. `.dark` (`global.css:41`) is never switched on. | After sign-in the user moves from a dark "cosmic" screen to a light mint map. Retheming only `/` makes this gap wider. | **deferred**: one view per change (`change.md` out-of-scope). Follow-up change for the auth/profile pages. |

Minor items, not charges: `z-[1000]` ×2 (`EventMap.tsx:79,86`) is the documented way to put the floating controls above Leaflet panes (`context/archive/2026-12-04-post-event-on-map/plan.md:83`). Turning it into a named layer is optional. `max-h-[85dvh]` ×2 (sheets) is a layout constraint, not a colour or spacing token.

## Detailed Findings

### Token source and how views read it (source → views)

- `src/styles/global.css:5-38` `:root`, `:41-72` `.dark`, `@theme inline` publishes `--color-*` as `var(--…)` references, so the dark-mode wiring is correct today. `--radius: 0.625rem` at `:7`.
- `components.json` is shadcn new-york with `baseColor: neutral` and `cssVariables: true`.
- There are no `--font-*` or `--shadow-*` tokens in `global.css`, and `package.json` has no font dependency. Fonts and shadows come from Tailwind defaults.
- `src/components/ui/`: button, input, label, sheet, textarea are used by the view. `LibBadge.astro` came with the starter and nothing imports it (Explore sweep of `src/`).

### View → source (literals and their missing tokens/components)

- The view files have no palette classes, hex or colour functions (scan = 0). The 5 literals sit in the pin CSS (C1).
- Arbitrary values in the view: `z-[1000]` ×2, `max-h-[85dvh]` ×2 (see Charges note). These are the baseline to track in later phases.

### 7-state matrix today (map home)

| State | Today | Evidence |
|---|---|---|
| default | tokens + shared components, except C1–C3 | above |
| hover | Button variants; Wyloguj and chips use `hover:bg-accent` | `MapPage.astro:43`, `CreateEventSheet.tsx:155` |
| focus-visible | Button/Input have `focus-visible:ring-ring/50 ring-[3px]` (`input.tsx:11`); Wyloguj and chips rely only on the global `outline-ring/50` | C2, C3 |
| disabled | Save/Cancel disabled while submitting; chips, inputs not | `CreateEventSheet.tsx:169,172` |
| error | load failure banner `MapPage.astro:54`; field errors `text-destructive` + `aria-invalid` | `CreateEventSheet.tsx` `FieldError` |
| empty | none | C4 |
| loading | text only | C4 |

### What the Supabase preset changes — SUPERSEDED (motif switched to nature; raw file removed)

- **Format:** oklch colours; shadows as `hsl(0 0% 0% / α)`. It sets `--radius: 0.5rem` (repo: 0.625rem), `--font-sans: Outfit, sans-serif`, `--tracking-normal: 0.025em` with `body { letter-spacing: var(--tracking-normal) }`, and `--shadow-2xs … --shadow-2xl`.
- **Light mode:** `--primary oklch(0.8348 0.1302 160.9080)` (mint) on `--primary-foreground oklch(0.2626 0.0147 166.4589)` (dark), so primary buttons become mint with dark text. `--ring` equals `--primary`. `--background oklch(0.9911 0 0)`.
- **Light-mode values that break the hierarchy:** `--muted-foreground oklch(0.2435 0 0)` vs `--foreground oklch(0.2046 0 0)`. On the inspected view, muted text ("Utworzone przez", dates in popup and sheet, loading text) would look nearly the same as body text. `--popover-foreground oklch(0.4386 0 0)` is lighter than muted text.
- **Contrast risk for focus:** the ring is mint at L 0.8348 on a background at L 0.9911, and the repo applies it at 50% opacity (`global.css:119`, `input.tsx:11`). Low lightness contrast means focus-visible may be hard to see. The states phase must check this.
- **Dark mode:** `.dark` is never switched on (C5), so dark values can be mapped but not seen without forcing the class. The preset's dark `--destructive oklch(0.3123 0.0852 29.7877)` on `--background oklch(0.1822 0 0)` is low contrast for `text-destructive`.
- **Name mismatch:** the preset adds `--destructive-foreground`. The repo's `:root` and `@theme inline` don't define it and no view uses it (inspected `global.css`). Map it or drop it on purpose.

## Code References

- `src/styles/global.css:5-38,41-72` — `:root` / `.dark` values; `@theme inline` after them
- `src/styles/global.css:113` — `bg-cosmic` (starter)
- `src/styles/global.css:119` — global `outline-ring/50`
- `src/styles/global.css:136-147` — pin literals
- `src/components/map/MapPage.astro:43` — hand-built sign-out button
- `src/components/map/MapPage.astro:54,61-68` — load-failure banner; loading fallback
- `src/components/map/EventMap.tsx:62` — markers, no empty branch
- `src/components/map/EventMap.tsx:79,86` — `z-[1000]` floating controls
- `src/components/map/EventMap.tsx:142`, `EventDetailsSheet.tsx:48` — display tag pills
- `src/components/map/CreateEventSheet.tsx:147-160` — selectable tag chip
- `src/components/ui/button.tsx:50` — `buttonVariants` export
- `context/changes/map-home-ui/tweakcn-nature.json` — raw nature preset export (replaces the removed supabase export)

## Architecture Insights

- The shadcn split (`:root`/`.dark` values → `@theme inline` refs) is intact, so the preset can go in as a value swap, with no component edits needed for colour.
- The pin is drawn in CSS (`L.divIcon`, `src/components/map/eventPin.ts`), so it can read `var(--…)` directly. A dedicated role token (e.g. `--pin`, defaulting to `var(--primary)`) keeps it themeable without tying it to the button colour.
- Astro templates can call `buttonVariants()`, so C2 needs no React island.

## Historical Context (from prior changes)

- `context/archive/2026-11-27-login-wall-polish/plan.md:183` — the auth pages kept "the existing cosmic styling". `bg-cosmic` was never chosen on purpose (supported: `git log -S` → `f0e5bfa bootstrap done` only).
- `context/archive/2026-12-04-post-event-on-map/plan.md:82-83` — CSS `divIcon` pins and the `isolate` stacking wrapper were decided. The pin colour and `z-[1000]` value were not discussed in any document (added in `0ca5b1f`, `6a253c8`).
- `context/archive/2026-12-04-post-event-on-map/plan.md:513` — tag chips as `aria-pressed` toggles. Their look was not specified.
- `context/archive/2026-12-04-post-event-on-map/plan.md:444,447` — the failure notice and the `Ładowanie mapy…` fallback. Zero events was never addressed.
- `context/archive/2026-12-04-post-event-on-map/reviews/impl-review.md:136` (F9) — making the field and error components shared was deferred "until a second shadcn-styled form exists". Still open, but not this view.
- No archived change decided on theme, tokens or dark mode (searched all `.md` in `context/archive/**` and `context/foundation/*.md`).

## Related Research

- `context/archive/2026-12-04-post-event-on-map/research.md` — map/Leaflet choices (tiles, provider)

## Open Questions

> Superseded by *Follow-up 2026-12-12* below for the nature preset; kept for history.

1. **`--muted-foreground`:** take the preset value (L 0.2435, nearly the same as body text) or keep a lighter grey so secondary text stays secondary? Owner: user. Blocks: token phase.
2. **Focus ring:** keep `--ring` as mint `= --primary` and check it in the states phase, or pick a darker green for `--ring`? Owner: user, checked in the gate.
3. **Outfit font source:** `@fontsource-variable/outfit` (new dependency, self-hosted), a Google Fonts `<link>` (an external request on every page), or skip the font and keep the system stack? Owner: user. Blocks: environment phase.
4. **Pin colour:** pin follows `--primary` (mint, bright against OSM's light tiles and green parks) or gets its own `--pin` role token with a darker green? Owner: user, settled at the screenshot.
5. **Dark values:** map the preset's `.dark` block now (it can't be seen until a toggle exists), or map it and mark dark mode N/A in the matrix? Recommendation: map it, mark it N/A with that reason.

## Follow-up 2026-12-12: motif switched to the tweakcn "nature" preset

**User decision:** use `https://tweakcn.com/r/themes/nature.json` instead of supabase, with the light ("white") mode as the default. Raw export: `context/changes/map-home-ui/tweakcn-nature.json` (HTTP 200, 6359 bytes, `type: registry:style`). Charges C1–C5 are unaffected.

### Nature preset values (light = default)

- **Surfaces are warm cream, not pure white:** `--background`/`--card`/`--popover` `oklch(0.9711 0.0074 80.7211)`; `--muted` `oklch(0.9370 0.0142 74.4218)`; `--border`/`--input` `oklch(0.8805 0.0208 74.6428)`. Text is warm brown: `--foreground` `oklch(0.3000 0.0358 30.2042)`.
- **Green brand:** `--primary` = `--ring` = `oklch(0.5234 0.1347 144.1672)` with `--primary-foreground` white; `--secondary`/`--accent` light greens with dark-green foregrounds.
- **Shape and type:** `--radius: 0.5rem` (repo 0.625rem); `--font-sans: Montserrat`, `--font-serif: Merriweather`, `--font-mono: Source Code Pro`; `--tracking-normal: 0em` (the `body { letter-spacing }` rule from `css` is a no-op at 0em); shadows at `hsl(0 0% 0% / 0.10)`.
- **Name mismatch (same as before):** adds `--destructive-foreground`, which the repo doesn't define or use.

### Contrast (WCAG ratio, computed from the export's oklch values; scratch script, not committed)

| Pair | Light | Dark |
|---|---|---|
| foreground / background | 12.71 | 12.66 |
| muted-foreground / background | 7.00 | 9.72 |
| primary-foreground / primary | 5.13 | 6.22 |
| destructive (as text) / background | 5.17 | **2.67** |
| ring / background (at 100%) | 4.72 | 5.40 |
| accent-foreground / accent | 5.85 | **3.47** |

All light-mode pairs in this table pass 4.5:1. The ring is drawn at 50% opacity in this repo (`global.css:119`, `input.tsx:11`), so its effective contrast is lower than 4.72. The states phase still has to look at it. The two dark-mode failures can't be seen while `.dark` is never switched on.

### Open Questions (nature) — replace the supabase list above

1. ~~Muted text too close to body text~~ — **resolved by the preset:** muted-foreground has 7.00:1 against foreground's 12.71:1, so the hierarchy survives.
2. ~~Mint focus ring~~ — **mostly resolved:** a mid green at 4.72:1 at full opacity. Still verify ring/50 in the gate, or drop the `/50` for the ring on this view.
3. **"White" vs cream:** the nature light background is cream (`L 0.9711`, warm hue), not white. Take it as-is (recommended, it's what makes the preset "nature"), or override `--background`/`--card`/`--popover` to `oklch(1 0 0)`? Owner: user. Blocks: token phase.
4. **Font source:** Montserrat via `@fontsource-variable/montserrat` (new dependency), a Google Fonts `<link>`, or keep the system stack? Merriweather and Source Code Pro aren't used by the view and need not be loaded. Owner: user. Blocks: environment phase.
5. **Pin colour:** `--primary` green may blend into OSM's green parks. Use `var(--primary)` with the white border, or a separate `--pin` role token? Owner: user, settled at the screenshot.
6. **How to apply:** `npx shadcn add <nature.json>` writes the preset's vars into `global.css` itself. Either run it and then review the diff (`:root`/`.dark` values, `@theme inline` kept as `var()` refs, no unused fonts or tokens), or map the values by hand. Both end in the same file. The CLI is faster but needs that diff review. Owner: plan.
7. **Dark values:** map them and mark dark mode N/A in the matrix (it's never switched on). The dark destructive and accent contrast failures go in a deferred note.
