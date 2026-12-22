-- S-02: self-description and hobbies on the profile (FR-003, FR-013).
--
-- Rules:
--   - any logged-in user may read every profile, the self-description and hobbies included;
--   - a user may change only their own row (RLS profiles_update_own) and only the name, the
--     self-description and the hobbies (column-level grant);
--   - anonymous users get no access at all.
-- bio: null when not set, otherwise 1–300 characters and not only spaces. "@" is allowed on purpose
-- (sharing contact details is the owner's choice); display_name still rejects it.
-- hobbies: any of the 15 hobby slugs of src/lib/tags.ts, never `inne`; empty when none are chosen.
-- Limits and slugs are kept in sync with the app by src/lib/profile-schema.test.ts.
-- No backfill: *_event_authors.sql already gave every account a profile row.
--
-- Manual rollback (schema changes are NOT undone by `wrangler rollback`; the descriptions and
-- hobbies users have saved are lost):
--   revoke all on public.profiles from anon, authenticated;
--   alter table public.profiles drop column if exists bio, drop column if exists hobbies;
--   grant select on public.profiles to authenticated;
--   grant update (display_name) on public.profiles to authenticated;

alter table public.profiles
  add column bio text,
  add column hobbies text[] not null default '{}',
  add constraint profiles_bio_check check (
    bio is null
    or (char_length(bio) <= 300 and char_length(btrim(bio)) >= 1)
  ),
  add constraint profiles_hobbies_check check (
    cardinality(hobbies) <= 15
    and hobbies <@ array[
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
      'frisbee'
    ]::text[]
  );

-- Same minimal privileges locally and on hosted (lessons.md): revoke, then grant what the policies allow.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, bio, hobbies) on public.profiles to authenticated;
