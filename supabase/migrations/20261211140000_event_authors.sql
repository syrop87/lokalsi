-- S-04: who created an event. Profiles get a validated display name (from signup metadata),
-- users may change only that column, every auth user gets a profile row, and events are
-- exposed together with their author's name through a security_invoker view.
--
-- Name rule (same as src/lib/display-name.ts, kept in sync by src/lib/display-name.test.ts):
-- trimmed, 1–40 characters, no "@" (so an email address can never be used as a name).
-- The trigger stores an invalid signup name as null instead of failing: a raising trigger
-- would block the signup itself; the app's name gate then asks for a name.
--
-- Manual rollback (schema changes are NOT undone by `wrangler rollback`):
--   drop view if exists public.upcoming_events;
--   drop view if exists public.events_with_author;
--   create view public.upcoming_events with (security_invoker = true) as
--     select * from public.events
--     where starts_at >= (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw');
--   revoke all on public.upcoming_events from anon, authenticated;
--   grant select on public.upcoming_events to authenticated;
--   revoke update (display_name) on public.profiles from authenticated;
--   grant update on public.profiles to authenticated;
--   alter table public.profiles drop constraint if exists profiles_display_name_check;
--   create or replace function public.handle_new_user() returns trigger language plpgsql
--     security definer set search_path = '' as $$
--     begin insert into public.profiles (id) values (new.id); return new; end; $$;
-- The profile backfill is not undone (rows with a null name are harmless).

-- 1. Name rule --------------------------------------------------------------------------------

-- NOT VALID: enforced for every new insert/update, but existing rows are not re-checked, so the
-- migration cannot fail on stale data (e.g. names a test run wrote before this rule existed).
alter table public.profiles
  add constraint profiles_display_name_check check (
    display_name is null
    or (
      display_name = btrim(display_name)
      and char_length(display_name) between 1 and 40
      and position('@' in display_name) = 0
    )
  ) not valid;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  name text := btrim(new.raw_user_meta_data ->> 'display_name');
begin
  if name is null
    or char_length(name) not between 1 and 40
    or position('@' in name) > 0
  then
    name := null;
  end if;
  insert into public.profiles (id, display_name) values (new.id, name);
  return new;
end;
$$;

-- 2. Profile privileges and backfill ---------------------------------------------------------

-- Users may change only their name (RLS profiles_update_own still limits it to their own row).
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Accounts created before F-01's trigger have no profile row; without one the name prompt
-- could never save a name. Idempotent.
insert into public.profiles (id)
select id from auth.users
on conflict (id) do nothing;

-- 3. Events with their author's name -----------------------------------------------------------

-- security_invoker: the events and profiles RLS policies of the reading user still apply.
-- Joins profiles only (never auth.users), so no email can reach a reader. Left join: an author
-- without a name (or a profile row) still has their event listed, with author_name null.
create view public.events_with_author
with (security_invoker = true) as
select
  e.id,
  e.author_id,
  e.title,
  e.description,
  e.starts_at,
  e.lat,
  e.lng,
  e.tags,
  e.created_at,
  p.display_name as author_name
from public.events e
left join public.profiles p on p.id = e.author_id;

-- "Upcoming" unchanged (starts at or after today's 00:00 in Europe/Warsaw), now with author_name.
-- Dropped and recreated rather than replaced: its select list changes.
drop view public.upcoming_events;

create view public.upcoming_events
with (security_invoker = true) as
select *
from public.events_with_author
where starts_at >= (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw');

revoke all on public.events_with_author, public.upcoming_events from anon, authenticated;
grant select on public.events_with_author to authenticated;
grant select on public.upcoming_events to authenticated;
