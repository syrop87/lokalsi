---
change_id: brand-logo
title: Brand logo — handshake-pin mark and Nunito wordmark in the app
status: archived
created: 2026-12-12
updated: 2026-12-12
archived_at: 2026-12-12T20:23:27Z
---

## Notes

open brand-logo change and put the files for logo and wordtext onto the branch

### Decisions so far (2026-12-12)

- **Mark: concept 3f "Uścisk w dwóch kolorach"**: a green map pin with two neighbours whose arms meet in a handshake. The left neighbour is cream and the right is light green, so the arms also read as a smile. The concepts canvas (private) is at https://claude.ai/artifact/5SQQGtR7bPNzNyT1jUZSh4.
  - User testing note: without context, testers read the pin as a happy face or ghost rather than two people holding hands. The user chose 3f anyway, and the smile reading is welcome.
- **Wordmark: option 3**, lowercase "lokalsi" in **Nunito Black (900)**, tracking −0.01em, brown `#3E2723` (cream `#F8F5F0` on green). The text is outlined to paths, so the app loads no Nunito font file. Nunito is SIL OFL, so commercial use is fine.
- **Colours** follow the nature theme: pin `#2E7D32` (`--primary`), neighbours `#F8F5F0` and `#C8E6C9` (`--accent`). On green, the pin is cream and the neighbours are `#2E7D32` and `#66BB6A`.

### Files on the branch

- `public/brand/lokalsi-mark.svg`: mark for cream or white backgrounds (64×64)
- `public/brand/lokalsi-mark-on-green.svg`: inverted mark for green backgrounds
- `public/brand/lokalsi-lockup.svg`: mark and wordmark (263×64)
- `public/brand/lokalsi-lockup-on-green.svg`: inverted lockup
- `public/brand/lokalsi-wordmark.svg`: wordmark alone
- `outline-wordmark.py` (this folder) regenerates the outlined lockups. It needs `fonttools` and Nunito's variable TTF from google/fonts (`ofl/nunito/Nunito[wght].ttf`). Usage: `python outline-wordmark.py <Nunito.ttf> <out-dir>`.

### Still to do (for the plan)

- `public/favicon.svg` plus a 32 px `favicon.png` fallback and a 180 px `apple-touch-icon.png`, rendered from the mark. The current `favicon.png` is the starter's.
- A `Logo` component, used in the map header in place of the plain "Lokalsi" text. It should follow the `## UI` rules in CLAUDE.md (no literal colours in views, so the SVG asset or a token-driven inline SVG has to be decided).
- Favicon links in `src/layouts/Layout.astro`.
- Sign-in page logo: belongs to the auth-pages restyle (investor backlog items 1–2), unless pulled in here.
- Visual check: the lockup's text-to-pin alignment has not been seen rendered yet.
