// Smoke test: proves the built app, the Cloudflare adapter and the Supabase auth flow still work together.
// Zero dependencies on purpose. Run against a live server: BASE_URL=http://localhost:4321 node scripts/smoke.mjs

import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4321";
const stamp = Date.now();
const email = `smoke-${stamp}@example.com`;
const password = "Smoke-Test-Passw0rd!";
const displayName = "Smoke Sąsiad";
// A second account for the participation steps (joins the first user's event).
const email2 = `smoke-${stamp}-drugi@example.com`;
const displayName2 = "Smoke Drugi";
// Any well-formed id: only redirects to it are checked with this path (Location headers, never the page).
const eventPath = "/wydarzenia/00000000-0000-4000-8000-000000000000";
// The exact key set of EventDTO (src/types.ts): nothing else about the creator may leak into the payload.
const EVENT_DTO_KEYS = [
  "authorId",
  "authorName",
  "description",
  "id",
  "lat",
  "lng",
  "participantCount",
  "startsAt",
  "tags",
  "title",
];
// The exact key sets of ParticipationDTO and ParticipantDTO (src/types.ts): never an email.
const PARTICIPATION_KEYS = ["joined", "participants", "state"];
const PARTICIPANT_KEYS = ["isAuthor", "joinedAt", "name", "userId"];
// The exact key set of ProfileDTO (src/types.ts): never an email.
const PROFILE_KEYS = ["bio", "hobbies", "name", "userId"];
// One cookie jar per user: the default jar is the first user's, jar2 the second user's.
const jar = new Map();
const jar2 = new Map();

// Safety guard: never sign up smoke users in a non-local Supabase by accident.
// A script cannot see which Supabase the server uses, so this reads the config file the server would load:
// .dev.vars.local with `--local` (server started via `npm run dev:local`), otherwise .dev.vars.
// Best-effort only: it cannot tell whether the running server was really started with that file
// (e.g. `smoke:local` against a server started with plain `npm run dev` is not detected).
// Skipped for a non-localhost BASE_URL. Override deliberately with SMOKE_ALLOW_HOSTED=1.
if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(BASE_URL) && process.env.SMOKE_ALLOW_HOSTED !== "1") {
  const isLocalRun = process.argv.includes("--local");
  const file = isLocalRun ? ".dev.vars.local" : ".dev.vars";
  let url = "";
  try {
    url = /^SUPABASE_URL=(.*)$/m.exec(readFileSync(file, "utf8"))?.[1].trim() ?? "";
  } catch {
    // Without .dev.vars.local the dev server would fall back to .dev.vars (hosted), so a missing file is an error.
    if (isLocalRun) {
      console.error(`Refusing to run: ${file} not found. Create it from \`npx supabase status -o env\` first.`);
      process.exit(2);
    }
    // plain run with no .dev.vars (e.g. env-only setup): nothing to check
  }
  if (url && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url)) {
    console.error(
      `Refusing to run: ${file} points SUPABASE_URL at a non-local host (${url.split("//")[1]?.split("/")[0] ?? url}).`,
    );
    console.error("Use `npm run dev:local` + `npm run smoke:local`, or set SMOKE_ALLOW_HOSTED=1 to allow it.");
    process.exit(2);
  }
}

function cookieHeader(cookies) {
  return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function storeCookies(response, cookies) {
  for (const raw of response.headers.getSetCookie()) {
    const [pair, ...attrs] = raw.split(";");
    const [name, ...rest] = pair.split("=");
    const expired = attrs.some((a) => /max-age=0/i.test(a.trim()));
    if (expired) cookies.delete(name.trim());
    else cookies.set(name.trim(), rest.join("="));
  }
}

async function request(path, { method = "GET", form, cookies = jar } = {}) {
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: {
      Cookie: cookieHeader(cookies),
      Origin: BASE_URL,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  storeCookies(response, cookies);
  return { status: response.status, location: response.headers.get("location") ?? "", html: await response.text() };
}

// JSON variant for API routes: same cookie jars. `raw` sends a body verbatim (e.g. malformed JSON).
async function requestJson(path, { method = "POST", json, raw, cookies = jar } = {}) {
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: { Cookie: cookieHeader(cookies), Origin: BASE_URL, "Content-Type": "application/json" },
    body: raw ?? JSON.stringify(json),
  });
  storeCookies(response, cookies);
  let body = null;
  try {
    body = await response.json();
  } catch {
    // empty or non-JSON body (e.g. the middleware's 401)
  }
  return { status: response.status, location: response.headers.get("location") ?? "", body };
}

// A whole second, 7 days ahead, written with an explicit +01:00 offset (not "Z"), so the server
// must honour the offset to read it back as the same instant.
function isoWithOffset(ms, offsetMinutes) {
  const shifted = new Date(Math.floor(ms / 1000) * 1000 + offsetMinutes * 60_000).toISOString().slice(0, 19);
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  return `${shifted}${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

const validEvent = {
  title: "Smoke: poranne bieganie",
  description: "Zdarzenie testowe ze skryptu smoke.",
  startsAt: isoWithOffset(Date.now() + 7 * 24 * 3600_000, 60),
  lat: 52.19,
  lng: 20.93,
  tags: ["bieganie", "joga"],
};

// Filled by the create step, read by the details-page steps that follow it.
let createdEvent = null;

const sameArray = (a, b) => Array.isArray(a) && a.length === b.length && a.every((v, i) => v === b[i]);

// Filled by the second user's join step.
let secondUserId = null;
const participantsPath = (id = createdEvent?.id ?? "missing-created-event") => `/api/events/${id}/participants`;
// No participation payload may contain either test user's email, anywhere.
const noEmail = (b) => {
  const text = JSON.stringify(b ?? null);
  return !text.includes(email) && !text.includes(email2);
};
// Exact ParticipationDTO shape (every participant too), and no email.
const isParticipation = (b) =>
  sameArray(Object.keys(b ?? {}).sort(), PARTICIPATION_KEYS) &&
  Array.isArray(b.participants) &&
  b.participants.every((p) => sameArray(Object.keys(p ?? {}).sort(), PARTICIPANT_KEYS)) &&
  noEmail(b);
const onlyAuthorListed = (b) =>
  isParticipation(b) &&
  b.participants.length === 1 &&
  b.participants[0].userId === createdEvent?.authorId &&
  b.participants[0].isAuthor === true &&
  b.participants[0].name === displayName;

// The first user's profile, always with their usual name: other steps rely on it.
const validProfile = {
  name: displayName,
  bio: "Gram w kosza.\nPiszcie: kosz@example.org",
  hobbies: ["joga", "koszykowka"],
};
const putProfile = (json) => requestJson("/api/profile", { method: "PUT", json });
const isProfile = (b, { bio, hobbies }) =>
  sameArray(Object.keys(b ?? {}).sort(), PROFILE_KEYS) &&
  b.userId === createdEvent?.authorId &&
  b.name === displayName &&
  b.bio === bio &&
  sameArray(b.hobbies, hobbies) &&
  noEmail(b);
const profilePath = () => `/profil/${createdEvent?.authorId ?? "missing-created-event"}`;

// Anonymous route sweep (test-plan risk #7): every page and API route under src/pages/, including ones
// added later, must answer an anonymous request with a redirect to sign-in (pages) or 401 (/api/*).
// The public allowlist below must stay the same as PUBLIC_PATH_PREFIXES / PUBLIC_PATHS_EXACT in
// src/middleware.ts: a route public there is skipped here, so widening one without the other shows up.
const SWEEP_PUBLIC_RULES = {
  prefixes: ["/auth/", "/_astro/", "/brand/"],
  exact: [
    "/api/auth/signin",
    "/api/auth/signup",
    "/api/auth/signout",
    "/favicon.png",
    "/favicon.svg",
    "/apple-touch-icon.png",
  ],
};
const SWEEP_PARAM_ID = "00000000-0000-4000-8000-000000000000";
const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const isSweepPublic = (path) =>
  SWEEP_PUBLIC_RULES.exact.includes(path) || SWEEP_PUBLIC_RULES.prefixes.some((p) => path.startsWith(p));

// Read from the repo checkout (CI runs smoke from it); resolved from this file, not the cwd.
function sweepRoutes() {
  const pagesDir = join(import.meta.dirname, "..", "src", "pages");
  const files = readdirSync(pagesDir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.(astro|ts)$/.test(d.name) && !d.name.endsWith(".d.ts"))
    .map((d) => join(d.parentPath, d.name));
  const routes = [];
  for (const file of files) {
    const segments = relative(pagesDir, file).split(/[\\/]/);
    // Astro does not route files or folders starting with "_".
    if (segments.some((s) => s.startsWith("_"))) continue;
    const parts = segments.map((s, i) => (i === segments.length - 1 ? s.replace(/\.(astro|ts)$/, "") : s));
    if (parts.at(-1) === "index") parts.pop();
    const path = "/" + parts.map((s) => (/^\[.+\]$/.test(s) ? SWEEP_PARAM_ID : s)).join("/");
    if (isSweepPublic(path)) continue;
    if (path.startsWith("/api/")) {
      const source = readFileSync(file, "utf8");
      const exported = HTTP_METHODS.filter((m) =>
        new RegExp(`export\\s+(const\\s+${m}\\b|(async\\s+)?function\\s+${m}\\b)`).test(source),
      );
      routes.push({ path, api: true, methods: [...new Set(["GET", ...exported])] });
    } else {
      routes.push({ path, api: false, methods: ["GET"] });
    }
  }
  return routes.sort((a, b) => a.path.localeCompare(b.path));
}

const sweptRoutes = sweepRoutes();
if (sweptRoutes.length === 0) {
  console.error("Route sweep found no routes under src/pages/: the walk is broken.");
  process.exit(1);
}
const sweepSteps = sweptRoutes.flatMap(({ path, api, methods }) =>
  methods.map((method) => [
    `sweep: anonymous ${method} ${path} is ${api ? "401" : "sent to signin"}`,
    () => request(path, { method, cookies: new Map() }),
    api ? { status: 401 } : { status: 302, location: "/auth/signin" },
  ]),
);
console.log(`Route sweep: ${sweepSteps.length} anonymous request(s) across ${sweptRoutes.length} route(s)\n`);

const steps = [
  // Runs first, while no one is signed in (each request also uses its own empty jar).
  ...sweepSteps,
  ["home redirects anonymous user", () => request("/"), { status: 302, location: "/auth/signin" }],
  ["sample api route rejects anonymous user", () => request("/api/nonexistent-probe"), { status: 401 }],
  // Brand assets must load signed out (sign-in page tab, link previews), not redirect to signin.
  ["favicon svg is public", () => request("/favicon.svg"), { status: 200 }],
  ["apple touch icon is public", () => request("/apple-touch-icon.png"), { status: 200 }],
  ["brand lockup is public", () => request("/brand/lokalsi-lockup.svg"), { status: 200 }],
  [
    "event link remembers itself for after signin",
    () => request(eventPath),
    { status: 302, exactLocation: `/auth/signin?next=${encodeURIComponent(eventPath)}` },
  ],
  [
    "signup rejects a missing name",
    () => request("/api/auth/signup", { method: "POST", form: { email: `noname-${email}`, password } }),
    { status: 302, location: "/auth/signup?error=" },
  ],
  [
    "signup creates account",
    () => request("/api/auth/signup", { method: "POST", form: { email, password, display_name: displayName } }),
    { status: 302, exactLocation: "/profil?start=1" },
  ],
  [
    "the session from sign-up opens the profile step",
    () => request("/profil?start=1"),
    { status: 200, html: (h) => h.includes("Witaj w Lokalsi!") && h.includes("Pomiń") && h.includes(displayName) },
  ],
  // Drops the sign-up session, so the signed-in steps below rest on the sign-in steps.
  [
    "signout ends the session from sign-up",
    () => request("/api/auth/signout", { method: "POST" }),
    { status: 302, location: "/" },
  ],
  ["home redirects after leaving the sign-up session", () => request("/"), { status: 302, location: "/auth/signin" }],
  [
    "signin rejects wrong password",
    () => request("/api/auth/signin", { method: "POST", form: { email, password: "wrong" } }),
    { status: 302, location: "/auth/signin?error=", error: "Nieprawidłowy e-mail lub hasło." },
  ],
  [
    "signin ignores a next pointing to another site",
    () => request("/api/auth/signin", { method: "POST", form: { email, password, next: "//evil.example" } }),
    { status: 302, exactLocation: "/" },
  ],
  [
    "signin returns to next",
    () => request("/api/auth/signin", { method: "POST", form: { email, password, next: eventPath } }),
    { status: 302, exactLocation: eventPath },
  ],
  [
    "signin accepts correct password",
    () => request("/api/auth/signin", { method: "POST", form: { email, password } }),
    { status: 302, exactLocation: "/" },
  ],
  [
    "events api stores exactly what was sent",
    async () => {
      const result = await requestJson("/api/events", { json: validEvent });
      if (result.status === 201) createdEvent = result.body;
      return result;
    },
    {
      status: 201,
      body: (b) =>
        sameArray(Object.keys(b ?? {}).sort(), EVENT_DTO_KEYS) &&
        b.authorName === displayName &&
        b.participantCount === 1 &&
        b.title === validEvent.title &&
        b.lat === validEvent.lat &&
        b?.lng === validEvent.lng &&
        sameArray(b?.tags, validEvent.tags) &&
        Date.parse(b?.startsAt) === Date.parse(validEvent.startsAt) &&
        typeof b?.authorId === "string" &&
        b.authorId.length > 0,
    },
  ],
  [
    "events api rejects a location outside Włochy",
    () => requestJson("/api/events", { json: { ...validEvent, lat: 50.06, lng: 19.94 } }),
    { status: 400, body: (b) => Boolean(b?.errors?.location) },
  ],
  [
    "events api rejects a start time in the past",
    () =>
      requestJson("/api/events", { json: { ...validEvent, startsAt: new Date(Date.now() - 3600_000).toISOString() } }),
    { status: 400, body: (b) => Boolean(b?.errors?.startsAt) },
  ],
  [
    "events api rejects an empty tag list",
    () => requestJson("/api/events", { json: { ...validEvent, tags: [] } }),
    { status: 400, body: (b) => Boolean(b?.errors?.tags) },
  ],
  [
    "events api rejects malformed JSON",
    () => requestJson("/api/events", { raw: "{not json" }),
    { status: 400, body: (b) => Boolean(b?.errors) },
  ],
  [
    "event details page shows the event and its creator",
    () => request(`/wydarzenia/${createdEvent?.id ?? "missing-created-event"}`),
    {
      status: 200,
      // <title> and the server-rendered fallback (the map itself renders client-only).
      html: (h) => h.includes(`<title>${validEvent.title}</title>`) && h.includes(`Utworzone przez: ${displayName}`),
    },
  ],
  ["event details page: unknown id is 404", () => request(`/wydarzenia/${randomUUID()}`), { status: 404 }],
  ["event details page: malformed id is 404", () => request("/wydarzenia/not-a-uuid"), { status: 404 }],
  [
    "participants: the author is listed alone, as author",
    () => requestJson(participantsPath(), { method: "GET" }),
    { status: 200, body: (b) => onlyAuthorListed(b) && b.joined === true && b.state === "author" },
  ],
  [
    "participants: the author cannot leave",
    () => requestJson(participantsPath(), { method: "DELETE" }),
    { status: 409, body: (b) => typeof b?.message === "string" && noEmail(b) },
  ],
  [
    "participants: the author is still listed after the refused leave",
    () => requestJson(participantsPath(), { method: "GET" }),
    { status: 200, body: (b) => onlyAuthorListed(b) && b.state === "author" },
  ],
  [
    "second user signs up",
    () =>
      request("/api/auth/signup", {
        method: "POST",
        form: { email: email2, password, display_name: displayName2 },
        cookies: jar2,
      }),
    { status: 302, exactLocation: "/profil?start=1" },
  ],
  [
    "second user signs in",
    () => request("/api/auth/signin", { method: "POST", form: { email: email2, password }, cookies: jar2 }),
    { status: 302, exactLocation: "/" },
  ],
  [
    "participants: the second user joins",
    async () => {
      const result = await requestJson(participantsPath(), { method: "POST", cookies: jar2 });
      secondUserId = result.body?.participants?.find?.((p) => p.name === displayName2)?.userId ?? null;
      return result;
    },
    {
      status: 200,
      body: (b) =>
        isParticipation(b) &&
        b.joined === true &&
        b.state === "can-leave" &&
        b.participants.length === 2 &&
        b.participants.some((p) => p.name === displayName2 && p.isAuthor === false),
    },
  ],
  [
    "participants: a repeated join changes nothing",
    () => requestJson(participantsPath(), { method: "POST", cookies: jar2 }),
    {
      status: 200,
      body: (b) =>
        isParticipation(b) &&
        b.joined === true &&
        b.participants.length === 2 &&
        b.participants.filter((p) => p.userId === secondUserId).length === 1,
    },
  ],
  [
    "participants: the author sees both, author first",
    () => requestJson(participantsPath(), { method: "GET" }),
    {
      status: 200,
      body: (b) =>
        isParticipation(b) &&
        b.state === "author" &&
        b.participants.length === 2 &&
        b.participants[0].userId === createdEvent?.authorId &&
        b.participants[0].isAuthor === true &&
        b.participants[1].userId === secondUserId &&
        b.participants[1].name === displayName2,
    },
  ],
  [
    "participants: the second user leaves",
    () => requestJson(participantsPath(), { method: "DELETE", cookies: jar2 }),
    {
      status: 200,
      body: (b) =>
        isParticipation(b) &&
        b.joined === false &&
        b.state === "can-join" &&
        b.participants.length === 1 &&
        !b.participants.some((p) => p.userId === secondUserId),
    },
  ],
  [
    "participants: unknown event is 404",
    () => requestJson(participantsPath(randomUUID()), { method: "GET" }),
    { status: 404, body: (b) => typeof b?.message === "string" },
  ],
  [
    "participants: joining an unknown event is 404",
    () => requestJson(participantsPath(randomUUID()), { method: "POST", cookies: jar2 }),
    { status: 404, body: (b) => typeof b?.message === "string" },
  ],
  [
    "participants: malformed event id is 404",
    () => requestJson(participantsPath("not-a-uuid"), { method: "GET" }),
    { status: 404, body: (b) => typeof b?.message === "string" },
  ],
  [
    "profile api stores what was sent, hobbies in list order",
    () => putProfile(validProfile),
    { status: 200, body: (b) => isProfile(b, { bio: validProfile.bio, hobbies: ["koszykowka", "joga"] }) },
  ],
  [
    "own profile page is filled with the saved description",
    () => request("/profil"),
    { status: 200, html: (h) => h.includes("Twój profil") && h.includes("Gram w kosza.") && !h.includes("Pomiń") },
  ],
  [
    "profile api rejects an invalid name",
    () => putProfile({ ...validProfile, name: email }),
    { status: 400, body: (b) => sameArray(Object.keys(b?.errors ?? {}), ["name"]) },
  ],
  [
    "profile api rejects a 301-character description",
    () => putProfile({ ...validProfile, bio: "x".repeat(301) }),
    { status: 400, body: (b) => sameArray(Object.keys(b?.errors ?? {}), ["bio"]) },
  ],
  [
    "profile api rejects inne as a hobby",
    () => putProfile({ ...validProfile, hobbies: ["inne"] }),
    { status: 400, body: (b) => sameArray(Object.keys(b?.errors ?? {}), ["hobbies"]) },
  ],
  [
    "profile api rejects malformed JSON",
    () => requestJson("/api/profile", { method: "PUT", raw: "{not json" }),
    { status: 400, body: (b) => Boolean(b?.errors) },
  ],
  [
    "the second user sees the first user's profile (unchanged by the rejected saves), without any account email",
    () => request(`${profilePath()}?next=${encodeURIComponent(eventPath)}`, { cookies: jar2 }),
    {
      status: 200,
      html: (h) =>
        h.includes(displayName) &&
        h.includes("Gram w kosza.") &&
        h.includes("koszykówka") &&
        h.includes("joga") &&
        h.includes(`href="${eventPath}"`) &&
        !h.includes("Edytuj profil") &&
        noEmail(h),
    },
  ],
  [
    "profile page ignores a next pointing to another site",
    () => request(`${profilePath()}?next=//evil.example`, { cookies: jar2 }),
    { status: 200, html: (h) => h.includes("Wróć do mapy") && !h.includes("evil.example") },
  ],
  [
    "own public profile page offers editing",
    () => request(profilePath()),
    { status: 200, html: (h) => h.includes("Edytuj profil") },
  ],
  [
    "profile api clears the description and hobbies",
    () => putProfile({ name: displayName, bio: "  ", hobbies: [] }),
    { status: 200, body: (b) => isProfile(b, { bio: null, hobbies: [] }) },
  ],
  [
    "an empty profile page says so",
    () => request(profilePath(), { cookies: jar2 }),
    { status: 200, html: (h) => h.includes("Brak opisu.") && h.includes("Nie wybrano hobby.") },
  ],
  ["profile page: unknown id is 404", () => request(`/profil/${randomUUID()}`), { status: 404 }],
  ["profile page: malformed id is 404", () => request("/profil/not-a-uuid"), { status: 404 }],
  ["signed-in user bounces off signin page", () => request("/auth/signin"), { status: 302, location: "/" }],
  [
    "signed-in user on signin page goes to next",
    () => request(`/auth/signin?next=${encodeURIComponent(eventPath)}`),
    { status: 302, exactLocation: eventPath },
  ],
  ["named user is sent away from the name page", () => request("/profil/imie"), { status: 302, exactLocation: "/" }],
  [
    "home renders for signed-in user, with a link to their profile",
    () => request("/"),
    { status: 200, html: (h) => h.includes('href="/profil"') },
  ],
  ["signout clears session", () => request("/api/auth/signout", { method: "POST" }), { status: 302, location: "/" }],
  ["home redirects after signout", () => request("/"), { status: 302, location: "/auth/signin" }],
  ["events api rejects anonymous user", () => requestJson("/api/events", { json: validEvent }), { status: 401 }],
  ["participants api: anonymous GET is 401", () => requestJson(participantsPath(), { method: "GET" }), { status: 401 }],
  [
    "participants api: anonymous POST is 401",
    () => requestJson(participantsPath(), { method: "POST" }),
    { status: 401 },
  ],
  [
    "participants api: anonymous DELETE is 401",
    () => requestJson(participantsPath(), { method: "DELETE" }),
    { status: 401 },
  ],
];

let failed = 0;
for (const [name, run, expected] of steps) {
  const actual = await run();
  const actualError = new URLSearchParams(actual.location.split("?")[1] ?? "").get("error");
  const ok =
    actual.status === expected.status &&
    (expected.location === undefined || actual.location.startsWith(expected.location)) &&
    (expected.exactLocation === undefined || actual.location === expected.exactLocation) &&
    (expected.error === undefined || actualError === expected.error) &&
    (expected.body === undefined || expected.body(actual.body)) &&
    (expected.html === undefined || expected.html(actual.html));
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  -> ${actual.status} ${actual.location}`);
  if (!ok) {
    failed++;
    console.log(`      expected ${expected.status} ${expected.exactLocation ?? expected.location ?? ""}`);
    if (expected.error !== undefined)
      console.log(`      expected error "${expected.error}", got "${actualError ?? ""}"`);
    if (expected.body !== undefined) console.log(`      body check failed on ${JSON.stringify(actual.body)}`);
    if (expected.html !== undefined) console.log(`      html check failed on ${actual.html.slice(0, 500)}`);
  }
}

console.log(failed ? `\n${failed} step(s) failed` : "\nAll smoke steps passed");
process.exit(failed ? 1 : 0);
