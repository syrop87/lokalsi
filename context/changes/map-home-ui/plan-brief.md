# Map home view — nature theme and UI contract — Plan Brief

> Full plan: `context/changes/map-home-ui/plan.md`
> Research: `context/changes/map-home-ui/research.md`

## What & Why

Restyle the map home view (`/`), the screen users hit most, with the tweakcn **nature** preset (light mode by default), and fix the four UI charges the audit confirmed. The goal is a contract the next views inherit, not just a nicer screenshot: tokens and repo components, all 7 states designed, and a scan and a rule that stop the drift coming back.

## Starting Point

The view already reads the shadcn tokens in `src/styles/global.css` and imports the shared Button, Input and Sheet. The scan finds 0 literals in the view files. The drift sits around it: hardcoded pin colours (C1), a hand-built sign-out button (C2), a tag pill built by hand 3 times (C3), and no empty or loading state (C4). The theme today is the starter's neutral grey with a blue pin.

## Desired End State

On `/` the user sees cream surfaces, brown text, a green brand colour and Montserrat. Green pins and cream popups follow the same tokens. Sign-out and tag chips are repo components with a clearly visible focus ring. An empty map explains itself, the loading map shows a placeholder, and the form locks while saving. `/dev/ui` shows all of it in every state, `npm run ui:scan` runs in lint-staged and CI, and `CLAUDE.md` says where tokens and components live.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Theme | tweakcn nature, light by default | The user picked it over supabase; its light pairs all measure ≥ 4.5:1 | Research (user) |
| Background | Preset cream, not pure white | Keeps the preset coherent and its measured contrast valid | Plan (user) |
| Font | `@fontsource-variable/montserrat`, family "Montserrat Variable" | Self-hosted, with no third-party request; the package's family name differs from the preset's | Plan (user) |
| Pin colour | New `--pin` token, initially `var(--primary)` | Themeable and tunable at the screenshot without moving button colours | Plan (user) |
| Applying the preset | `npx shadcn add …/nature.json` plus a required diff review | It's the user's command; the review protects the `var()` split, font name and pin rules | Plan |
| Focus ring | Full opacity (`ring-ring`, `outline-ring`) on all shared controls | At 50% the nature ring reaches 2.01:1, below the 3:1 needed for visible focus | Plan (computed) |
| Tag pills | shadcn Badge (display) + Toggle (selectable) via a `TagList` component | Removes 3 hand-built copies and brings `aria-pressed`, focus and disabled for free | Research |
| Kitchen sink | `/dev/ui`, dev-only (404 in production builds), behind login | A test page shouldn't ship to users; check it on a phone via the dev server with `--host` | Plan (user, revised) |
| Guard | Dependency-free `scripts/ui-scan.mjs` in lint-staged + CI, plus a CLAUDE.md UI block | A failing check beats a rule the agent forgot | Plan (user) |
| Auth/profile pages (C5) | Deferred, must stay readable | One view per change | Research |

## Scope

**In scope:**
- Nature values, `--pin` and `--pin-border`, the font, and Leaflet font and popup reading tokens
- Full-opacity focus ring in the base layer and `src/components/ui/`
- Sign-out via `buttonVariants`; `TagList` (Badge) and Toggle chips; `EventPopupContent` extracted
- Empty-state card, loading placeholder, fields disabled while saving, `MapNotice` extracted
- `/dev/ui` kitchen sink, `ui:scan` (script, lint-staged, CI), the `CLAUDE.md` `## UI` section

**Out of scope:** auth/profile restyle and `bg-cosmic` (C5), a dark-mode toggle (dark is N/A), serif and mono fonts, pure-white surfaces, Playwright, map popup clipping, `z-[1000]`/`85dvh` tokens, removing `LibBadge`

## Architecture / Approach

Contract before pixels. `:root`/`.dark` hold the nature values and `@theme inline` publishes them as `var()` references, so the existing view re-themes without markup edits (Phase 1). The pin CSS and Leaflet overrides read the same tokens. Next, hand-built controls are replaced with `src/components/ui/` components added through `npx shadcn add` (Phase 2). Last, small extracted pieces (`EventPopupContent`, `MapEmptyState`, `MapLoading`, `MapNotice`, `CreateEventForm`) let one Astro page, `/dev/ui`, render every state without Leaflet (Phase 3).

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Environment and token values (C1) | Nature theme on `/`, token-driven pin and popup, Montserrat, full-opacity ring | CLI rewrites `global.css` badly (raw colours in `@theme inline`, wrong font name) |
| 2. The view uses repo components (C2, C3) | Shared sign-out button, Badge/Toggle tags, extracted popup content | Toggle's on-state too subtle against cream |
| 3. States, visual gate and guard (C4) | Empty, loading and disabled states; `/dev/ui`; `ui:scan`; CLAUDE.md rule | Empty card shown on a load failure or blocking map drags |

**Prerequisites:** on `feat/map-home-ui`; local dev server and local Supabase for the manual checks; network for `npm i` and the tweakcn fetch
**Estimated effort:** ~2–3 sessions across 3 phases

## Open Risks & Assumptions

- The green pin may blend into OSM parks. If it does, tune `--pin` at the Phase 1 screenshot and record why.
- The auth pages hard-style white text on `bg-cosmic`. The new tokens may shift their inputs, so they're checked for readability, not restyled.
- Dark mode values are mapped but untested (no toggle). The dark destructive and accent contrast failures are recorded as deferred.
- `/dev/ui` relies on `import.meta.env.DEV` being false in production builds; Phase 3 checks this with the production preview.

## Success Criteria (Summary)

- `/` looks like one designed app in the nature theme at desktop and 390 px, with visible keyboard focus on every control.
- No upcoming events, a slow load and a save in progress each have a deliberate state, all visible at once on `/dev/ui`.
- A literal colour added to the map view fails `npm run ui:scan` locally and in CI.
