-- S-03: events, the first user-data table, plus the view that defines "upcoming".
--
-- Rules: a row belongs to its author (author_id defaults to auth.uid()); any logged-in
-- user may read every event; a logged-in user may insert only as themselves; nobody
-- updates or deletes through the API (deleting the auth user cascades to their events);
-- anonymous users get no access at all.
--
-- Tags are limited to the 16 slugs of src/lib/tags.ts (guarded by src/lib/tags.test.ts).
-- The Włochy area check lives in the API (src/lib/event-schema.ts), not here.
--
-- "Upcoming" = starts at or after today's 00:00 in Europe/Warsaw, computed by Postgres.
-- The view is security_invoker so the events RLS policies still apply to it.
--
-- Manual rollback (schema changes are NOT undone by `wrangler rollback`):
--   drop view if exists public.upcoming_events;
--   drop table if exists public.events;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  description text not null,
  starts_at timestamptz not null,
  lat double precision not null,
  lng double precision not null,
  tags text[] not null,
  created_at timestamptz not null default now(),
  constraint events_tags_check check (
    cardinality(tags) >= 1
    and tags <@ array[
      'koszykowka',
      'pilka-nozna',
      'siatkowka',
      'bieganie',
      'nordic-walking',
      'tenis',
      'spacery-z-psem',
      'obserwowanie-ptakow',
      'zabawy-z-dziecmi',
      'szachy',
      'joga',
      'ogrodnictwo',
      'rolki',
      'rower',
      'frisbee',
      'inne'
    ]::text[]
  )
);

create index events_starts_at_idx on public.events (starts_at);

alter table public.events enable row level security;

create policy "events_select_authenticated"
  on public.events
  for select
  to authenticated
  using (true);

create policy "events_insert_own"
  on public.events
  for insert
  to authenticated
  with check (author_id = (select auth.uid()));

-- No update/delete policy for authenticated and no policy of any kind for anon:
-- with RLS enabled, missing policies mean those operations are denied.
-- Editing and cancelling events arrive in later slices (S-07).

create view public.upcoming_events
with (security_invoker = true) as
select *
from public.events
where starts_at >= (date_trunc('day', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw');
