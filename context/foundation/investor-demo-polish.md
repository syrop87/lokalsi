# Investor demo — UI polish backlog

> Captured 2026-12-12. Low-hanging UI improvements before showing Lokalsi to potential investors.
> Excludes everything already planned in `context/changes/map-home-ui/` (nature theme on `/`, pins, sign-out button, TagList, empty/loading states, `/dev/ui`, `ui:scan`).

**Suggested order:** 3 → 4 → 1+2 → 5+6 → 7, then the rest as time allows.

## Tier 1: what investors will notice first

1. **Restyle the auth and profile-name pages** (`src/pages/auth/*`, `src/pages/profil/imie.astro`, `src/components/auth/FormField.tsx`)
   They're the first screens anyone sees, and they still use the starter's dark `bg-cosmic` with blue-to-purple gradient headings. `FormField.tsx` hardcodes white, blue and purple colours. Once map-home-ui is merged, the look will jump from dark "space" to cream-and-green "nature" at login. This is C5, which map-home-ui deferred. Move these pages onto the nature tokens. ~½ day, good fit for `/10x-ui`. Depends on map-home-ui Phase 1.
2. **Make the sign-in page explain the product**
   It only says "Zaloguj się" today. Add a logo, a one-line tagline (e.g. "Poznaj sąsiadów przez wspólne pasje") and 2–3 bullets or a map illustration. For a demo it is the landing page. ~1–2 h.
3. **Demo seed data**
   A nearly empty map makes for a weak pitch. Add a seed script with 10–15 realistic events across Włochy: varied tags, dates relative to "now" (only upcoming events show), several named authors. ~1–2 h. Biggest win per hour on this list.
4. **Fix the map popup clipping** (roadmap known issue, 2026-12-11)
   Popups for pins near the top edge get cut off on desktop, and it will happen on a projector. Likely cause: `maxBounds` + `maxBoundsViscosity={1}` in `src/components/map/EventMap.tsx`. Suggested change: `/10x-new map-popup-clipping`. ~1 h.

## Tier 2: brand and first impression

5. ~~**Favicon and logo**~~ **Done 2026-12-12** (`brand-logo`, PR #8, archived at `context/archive/2026-12-12-brand-logo/`). The site has a brand favicon set (SVG, 32 px PNG, apple-touch-icon), and the map header shows the handshake-pin lockup (`src/components/Logo.astro`). The sign-in page logo stays with items 1–2.
6. **Display name in the header instead of email**: `MapPage.astro` shows `user.email`, which looks like a debug screen and exposes a real address in a demo. Use the display name with an initials avatar.
7. **Lighter map tiles**: standard OSM tiles are busy and clash with cream. Try CARTO Positron or Voyager (≈ one line in `src/lib/map-config.ts`). Check the provider's terms of use first.
8. **Link previews for shared events**: sharing exists, but there are no `og:*` tags or meta description. Add `og:title`/`og:description` per event on `/wydarzenia/[id]` plus one static `og:image`.

## Tier 3: small touches

9. **Success toasts** (shadcn `sonner`) for "event created" and "link copied", which today only change button text.
10. **Icons in the details sheet**: calendar, person and tag icons from `lucide-react` (already installed) next to the date, author and tags.
11. **Mobile polish**: `initial-scale=1` in the viewport meta and a minimal web manifest for "add to home screen". (The `theme-color` meta in brand green shipped with `brand-logo`, 2026-12-12.)
12. **Theme `Banner.astro`**: it hardcodes hex colours, and `ui:scan` won't catch it.

## Beyond polish

The roadmap's north star **S-05 join-event** (join an event, see who joined) isn't built yet. Without it the demo is "post a pin, look at a pin", and investors will ask "and then what?". If there's time for only one real feature before the meeting, a working "Dołącz" button with an attendee list likely beats any item above.
