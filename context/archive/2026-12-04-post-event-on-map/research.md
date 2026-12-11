---
date: 2026-12-04T09:05:26+01:00
researcher: Claude (Sonnet 5.5) with Pawel Borys
git_commit: 3f34ad2
branch: feat/post-event-on-map
repository: lokalsi
topic: "Resolve S-03 (post-event-on-map) unknowns: neighbourhood, tag list, map provider"
tags: [research, s-03, map, leaflet, tags, neighbourhood, supabase]
status: complete
last_updated: 2026-12-04
last_updated_by: Claude (Sonnet 5.5)
last_updated_note: "Airport needs no special handling; tag list edited by user to 15 items"
---

# Research: Resolve S-03 unknowns

**Date**: 2026-12-04T09:05:26+01:00
**Git Commit**: 3f34ad2 (research on `feat/post-event-on-map`, no code changes)
**Repository**: lokalsi

## Research Question

Roadmap S-03 (`context/foundation/roadmap.md`, S-03 section) lists three unknowns:
which neighbourhood v1 serves (blocking), what is on the fixed tag list (blocking),
and which map provider (non-blocking). Resolve them so `/10x-plan post-event-on-map` can run.

## Summary

| Unknown | Resolution | Basis |
| --- | --- | --- |
| Neighbourhood (block) | **Warszawa – Włochy** | User decision 2026-12-04: "Warsaw, if the whole city is too big, then Warsaw Włochy district". Evidence below shows the whole city is too big for the walkable premise, so the user's fallback applies. |
| Tag list (block) | **15 Polish tags + `inne` (events only)** | User decision 2026-12-04 (broad list, edited by the user; see section 2). |
| Map provider (non-block) | **Recommended: Leaflet 1.9.4 + react-leaflet 5.0.0, OSM standard raster tiles**, as a `client:only="react"` island | Web research below; awaiting user acceptance in `/10x-plan`. |

Both blocking unknowns are resolved by user decision; S-03 can move from `blocked` to ready for `/10x-plan`.
S-02 (profile-hobbies) was blocked on the same tag list and is unblocked by the same decision.

## Detailed Findings

### 1. Neighbourhood: Warszawa – Włochy

Figures from Wikipedia PL infoboxes and Nominatim (fetched 2026-12-04):

| | Warszawa (city) | Włochy (district) |
| --- | --- | --- |
| Area | 517.2 km² | 28.63 km² |
| Population | 1,866,929 (30 Jun 2026) | 51,499 (1 Jan 2026) |
| OSM relation | 336075 | 2534035 |
| Bbox S, W, N, E | 52.0978, 20.8517, 52.3682, 21.2712 | 52.1405, 20.8803, 52.2147, 20.9894 |
| Extent (computed from bbox) | ≈ 30 km N–S × 28.6 km E–W | ≈ 8.3 km N–S × 7.5 km E–W |

"Too big" check (computed; assumes 100 pins spread uniformly at random, which real clustering will violate):

- Pin density: Włochy 100 / 28.63 ≈ 3.5 per km²; Warsaw 100 / 517.2 ≈ 0.19 per km².
- Expected pins within 1 km of a user (area π km²): Włochy ≈ 11; Warsaw ≈ 0.6.
- The PRD premise is a newcomer near an empty local court (`context/foundation/prd.md:18`) and "one specific neighbourhood" (`prd.md:23`, `prd.md:184`). Under this model, a whole-city map averages under one event within walking distance, so it fails that premise. Włochy fits it.

Sources: [pl.wikipedia Warszawa](https://pl.wikipedia.org/wiki/Warszawa), [pl.wikipedia Włochy](https://pl.wikipedia.org/wiki/Włochy_(Warszawa)), [OSM 336075](https://www.openstreetmap.org/relation/336075), [OSM 2534035](https://www.openstreetmap.org/relation/2534035).

Sub-areas (MSI, Wikipedia PL), 8 total: Okęcie, Opacz Wielka, Paluch, Raków, Salomea, Stare Włochy, Nowe Włochy, Załuski.
Chopin Airport lies inside the district. **Decision (user, 2026-12-04): the airport is irrelevant to the product and gets no special handling in code.** There is no exclusion zone and no district polygon; the plain bbox rectangle below is the only geographic rule.

Suggested Leaflet map parameters (computed from Web Mercator resolution at lat 52.2°, for a phone about 390 px wide):

- Centre about **[52.19, 20.93]**. This is a judgement call between the Nominatim centre (52.1861, 20.9484) and the bbox centre (52.1776, 20.9349), shifted toward the residential north and west.
- **zoom 12**. That is about 23.4 m/px, so 390 px shows about 9.1 km, which is more than the 7.5 km width. `fitBounds(bbox)` is the more robust option.
- **maxBounds** about `[[52.12, 20.85], [52.235, 21.02]]` (the bbox plus about 2 km), with **minZoom 11**.
- Server-side validation: reject event coordinates outside the maxBounds rectangle. This is a recommendation; the PRD only says "a single area".

### 2. Tag list

User-selected, Polish, shared by event tags (FR-014) and hobbies (FR-013); `inne` is events-only and never matches (`prd.md:149`):

1. koszykówka
2. piłka nożna
3. siatkówka
4. bieganie
5. nordic walking
6. tenis
7. spacery z psem
8. obserwowanie ptaków
9. zabawy z dziećmi
10. szachy
11. joga
12. ogrodnictwo
13. rolki
14. rower
15. frisbee

Plus `inne` for events only. Storage options (a check constraint vs a lookup table, and slugs vs Polish labels) are a `/10x-plan` decision. No existing pattern exists: the single migration has no enum, check or lookup table (`supabase/migrations/20261120130049_profiles_rls.sql`).

### 3. Map provider

| | Leaflet + react-leaflet + OSM tiles | MapLibre GL + react-map-gl + OpenFreeMap | Google Maps JS | Mapbox GL JS |
| --- | --- | --- | --- | --- |
| Cost | Free, best-effort, no SLA | Free, no caps on public instance | 10,000 free events/month, then $7/1k | 50,000 free loads/month, then $5/1k |
| Key / billing | none | none | API key **and billing account** | account + token |
| React 19 | react-leaflet 5.0.0 peers `react ^19`, `leaflet ^1.9.0` | react-map-gl/maplibre | (not researched) | react-map-gl/mapbox |
| Bundle | Leaflet ≈ 40 KB (leafletjs.com) | much larger (unverified) | CDN | large (unverified) |
| Polish labels | OSM local `name` is Polish in Warsaw | needs `name:pl` expression | `language=pl` | yes |

Recommendation: **Leaflet 1.9.4 + react-leaflet 5.0.0 + `https://tile.openstreetmap.org/{z}/{x}/{y}.png`**.
It is the simplest API and smallest bundle, and it needs no key or card. Two pin styles (normal vs recommended, for S-06) work with `L.divIcon`. Click-to-place works with `useMapEvents({ click })`.

OSM Tile Usage Policy conditions ([policy](https://operations.osmfoundation.org/policies/tiles/)):

- a visible "© OpenStreetMap contributors" attribution
- a valid Referer (do not set `Referrer-Policy: no-referrer`)
- no bulk prefetch or offline use
- the tile URL kept switchable (put it in config)

Fallback: MapLibre + OpenFreeMap (free, no key) if vector styling is wanted later.
Rejected: Google, because it needs a billing account (credit-card risk for a hobby project). Mapbox, because it needs an account and token and its license ties GL JS to Mapbox services.

Version caveat: Leaflet 2.0 is in beta (leafletjs.com, "beta 6", 2026-12-03). react-leaflet master pins `leaflet ^2.0.0-alpha`, but the published 5.0.0 pins `^1.9.0` ([npm](https://registry.npmjs.org/react-leaflet/latest)). **Pin exact versions; do not install Leaflet 2 betas.**

## Code References

Codebase constraints for the map and events work:

- `astro.config.mjs:10-26`, `wrangler.jsonc`: no CSP or security headers anywhere, and no `public/_headers`. Nothing blocks the tile domain today. If a CSP is added later, it needs `img-src https://tile.openstreetmap.org`.
- `src/middleware.ts:6-7,28-34`: default-deny gate. The map page at `/` and any `/api/events` route are login-only automatically: pages redirect and `/api/*` returns 401.
- `wrangler.jsonc` `assets` has no `run_worker_first`. Under default Workers static-assets behaviour, files in `public/` (e.g. marker icons) are served before the Worker, so the middleware never sees them. This is inferred from platform defaults and has not been tested.
- `src/pages/auth/signin.astro:14`, `src/pages/auth/signup.astro:14`: the only islands, both `client:load`. The map must use `client:only="react"`, because Leaflet touches `window` on import. This will be the first `client:only` in the repo.
- `src/pages/index.astro:13`: placeholder "Mapa Twojej okolicy już wkrótce." This is the natural spot for the map.
- `src/layouts/Layout.astro`: single layout with `lang="pl"`, config banners above `<slot/>`, and `html, body { height: 100% }`. A full-height map should use flex/`h-full`, not `100vh`, or it overflows when a banner shows. Leaflet CSS must be imported in the component (no head slot).
- `supabase/migrations/20261120130049_profiles_rls.sql:1-50`: the RLS pattern to reuse:
  - select to `authenticated using (true)`
  - owner-only writes via `(select auth.uid())`
  - nothing for `anon`
  - a rollback block in the header comment

  `events` needs an **insert** policy (`with check (author_id = (select auth.uid()))`), which profiles does not have.
- `scripts/rls-check.mjs:36`: REST helper hardcoded to `/rest/v1/profiles`; extend for `events`.
- `supabase/config.toml`: no PostGIS or other extensions enabled. With about 100 events in one district, plain `lat`/`lng` `double precision` columns (with range checks) are sufficient. PostGIS is not needed for v1 (recommendation).
- `src/types.ts`: **does not exist**, though `CLAUDE.md` names it as the home for shared types. S-03 will create it.
- No constants file exists. The tag list and map centre/bounds fit a new `src/lib/` module, e.g. `src/lib/tags.ts` and `src/lib/map-config.ts` (names are a suggestion).
- `docs/reference/contract-surfaces.md`: **does not exist** (referenced only by `CLAUDE.md`).
- Dates: no helper; the only Polish Intl use is `Intl.PluralRules("pl")` in `src/components/auth/SignUpForm.tsx:10-20`. The Worker runs in UTC, so formatting needs `timeZone: "Europe/Warsaw"` (FR-006 date/time, `prd.md:143` Polish formats).

## Architecture Insights

- The map is a client-only React island over server-rendered pages. Event reads can happen server-side in `index.astro`, with events passed as props, or through a `GET /api/events` endpoint. That choice belongs to the plan.
- "Upcoming only" (`prd.md:65`, `prd.md:156`) is a query filter (`starts_at >= now()`), not deletion; past events are kept (`prd.md:142`).

## Historical Context (from prior changes)

- `context/archive/2026-11-20-rls-verification-baseline/`: F-01 established the RLS pattern and two-user check reused above. It was archived with hosted-project proof rows unticked (roadmap "Done" section), so hosted `supabase db push` for the new `events` migration is the first time that path runs end-to-end.
- `context/archive/2026-11-27-login-wall-polish/`: S-01 delivered the default-deny middleware that makes the map login-only.

## Related Research

Not applicable. This is the first `research.md` in `context/changes/` or `context/archive/`.

## Open Questions

- **User to confirm in `/10x-plan`:** accept Leaflet + OSM tiles as the map provider. Non-blocking.
- Should event pins be restricted to the Włochy bbox server-side, or only client-side via `maxBounds`? Plan decision.
- Tag storage shape (check constraint vs lookup table; slug vs label) is a plan decision.
- Roadmap bookkeeping: update S-03 and S-02 unknowns and status, and Open Roadmap Questions 1, 2 and 6. Use `/10x-roadmap` or a docs-only edit; this research does not edit the roadmap.
