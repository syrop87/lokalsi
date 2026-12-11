# Lessons Learned

> Append-only register of recurring rules and patterns. Re-read at start by /10x-frame, /10x-research, /10x-plan, /10x-plan-review, /10x-implement, /10x-impl-review.

## Set table privileges explicitly in every migration

- **Context**: Any phase that adds or changes a table or view in `supabase/migrations/` (Supabase, local + hosted).
- **Problem**: Local Supabase grants `anon`/`authenticated` ALL on `public` tables by default; hosted grants nothing. Local/CI `rls-check` and `smoke` pass, then hosted fails with `42501 permission denied` (post-event-on-map Phase 6) — and locally RLS is the only guard.
- **Rule**: In every migration that creates a table or view, `revoke all … from anon, authenticated` and then grant only what the RLS policies allow (column-level for insert/update where users must not set defaults like `id`/`author_id`/`created_at`).
- **Applies to**: plan, implement, impl-review
