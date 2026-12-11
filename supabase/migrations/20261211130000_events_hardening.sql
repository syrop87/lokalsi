-- F1/F2 hardening (impl-review 2026-12-11).
-- 1. Same minimal privileges everywhere: local Supabase grants ALL to anon/authenticated by
--    default, hosted grants nothing; revoke first so local, CI and hosted all match.
-- 2. Events insert is limited to the columns a user may choose; id, author_id and created_at
--    always come from their defaults (author_id = auth.uid()).
-- 3. Title/description length checked in the database as well as in the API (event-schema.ts);
--    src/lib/event-schema.test.ts keeps the limits in sync.
-- Area and "in the future" stay API-only (plan: no DB-level area check; future depends on now()).
--
-- Manual rollback (S-03 only):
--   alter table public.events drop constraint if exists events_title_length;
--   alter table public.events drop constraint if exists events_description_length;
--   grant insert on public.events to authenticated;

revoke all on public.profiles, public.events, public.upcoming_events from anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select on public.events to authenticated;
grant insert (title, description, starts_at, lat, lng, tags) on public.events to authenticated;
grant select on public.upcoming_events to authenticated;

-- NOT VALID: enforced for every new insert/update, but existing rows are not re-checked, so the
-- migration cannot fail on stale data (e.g. rows a direct insert created before this check existed).
alter table public.events
  add constraint events_title_length
    check (char_length(title) <= 80 and char_length(btrim(title)) >= 1) not valid,
  add constraint events_description_length
    check (char_length(description) <= 1000 and char_length(btrim(description)) >= 1) not valid;
