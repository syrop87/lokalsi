-- S-05: who takes part in which event (FR-008, FR-009, FR-010).
--
-- Rules (all enforced here, the API only gives clearer answers):
--   - any logged-in user may read every participant row (names come from profiles, never auth.users);
--   - a logged-in user may join only as themselves (user_id and joined_at always come from their
--     defaults: the insert grant covers event_id only), and only before the event starts;
--   - a logged-in user may leave only their own row, only before the event starts, and never from
--     an event they authored (the author is a participant from the moment the event exists);
--   - nobody updates rows; a duplicate join fails on the primary key (23505), changing nothing;
--   - anonymous users get no access at all.
-- The author's row is inserted by a security definer trigger, so it does not depend on the insert
-- policy (whose "before the start" rule a directly inserted past event would not meet).
-- Existing events are backfilled with their author (joined_at = the event's created_at).
--
-- Manual rollback (schema changes are NOT undone by `wrangler rollback`):
--   drop trigger if exists on_event_created on public.events;
--   drop function if exists public.handle_new_event();
--   drop view if exists public.event_participants_with_name;
--   drop view if exists public.upcoming_events;
--   drop view if exists public.events_with_author;
--   drop table if exists public.event_participants;
--   create view public.events_with_author with (security_invoker = true) as
--     select e.id, e.author_id, e.title, e.description, e.starts_at, e.lat, e.lng, e.tags, e.created_at,
--       p.display_name as author_name
--     from public.events e left join public.profiles p on p.id = e.author_id;
--   create view public.upcoming_events with (security_invoker = true) as
--     select * from public.events_with_author
--     where starts_at >= (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw');
--   revoke all on public.events_with_author, public.upcoming_events from anon, authenticated;
--   grant select on public.events_with_author to authenticated;
--   grant select on public.upcoming_events to authenticated;

-- 1. Table -----------------------------------------------------------------------------------------

create table public.event_participants (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_participants_user_id_idx on public.event_participants (user_id);

alter table public.event_participants enable row level security;

create policy "event_participants_select_authenticated"
  on public.event_participants
  for select
  to authenticated
  using (true);

create policy "event_participants_insert_own_before_start"
  on public.event_participants
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.events e
      where e.id = event_participants.event_id
        and e.starts_at > now()
    )
  );

create policy "event_participants_delete_own_before_start"
  on public.event_participants
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.events e
      where e.id = event_participants.event_id
        and e.author_id <> (select auth.uid())
        and e.starts_at > now()
    )
  );

-- No update policy and no policy of any kind for anon: with RLS enabled, missing policies mean
-- those operations are denied.

-- Same minimal privileges locally and on hosted (lessons.md): revoke, then grant what the policies allow.
revoke all on public.event_participants from anon, authenticated;
grant select, delete on public.event_participants to authenticated;
grant insert (event_id) on public.event_participants to authenticated;

-- 2. The author takes part in their own event ----------------------------------------------------

create function public.handle_new_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.event_participants (event_id, user_id) values (new.id, new.author_id);
  return new;
end;
$$;

create trigger on_event_created
  after insert on public.events
  for each row execute function public.handle_new_event();

-- Events created before this migration. Idempotent.
insert into public.event_participants (event_id, user_id, joined_at)
select id, author_id, created_at
from public.events
on conflict do nothing;

-- 3. Participants with their names -----------------------------------------------------------------

-- security_invoker: the RLS policies of the reading user still apply. Joins profiles only (never
-- auth.users), so no email can reach a reader. Left join: a participant without a name (or a
-- profile row) is still listed, with display_name null.
create view public.event_participants_with_name
with (security_invoker = true) as
select
  ep.event_id,
  ep.user_id,
  ep.joined_at,
  p.display_name,
  ep.user_id = e.author_id as is_author
from public.event_participants ep
join public.events e on e.id = ep.event_id
left join public.profiles p on p.id = ep.user_id;

-- 4. Event views gain participant_count ------------------------------------------------------------

-- upcoming_events depends on events_with_author: drop both, recreate in dependency order.
drop view public.upcoming_events;
drop view public.events_with_author;

-- The count is cast to int: PostgREST may return bigint as a string.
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
  p.display_name as author_name,
  (
    select count(*)::int
    from public.event_participants ep
    where ep.event_id = e.id
  ) as participant_count
from public.events e
left join public.profiles p on p.id = e.author_id;

-- Unchanged definition ("upcoming" = starts at or after today's 00:00 in Europe/Warsaw).
create view public.upcoming_events
with (security_invoker = true) as
select *
from public.events_with_author
where starts_at >= (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw');

revoke all on public.event_participants_with_name, public.events_with_author, public.upcoming_events
  from anon, authenticated;
grant select on public.event_participants_with_name to authenticated;
grant select on public.events_with_author to authenticated;
grant select on public.upcoming_events to authenticated;
