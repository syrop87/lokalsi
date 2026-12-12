---
change_id: map-home-ui
title: Restyle the map home view with the tweakcn Nature theme
status: archived
created: 2026-12-12
updated: 2026-12-12
archived_at: 2026-12-12T17:18:09Z
---

## Notes

I want that theme - https://tweakcn.com/editor/theme?theme=supabase

2026-12-12: switched to the **nature** preset instead (`npx shadcn@latest add https://tweakcn.com/r/themes/nature.json`), light ("white") mode as the default.

### UI contract (from /10x-ui)

- **View (one):** map home `/` — `src/pages/index.astro` → `src/components/map/MapPage.astro`, `EventMap.tsx`, `CreateEventSheet.tsx`, `EventDetailsSheet.tsx`, `eventPin.ts`.
- **Token source:** `src/styles/global.css` — values in `:root` / `.dark`, published via `@theme inline`; components in `src/components/ui/` (shadcn, new-york).
- **Variant:** existing design system — extend it, no second palette, no `shadcn init`.
- **Motif:** tweakcn "nature" preset (https://tweakcn.com/r/themes/nature.json; raw export in `tweakcn-nature.json`), light mode default. Map its values onto the existing variable names (primary, background, border, muted, destructive, ring, radius, plus fonts/shadows if the preset sets them); keep `@theme inline` as `var(--…)` references. Deposit the raw preset export in this folder and add a source comment next to the edited block in `global.css`.
- **Out of scope:** restyling auth/profile pages (`bg-cosmic`) — record as a deferred charge; map popup clipping (`map-popup-clipping`, own change).

### Pre-audit candidates (for /10x-research → `## Charges`)

1. `MapPage.astro:43` — hand-rolled "Wyloguj" button, no focus-visible ring.
2. `CreateEventSheet.tsx:147` + `EventMap.tsx` popup tags — two hand-built tag pills, no shared component, no focus ring.
3. `global.css` `.event-pin*` — pin colour `oklch(0.55 0.22 264)` ×3, `#fff`, literal shadow; `z-[1000]` ×2 in `EventMap.tsx`.
4. Empty (0 upcoming events → bare map) and loading (`Ładowanie mapy…` text only) states.
5. Two visual identities: `bg-cosmic` hex gradient on auth/profile vs plain neutral home; `.dark` values never activated.
