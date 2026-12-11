-- Explicit table privileges for the Data API roles.
--
-- Hosted Supabase (newer projects) no longer grants `anon` / `authenticated` access to
-- tables in `public` by default; local Supabase still does. Without these grants every
-- API call fails with 42501 "permission denied" before RLS is even evaluated.
-- Grants mirror the RLS policies exactly; RLS still decides which rows are visible/writable:
--   profiles:        select (any logged-in user), update (owner only, via profiles_update_own)
--   events:          select (any logged-in user), insert (as yourself, via events_insert_own)
--   upcoming_events: select (security_invoker view, so events RLS applies)
-- Nothing for `anon`; no insert/delete on profiles, no update/delete on events.
--
-- Manual rollback:
--   revoke select on public.upcoming_events from authenticated;
--   revoke select, insert on public.events from authenticated;
--   revoke select, update on public.profiles from authenticated;  -- ONLY when also rolling back F-01:
--   hosted has no default grants, so this line alone breaks profiles for every signed-in user.

grant select, update on public.profiles to authenticated;
grant select, insert on public.events to authenticated;
grant select on public.upcoming_events to authenticated;
