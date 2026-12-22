// RLS check: proves the access rules on public.profiles, public.events and public.event_participants
// (plus the "upcoming" cut-off of public.upcoming_events, the creator view public.events_with_author
// and the names view public.event_participants_with_name) with two real users and an anonymous visitor.
// Zero dependencies on purpose. Works against local, CI and hosted Supabase:
//   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_KEY=<anon key> node scripts/rls-check.mjs
// Hosted runs leave `rls-check-*` users in auth (A, B and three invalid-name sign-ups), plus the test
// events they created: delete the users from the Supabase console afterwards; their events go with them
// (on delete cascade).

import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SUPABASE_KEY = process.env.SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("SUPABASE_URL and SUPABASE_KEY (anon key) must be set.");
  process.exit(1);
}

const password = "Rls-Check-Passw0rd!";
const stamp = Date.now();

// displayName goes into the sign-up's user metadata, like the app's signup form does.
async function signUp(label, displayName) {
  const email = `rls-check-${stamp}-${label}@example.com`;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      ...(displayName === undefined ? {} : { data: { display_name: displayName } }),
    }),
  });
  const body = await response.json();
  if (!response.ok || !body.access_token) {
    throw new Error(
      `sign-up of user ${label} failed (HTTP ${response.status}); is email confirmation off? ${JSON.stringify(body)}`,
    );
  }
  return { id: body.user.id, token: body.access_token, email };
}

// token = undefined means an anonymous request (anon key only).
async function rest(table, token, query, { method = "GET", body } = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  return { status: response.status, ok: response.ok, json, rows: Array.isArray(json) ? json : [] };
}

const profiles = (...args) => rest("profiles", ...args);
const events = (...args) => rest("events", ...args);
const upcomingEvents = (...args) => rest("upcoming_events", ...args);
const eventsWithAuthor = (...args) => rest("events_with_author", ...args);
const participants = (...args) => rest("event_participants", ...args);
const participantsWithName = (...args) => rest("event_participants_with_name", ...args);

// What a creator view may expose: the event's own columns, the author's display name and the
// participant count, nothing else.
const CREATOR_VIEW_KEYS = [
  "author_id",
  "author_name",
  "created_at",
  "description",
  "id",
  "lat",
  "lng",
  "participant_count",
  "starts_at",
  "tags",
  "title",
];

// Today's 00:00 in Warsaw as an exact instant, computed here with Intl, independently of the
// view's SQL. Polish DST changes happen at 02:00/03:00, never at midnight, so the offset taken
// at UTC midnight of the Warsaw date is the offset in force at Warsaw midnight.
function warsawMidnightToday(now = new Date()) {
  const parts = (date) =>
    Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Warsaw",
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .formatToParts(date)
        .map((p) => [p.type, Number(p.value)]),
    );
  const today = parts(now);
  const utcMidnight = Date.UTC(today.year, today.month - 1, today.day);
  const wall = parts(new Date(utcMidnight));
  const offsetMs = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute) - utcMidnight;
  return new Date(utcMidnight - offsetMs);
}

const HOUR = 60 * 60 * 1000;

function eventBody(overrides = {}) {
  return {
    title: `rls-check ${stamp}`,
    description: "Wydarzenie testowe rls-check.",
    starts_at: new Date(Date.now() + 7 * 24 * HOUR).toISOString(),
    lat: 52.19,
    lng: 20.93,
    tags: ["bieganie"],
    ...overrides,
  };
}

// What the participants names view may expose: never an email or any other auth data.
const PARTICIPANT_VIEW_KEYS = ["display_name", "event_id", "is_author", "joined_at", "user_id"];

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

const steps = [];
const step = (name, fn) => steps.push([name, fn]);

let a;
let b;

step("two users sign up and each gets a profile row", async () => {
  a = await signUp("a", "  Ania  ");
  b = await signUp("b", "Bartek");
  const res = await profiles(a.token, `?id=in.(${a.id},${b.id})&select=id`);
  expect(res.ok && res.rows.length === 2, `expected both profile rows (trigger), got ${JSON.stringify(res.json)}`);
});

step("the name given at signup lands in the profile, trimmed", async () => {
  const res = await profiles(a.token, `?id=in.(${a.id},${b.id})&select=id,display_name`);
  const names = Object.fromEntries(res.rows.map((r) => [r.id, r.display_name]));
  expect(
    names[a.id] === "Ania" && names[b.id] === "Bartek",
    `expected "Ania" and "Bartek", got ${JSON.stringify(res.json)}`,
  );
});

step("an invalid name at signup is dropped without blocking the signup", async () => {
  const invalid = [
    ["at", "ania@example.com"],
    ["long", "x".repeat(41)],
    ["blank", "   "],
  ];
  for (const [label, name] of invalid) {
    const user = await signUp(`invalid-${label}`, name); // throws if the trigger broke the sign-up
    const res = await profiles(user.token, `?id=eq.${user.id}&select=display_name`);
    expect(
      res.ok && res.rows.length === 1 && res.rows[0].display_name === null,
      `"${label}" name should be stored as null, got ${JSON.stringify(res.json)}`,
    );
  }
});

step("a logged-in user can read every profile", async () => {
  const res = await profiles(a.token, `?id=in.(${a.id},${b.id})&select=id`);
  const ids = res.rows.map((r) => r.id);
  expect(ids.includes(a.id) && ids.includes(b.id), `A should see A and B, saw ${JSON.stringify(ids)}`);
});

step("user A can update their own profile", async () => {
  const res = await profiles(a.token, `?id=eq.${a.id}`, { method: "PATCH", body: { display_name: "A renamed" } });
  expect(
    res.ok && res.rows.length === 1 && res.rows[0].display_name === "A renamed",
    `own update failed: ${JSON.stringify(res.json)}`,
  );
});

step("user A cannot update user B's profile", async () => {
  const res = await profiles(a.token, `?id=eq.${b.id}`, { method: "PATCH", body: { display_name: "hijacked" } });
  expect(res.rows.length === 0, `A changed B's row: ${JSON.stringify(res.json)}`);
  const check = await profiles(b.token, `?id=eq.${b.id}&select=display_name`);
  expect(check.rows.length === 1 && check.rows[0].display_name !== "hijacked", "B's row was modified");
});

step("user A cannot hand their row's id over to B", async () => {
  const res = await profiles(a.token, `?id=eq.${a.id}`, { method: "PATCH", body: { id: b.id } });
  expect(!res.ok || res.rows.length === 0, `id change was accepted: ${JSON.stringify(res.json)}`);
  const check = await profiles(a.token, `?id=eq.${a.id}&select=id`);
  expect(check.rows.length === 1, "A's row id changed");
});

step("user A cannot set an invalid name", async () => {
  const invalid = [
    ["an email-like name", "a@b.pl"],
    ["a 41-character name", "x".repeat(41)],
    ["a blank name", "   "],
    ["an untrimmed name", " Ania"],
  ];
  for (const [label, name] of invalid) {
    const res = await profiles(a.token, `?id=eq.${a.id}`, { method: "PATCH", body: { display_name: name } });
    expect(
      !res.ok && res.json?.code === "23514",
      `${label} was not rejected by the check constraint: HTTP ${res.status} ${JSON.stringify(res.json)}`,
    );
  }
  const check = await profiles(a.token, `?id=eq.${a.id}&select=display_name`);
  expect(check.rows[0]?.display_name === "A renamed", `A's name changed: ${JSON.stringify(check.json)}`);
});

step("user A can change only the name, bio and hobbies of their profile", async () => {
  const before = await profiles(a.token, `?id=eq.${a.id}&select=created_at`);
  const res = await profiles(a.token, `?id=eq.${a.id}`, {
    method: "PATCH",
    body: { created_at: "2000-01-01T00:00:00Z" },
  });
  expect(
    !res.ok && res.json?.code === "42501",
    `update of created_at was not denied: HTTP ${res.status} ${JSON.stringify(res.json)}`,
  );
  const after = await profiles(a.token, `?id=eq.${a.id}&select=created_at`);
  expect(after.rows[0]?.created_at === before.rows[0]?.created_at, `created_at changed: ${JSON.stringify(after.json)}`);
});

const bioA = "Gram w kosza, piszcie: kosz@example.com";
const hobbiesA = ["koszykowka", "joga"];

/** Fails unless A's stored self-description and hobbies are still the ones A saved, as read by `token`. */
async function expectProfileAUnchanged(token, label) {
  const check = await profiles(token, `?id=eq.${a.id}&select=bio,hobbies`);
  const row = check.rows[0];
  expect(
    row?.bio === bioA && JSON.stringify(row?.hobbies) === JSON.stringify(hobbiesA),
    `${label}: A's profile is not what A saved: ${JSON.stringify(check.json)}`,
  );
}

step("a new profile starts without a self-description or hobbies", async () => {
  const res = await profiles(b.token, `?id=eq.${b.id}&select=bio,hobbies`);
  expect(
    res.rows[0]?.bio === null && res.rows[0]?.hobbies?.length === 0,
    `unexpected defaults: ${JSON.stringify(res.json)}`,
  );
});

step("user A saves a self-description and hobbies, and user B can read them", async () => {
  const res = await profiles(a.token, `?id=eq.${a.id}`, {
    method: "PATCH",
    body: { bio: bioA, hobbies: hobbiesA },
  });
  expect(res.ok && res.rows.length === 1, `update failed: HTTP ${res.status} ${JSON.stringify(res.json)}`);
  await expectProfileAUnchanged(b.token, "read by B");
});

step("user B cannot change user A's self-description or hobbies", async () => {
  for (const body of [{ bio: "hijacked" }, { hobbies: [] }]) {
    const res = await profiles(b.token, `?id=eq.${a.id}`, { method: "PATCH", body });
    expect(res.rows.length === 0, `B updated A's row: ${JSON.stringify(res.json)}`);
    await expectProfileAUnchanged(a.token, `after B sent ${JSON.stringify(body)}`);
  }
});

step("an invalid self-description or hobby is rejected by the check constraints", async () => {
  const invalid = [
    ["a 301-character self-description", { bio: "x".repeat(301) }],
    ["a blank self-description", { bio: "   " }],
    ["inne as a hobby", { hobbies: ["inne"] }],
    ["an unknown hobby", { hobbies: ["joga", "brydz"] }],
  ];
  for (const [label, body] of invalid) {
    const res = await profiles(a.token, `?id=eq.${a.id}`, { method: "PATCH", body });
    expect(
      !res.ok && res.json?.code === "23514",
      `${label} was not rejected by a check constraint: HTTP ${res.status} ${JSON.stringify(res.json)}`,
    );
  }
  await expectProfileAUnchanged(a.token, "after invalid updates");
});

step("an anonymous visitor cannot read or change a self-description or hobbies", async () => {
  const read = await profiles(undefined, `?id=eq.${a.id}&select=bio,hobbies`);
  expect(read.rows.length === 0, `anonymous read returned rows: ${JSON.stringify(read.json)}`);
  const write = await profiles(undefined, `?id=eq.${a.id}`, { method: "PATCH", body: { bio: "anon" } });
  expect(write.rows.length === 0, `anonymous update returned rows: ${JSON.stringify(write.json)}`);
  await expectProfileAUnchanged(a.token, "after an anonymous update");
});

step("nobody can delete profiles through the API", async () => {
  const other = await profiles(a.token, `?id=eq.${b.id}`, { method: "DELETE" });
  expect(other.rows.length === 0, `A deleted B's row: ${JSON.stringify(other.json)}`);
  const own = await profiles(a.token, `?id=eq.${a.id}`, { method: "DELETE" });
  expect(own.rows.length === 0, `A deleted their own row: ${JSON.stringify(own.json)}`);
  const check = await profiles(a.token, `?id=in.(${a.id},${b.id})&select=id`);
  expect(check.rows.length === 2, "a profile row disappeared");
});

step("nobody can insert profiles through the API", async () => {
  const res = await profiles(a.token, "", { method: "POST", body: { id: randomUUID() } });
  expect(
    !res.ok && res.json?.code === "42501",
    `insert was not denied by policy: HTTP ${res.status} ${JSON.stringify(res.json)}`,
  );
});

step("an anonymous visitor sees and changes nothing", async () => {
  const read = await profiles(undefined, `?id=in.(${a.id},${b.id})&select=id`);
  expect(!read.ok || read.rows.length === 0, `anonymous read leaked rows: ${JSON.stringify(read.json)}`);
  const write = await profiles(undefined, `?id=eq.${a.id}`, { method: "PATCH", body: { display_name: "anon" } });
  expect(!write.ok || write.rows.length === 0, `anonymous update changed rows: ${JSON.stringify(write.json)}`);
});

let eventA;
let eventB;

step("user A creates an event without author_id and becomes its author", async () => {
  const res = await events(a.token, "", { method: "POST", body: eventBody() });
  expect(
    res.ok && res.rows.length === 1 && res.rows[0].author_id === a.id,
    `own insert failed or author_id not defaulted: HTTP ${res.status} ${JSON.stringify(res.json)}`,
  );
  eventA = res.rows[0];
});

step("user A cannot create an event as user B", async () => {
  const res = await events(a.token, "", { method: "POST", body: eventBody({ author_id: b.id }) });
  expect(
    !res.ok && res.json?.code === "42501",
    `insert as someone else was not denied by policy: HTTP ${res.status} ${JSON.stringify(res.json)}`,
  );
});

step("user B can read user A's event", async () => {
  const res = await events(b.token, `?id=eq.${eventA.id}&select=id`);
  expect(res.ok && res.rows.length === 1, `B cannot see A's event: ${JSON.stringify(res.json)}`);
});

step("nobody can update or delete events through the API", async () => {
  const created = await events(b.token, "", { method: "POST", body: eventBody() });
  expect(created.ok && created.rows.length === 1, `B's insert failed: ${JSON.stringify(created.json)}`);
  eventB = created.rows[0];

  for (const target of [eventA, eventB]) {
    const update = await events(a.token, `?id=eq.${target.id}`, { method: "PATCH", body: { title: "hijacked" } });
    expect(update.rows.length === 0, `A updated event ${target.id}: ${JSON.stringify(update.json)}`);
    const del = await events(a.token, `?id=eq.${target.id}`, { method: "DELETE" });
    expect(del.rows.length === 0, `A deleted event ${target.id}: ${JSON.stringify(del.json)}`);
  }

  const check = await events(a.token, `?id=in.(${eventA.id},${eventB.id})&select=id,title`);
  expect(check.rows.length === 2, "an event disappeared");
  expect(
    check.rows.every((r) => r.title !== "hijacked"),
    `an event was modified: ${JSON.stringify(check.rows)}`,
  );
});

step("an unknown tag or an empty tag list is rejected by the check constraint", async () => {
  const unknown = await events(a.token, "", { method: "POST", body: eventBody({ tags: ["curling"] }) });
  expect(
    !unknown.ok && unknown.json?.code === "23514",
    `unknown tag accepted: HTTP ${unknown.status} ${JSON.stringify(unknown.json)}`,
  );
  const empty = await events(a.token, "", { method: "POST", body: eventBody({ tags: [] }) });
  expect(
    !empty.ok && empty.json?.code === "23514",
    `empty tags accepted: HTTP ${empty.status} ${JSON.stringify(empty.json)}`,
  );
});

step("a direct insert cannot bypass the API rules", async () => {
  const long = await events(a.token, "", { method: "POST", body: eventBody({ title: "x".repeat(81) }) });
  expect(
    !long.ok && long.json?.code === "23514",
    `81-character title accepted: HTTP ${long.status} ${JSON.stringify(long.json)}`,
  );
  const blank = await events(a.token, "", { method: "POST", body: eventBody({ title: "   " }) });
  expect(
    !blank.ok && blank.json?.code === "23514",
    `whitespace-only title accepted: HTTP ${blank.status} ${JSON.stringify(blank.json)}`,
  );
  const createdAt = await events(a.token, "", {
    method: "POST",
    body: eventBody({ created_at: "2000-01-01T00:00:00Z" }),
  });
  expect(
    !createdAt.ok && createdAt.json?.code === "42501",
    `insert with created_at was not denied: HTTP ${createdAt.status} ${JSON.stringify(createdAt.json)}`,
  );
});

step("upcoming_events cuts off at today's midnight in Warsaw", async () => {
  const midnight = warsawMidnightToday().getTime();
  const cases = [
    { label: "48 h ago", startsAt: Date.now() - 48 * HOUR, upcoming: false },
    { label: "yesterday 23:59 Warsaw", startsAt: midnight - 60 * 1000, upcoming: false },
    { label: "today 00:01 Warsaw", startsAt: midnight + 60 * 1000, upcoming: true },
    { label: "in 7 days", startsAt: Date.now() + 7 * 24 * HOUR, upcoming: true },
  ];
  for (const c of cases) {
    const res = await events(a.token, "", {
      method: "POST",
      body: eventBody({ title: `rls-check ${stamp} ${c.label}`, starts_at: new Date(c.startsAt).toISOString() }),
    });
    expect(res.ok && res.rows.length === 1, `insert for "${c.label}" failed: ${JSON.stringify(res.json)}`);
    c.id = res.rows[0].id;
  }

  const res = await upcomingEvents(a.token, `?id=in.(${cases.map((c) => c.id).join(",")})&select=id`);
  expect(res.ok, `upcoming_events read failed: HTTP ${res.status} ${JSON.stringify(res.json)}`);
  const ids = new Set(res.rows.map((r) => r.id));
  for (const c of cases) {
    expect(
      ids.has(c.id) === c.upcoming,
      `event "${c.label}" should ${c.upcoming ? "" : "not "}be upcoming (Warsaw midnight = ${new Date(midnight).toISOString()})`,
    );
  }
});

step("user B sees A's event with A's name in both creator views", async () => {
  for (const [view, read] of [
    ["events_with_author", eventsWithAuthor],
    ["upcoming_events", upcomingEvents],
  ]) {
    const res = await read(b.token, `?id=eq.${eventA.id}&select=id,author_id,author_name`);
    expect(
      res.ok && res.rows.length === 1 && res.rows[0].author_id === a.id && res.rows[0].author_name === "A renamed",
      `${view}: expected A's event with author_name "A renamed", got HTTP ${res.status} ${JSON.stringify(res.json)}`,
    );
  }
});

step("creator views expose only the event columns, author_name and participant_count, never an email", async () => {
  for (const [view, read] of [
    ["events_with_author", eventsWithAuthor],
    ["upcoming_events", upcomingEvents],
  ]) {
    const res = await read(b.token, `?id=in.(${eventA.id},${eventB.id})&select=*`);
    expect(res.ok && res.rows.length === 2, `${view}: expected 2 rows, got ${JSON.stringify(res.json)}`);
    for (const row of res.rows) {
      const keys = Object.keys(row).sort();
      expect(
        JSON.stringify(keys) === JSON.stringify(CREATOR_VIEW_KEYS),
        `${view}: unexpected columns ${JSON.stringify(keys)}`,
      );
    }
    const text = JSON.stringify(res.json);
    expect(!text.includes(a.email) && !text.includes(b.email), `${view}: payload contains a user's email`);
  }
});

step("an anonymous visitor sees no creators", async () => {
  const res = await eventsWithAuthor(undefined, `?id=in.(${eventA.id},${eventB.id})&select=id,author_name`);
  // Must be refused by privileges/RLS, not merely missing: a 404 means the view does not exist.
  expect(res.status !== 404, `events_with_author does not exist: ${JSON.stringify(res.json)}`);
  expect(!res.ok || res.rows.length === 0, `anonymous creator read leaked rows: ${JSON.stringify(res.json)}`);
});

step("an anonymous visitor sees no events and cannot create one", async () => {
  const read = await events(undefined, `?id=in.(${eventA.id},${eventB.id})&select=id`);
  expect(!read.ok || read.rows.length === 0, `anonymous events read leaked rows: ${JSON.stringify(read.json)}`);
  const upcoming = await upcomingEvents(undefined, `?id=in.(${eventA.id},${eventB.id})&select=id`);
  expect(
    !upcoming.ok || upcoming.rows.length === 0,
    `anonymous upcoming_events read leaked rows: ${JSON.stringify(upcoming.json)}`,
  );
  const write = await events(undefined, "", { method: "POST", body: eventBody({ author_id: a.id }) });
  expect(!write.ok, `anonymous insert was accepted: ${JSON.stringify(write.json)}`);
});

// --- Participation (S-05): rows are asserted after every write; RLS filters silently. ---------------

// The participant rows of one event (optionally of one user), as user A sees them.
async function participantRows(eventId, userId) {
  const res = await participants(a.token, `?event_id=eq.${eventId}${userId ? `&user_id=eq.${userId}` : ""}&select=*`);
  expect(res.ok, `event_participants read failed: HTTP ${res.status} ${JSON.stringify(res.json)}`);
  return res.rows;
}

async function expectParticipantCount(eventId, expected) {
  for (const [view, read] of [
    ["events_with_author", eventsWithAuthor],
    ["upcoming_events", upcomingEvents],
  ]) {
    const res = await read(b.token, `?id=eq.${eventId}&select=participant_count`);
    expect(
      res.ok && res.rows.length === 1 && res.rows[0].participant_count === expected,
      `${view}: expected participant_count ${expected} (a number), got HTTP ${res.status} ${JSON.stringify(res.json)}`,
    );
  }
}

step("the author of a new event is already its participant", async () => {
  const rows = await participantRows(eventA.id);
  expect(
    rows.length === 1 && rows[0].user_id === a.id,
    `expected exactly A on A's event (trigger), got ${JSON.stringify(rows)}`,
  );
  await expectParticipantCount(eventA.id, 1);
});

step("user B joins A's future event as themselves", async () => {
  const res = await participants(b.token, "", { method: "POST", body: { event_id: eventA.id } });
  expect(res.ok, `B's join failed: HTTP ${res.status} ${JSON.stringify(res.json)}`);
  const rows = await participantRows(eventA.id, b.id);
  expect(rows.length === 1 && rows[0].user_id === b.id, `expected B's row, got ${JSON.stringify(rows)}`);
  await expectParticipantCount(eventA.id, 2);
});

step("joining twice fails and leaves exactly one row", async () => {
  const res = await participants(b.token, "", { method: "POST", body: { event_id: eventA.id } });
  expect(
    !res.ok && res.json?.code === "23505",
    `duplicate join was not rejected as a duplicate: HTTP ${res.status} ${JSON.stringify(res.json)}`,
  );
  const rows = await participantRows(eventA.id, b.id);
  expect(rows.length === 1, `expected exactly one B row, got ${JSON.stringify(rows)}`);
});

step("user B cannot sign user A up (or set joined_at)", async () => {
  const other = await participants(b.token, "", { method: "POST", body: { event_id: eventB.id, user_id: a.id } });
  expect(
    !other.ok && other.json?.code === "42501",
    `insert as someone else was not denied: HTTP ${other.status} ${JSON.stringify(other.json)}`,
  );
  const joinedAt = await participants(b.token, "", {
    method: "POST",
    body: { event_id: eventB.id, joined_at: "2000-01-01T00:00:00Z" },
  });
  expect(
    !joinedAt.ok && joinedAt.json?.code === "42501",
    `insert with joined_at was not denied: HTTP ${joinedAt.status} ${JSON.stringify(joinedAt.json)}`,
  );
  const rows = await participantRows(eventB.id, a.id);
  expect(rows.length === 0, `A was signed up for B's event: ${JSON.stringify(rows)}`);
});

step("user A cannot remove user B from A's event", async () => {
  const res = await participants(a.token, `?event_id=eq.${eventA.id}&user_id=eq.${b.id}`, { method: "DELETE" });
  expect(res.rows.length === 0, `A deleted B's row: ${JSON.stringify(res.json)}`);
  const rows = await participantRows(eventA.id, b.id);
  expect(rows.length === 1, "B's row disappeared");
});

step("nobody can update participant rows", async () => {
  const res = await participants(b.token, `?event_id=eq.${eventA.id}&user_id=eq.${b.id}`, {
    method: "PATCH",
    body: { joined_at: "2000-01-01T00:00:00Z" },
  });
  expect(!res.ok || res.rows.length === 0, `B updated their row: ${JSON.stringify(res.json)}`);
  const rows = await participantRows(eventA.id, b.id);
  expect(rows.length === 1 && !rows[0].joined_at.startsWith("2000"), `B's row changed: ${JSON.stringify(rows)}`);
});

step("the author cannot leave their own event", async () => {
  const res = await participants(a.token, `?event_id=eq.${eventA.id}&user_id=eq.${a.id}`, { method: "DELETE" });
  expect(res.rows.length === 0, `A deleted their own row: ${JSON.stringify(res.json)}`);
  const rows = await participantRows(eventA.id, a.id);
  expect(rows.length === 1, "A's row disappeared");
});

step("participants names view exposes only names and ids, never an email", async () => {
  const res = await participantsWithName(b.token, `?event_id=eq.${eventA.id}&select=*`);
  expect(res.ok && res.rows.length === 2, `expected A and B in the names view, got ${JSON.stringify(res.json)}`);
  for (const row of res.rows) {
    const keys = Object.keys(row).sort();
    expect(
      JSON.stringify(keys) === JSON.stringify(PARTICIPANT_VIEW_KEYS),
      `event_participants_with_name: unexpected columns ${JSON.stringify(keys)}`,
    );
  }
  const byUser = Object.fromEntries(res.rows.map((r) => [r.user_id, r]));
  expect(
    byUser[a.id]?.is_author === true &&
      byUser[a.id]?.display_name === "A renamed" &&
      byUser[b.id]?.is_author === false &&
      byUser[b.id]?.display_name === "Bartek",
    `unexpected names or author flags: ${JSON.stringify(res.json)}`,
  );
  const text = JSON.stringify(res.json);
  expect(!text.includes(a.email) && !text.includes(b.email), "names view payload contains a user's email");
});

step("user B leaves A's event", async () => {
  const res = await participants(b.token, `?event_id=eq.${eventA.id}&user_id=eq.${b.id}`, { method: "DELETE" });
  expect(res.ok && res.rows.length === 1, `B's leave removed nothing: HTTP ${res.status} ${JSON.stringify(res.json)}`);
  const rows = await participantRows(eventA.id, b.id);
  expect(rows.length === 0, `B's row is still there: ${JSON.stringify(rows)}`);
  await expectParticipantCount(eventA.id, 1);
});

step("nobody joins an event that has already started", async () => {
  const past = await events(a.token, "", {
    method: "POST",
    body: eventBody({ title: `rls-check ${stamp} past`, starts_at: new Date(Date.now() - HOUR).toISOString() }),
  });
  expect(past.ok && past.rows.length === 1, `past event insert failed: ${JSON.stringify(past.json)}`);
  const pastId = past.rows[0].id;
  const authorRows = await participantRows(pastId, a.id);
  expect(authorRows.length === 1, `the author of a past event is not its participant: ${JSON.stringify(authorRows)}`);

  const res = await participants(b.token, "", { method: "POST", body: { event_id: pastId } });
  expect(
    !res.ok && res.json?.code === "42501",
    `join after the start was not denied: HTTP ${res.status} ${JSON.stringify(res.json)}`,
  );
  const rows = await participantRows(pastId, b.id);
  expect(rows.length === 0, `B joined a past event: ${JSON.stringify(rows)}`);
});

step("nobody leaves an event that has already started", async () => {
  const startsAt = Date.now() + 3000;
  const soon = await events(a.token, "", {
    method: "POST",
    body: eventBody({ title: `rls-check ${stamp} soon`, starts_at: new Date(startsAt).toISOString() }),
  });
  expect(soon.ok && soon.rows.length === 1, `soon event insert failed: ${JSON.stringify(soon.json)}`);
  const soonId = soon.rows[0].id;
  const join = await participants(b.token, "", { method: "POST", body: { event_id: soonId } });
  expect(join.ok, `B's join before the start failed: HTTP ${join.status} ${JSON.stringify(join.json)}`);

  // The start is set by this machine's clock, but the policy compares against the database's now().
  // A generous margin tolerates clock skew (seen 2026-12-22: this PC ran ~3 s ahead of hosted).
  await sleep(Math.max(0, startsAt - Date.now()) + 8000);

  const res = await participants(b.token, `?event_id=eq.${soonId}&user_id=eq.${b.id}`, { method: "DELETE" });
  expect(res.rows.length === 0, `B left after the start: ${JSON.stringify(res.json)}`);
  const rows = await participantRows(soonId, b.id);
  expect(rows.length === 1, "B's row disappeared after the start");
});

step("an anonymous visitor sees no participants and cannot join or leave", async () => {
  const read = await participants(undefined, `?event_id=eq.${eventA.id}&select=*`);
  // Must be refused by privileges/RLS, not merely missing: a 404 means the table does not exist.
  expect(read.status !== 404, `event_participants does not exist: ${JSON.stringify(read.json)}`);
  expect(!read.ok || read.rows.length === 0, `anonymous participants read leaked rows: ${JSON.stringify(read.json)}`);
  const view = await participantsWithName(undefined, `?event_id=eq.${eventA.id}&select=*`);
  expect(view.status !== 404, `event_participants_with_name does not exist: ${JSON.stringify(view.json)}`);
  expect(!view.ok || view.rows.length === 0, `anonymous names view read leaked rows: ${JSON.stringify(view.json)}`);
  const write = await participants(undefined, "", { method: "POST", body: { event_id: eventA.id } });
  expect(!write.ok, `anonymous join was accepted: ${JSON.stringify(write.json)}`);
  const del = await participants(undefined, `?event_id=eq.${eventA.id}`, { method: "DELETE" });
  expect(del.rows.length === 0, `anonymous delete removed rows: ${JSON.stringify(del.json)}`);
  const rows = await participantRows(eventA.id, a.id);
  expect(rows.length === 1, "A's row disappeared after an anonymous delete");
});

// Every step runs, so one run shows every broken rule; later steps that need state from a failed
// earlier one will fail too.
let failed = 0;
for (const [name, fn] of steps) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed++;
    console.error(`FAIL ${name}\n     ${error.message}`);
  }
}

if (failed) {
  console.error(`\nRLS check failed: ${failed} step(s)`);
  process.exit(1);
}
console.log("RLS check passed");
