# Brand logo — Plan Brief

> Full plan: `context/changes/brand-logo/plan.md`

## What & Why

Put the finished Lokalsi brand (handshake-pin mark and "lokalsi" Nunito Black wordmark) into the app before the investor demo. Right now the tab shows the starter's favicon and the header reads plain text "Lokalsi" (investor-demo-polish item 5).

## Starting Point

Final SVGs (mark, lockup, wordmark and on-green variants) are already committed in `public/brand/`. `Layout.astro` links only the starter `favicon.png`, `MapPage.astro:41` renders a text span, and the default-deny middleware lists `/favicon.png` as its only public static file.

## Desired End State

Browser tabs show the green handshake pin (SVG with a 32 px PNG fallback). iOS home-screen icons show the pin on cream, and mobile browser chrome is brand green. The map header shows the full lockup at 32 px tall on every screen width and links to `/`. Signed-out visitors can fetch all icons.

## Key Decisions Made

| Decision            | Choice                                                  | Why (1 sentence)                                                                                        |
| ------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Logo rendering      | `<img>` of `public/brand/lokalsi-lockup.svg`            | One source of truth with exact brand colours. No colour literals in views, and `.dark` is unused anyway. |
| Narrow screens      | Full lockup everywhere                                  | User preference: brand name always visible. The email truncates instead (logo is `shrink-0`).          |
| Sign-in page logo   | Deferred to the auth-pages restyle                      | The dark starter background will be replaced there, and `Logo.astro` is ready for it.                   |
| Browser extras      | Favicon set + `theme-color #2E7D32`; no manifest        | One extra line colours mobile chrome. The manifest and 192/512 icons stay in backlog item 11.          |
| PNG generation      | `render-icons.mjs` in the change folder, using `sharp`  | Reproducible, and `sharp` is already installed (transitive), so no new dependency.                     |
| Apple touch icon    | Opaque cream background, mark at about 75%              | iOS turns transparency black and rounds the corners.                                                     |
| Anonymous access    | Allowlist `/favicon.svg`, `/apple-touch-icon.png`, `/brand/` | Extends the existing default-deny pattern, guarded by new smoke steps.                              |
| Header logo link    | Logo links to `/`, with a full-opacity focus outline    | A conventional way back to the map from `/wydarzenia/[id]`.                                             |

## Scope

**In scope:** favicon.svg/png, apple-touch-icon, Layout links and theme-color, middleware allowlist, smoke steps, `Logo.astro`, MapPage header, `/dev/ui` header, `ui:scan` scope.

**Out of scope:** auth-page logo, inline or token SVG, dark variant, mark-only mobile variant, web manifest, viewport fix, changes to the artwork, new dependencies.

## Architecture / Approach

The `public/brand/*.svg` files are the only artwork source. Everything else references them by URL (`<img>`, `<link rel="icon">`) or is rendered from them once by a script (the PNGs). The two phases are independent: icons first, then the header.

## Phases at a Glance

| Phase                  | What it delivers                                                              | Key risk                                                    |
| ---------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1. Favicon set         | Brand tab icon, iOS icon, green chrome, anonymous access, smoke guard         | Mark detail (heads, arms) may blur at 16–32 px              |
| 2. Logo in the header  | `Logo.astro` lockup in the map header and `/dev/ui`, `ui:scan` scope extended | Lockup text-to-pin alignment has never been seen rendered   |

**Prerequisites:** branch `feat/brand-logo` (exists), dev server and local Supabase for smoke.
**Estimated effort:** about 1 short session across 2 phases.

## Open Risks & Assumptions

- If the mark is illegible at tab size, a simplified favicon may be needed. That would be a follow-up, not a change to this plan.
- If the alignment check in Phase 2 fails, the fix goes in `outline-wordmark.py` (regenerating the lockups), not in CSS.
- On a 360 px phone the email truncates heavily next to the full lockup. This is accepted, and item 6 (display name instead of email) will shorten it.

## Success Criteria (Summary)

- A signed-out or signed-in visitor sees the Lokalsi pin in the browser tab, and green chrome on mobile.
- The map header shows the brand lockup, crisp and aligned, on desktop and phone.
- Lint, ui:scan, astro check, tests, build and smoke all pass.
