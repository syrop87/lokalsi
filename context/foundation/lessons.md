# Lessons Learned

> Append-only register of recurring rules and patterns. Re-read at start by /10x-frame, /10x-research, /10x-plan, /10x-plan-review, /10x-implement, /10x-impl-review.

## Set table privileges explicitly in every migration

- **Context**: Any phase that adds or changes a table or view in `supabase/migrations/` (Supabase, local + hosted).
- **Problem**: Local Supabase grants `anon`/`authenticated` ALL on `public` tables by default; hosted grants nothing. Local/CI `rls-check` and `smoke` pass, then hosted fails with `42501 permission denied` (post-event-on-map Phase 6) — and locally RLS is the only guard.
- **Rule**: In every migration that creates a table or view, `revoke all … from anon, authenticated` and then grant only what the RLS policies allow (column-level for insert/update where users must not set defaults like `id`/`author_id`/`created_at`).
- **Applies to**: plan, implement, impl-review

## Agents run the app as a local-env build + preview, never the dev server

- **Context**: Any phase where an agent runs the app locally (smoke, manual-check setup, /dev/ui states) in this Astro + Cloudflare Workers repo.
- **Problem**: Astro detects an agent and forces the dev server into background mode with a 30 s start limit; the cold start is slower, so it never comes up (join-event p2/p3). The fallback build+preview then wrote smoke users to hosted, because a plain `npm run build` bakes the hosted `.dev.vars` into `dist/server/.dev.vars` and smoke's guard doesn't see it.
- **Rule**: Agents don't start the dev server: run `CLOUDFLARE_ENV=local npm run build` + `CLOUDFLARE_ENV=local npx astro preview`, and confirm `dist/server/.dev.vars` points at 127.0.0.1 before any smoke. Plan dev-only checks (`/dev/ui`) as Manual rows the human runs with `npm run dev:local` in their own terminal.
- **Applies to**: all
