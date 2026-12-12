// Smoke test: proves the built app, the Cloudflare adapter and the Supabase auth flow still work together.
// Zero dependencies on purpose. Run against a live server: BASE_URL=http://localhost:4321 node scripts/smoke.mjs

import { randomUUID } from "node:crypto";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4321";
const email = `smoke-${Date.now()}@example.com`;
const password = "Smoke-Test-Passw0rd!";
const displayName = "Smoke Sąsiad";
// Any well-formed id: only redirects to it are checked with this path (Location headers, never the page).
const eventPath = "/wydarzenia/00000000-0000-4000-8000-000000000000";
// The exact key set of EventDTO (src/types.ts): nothing else about the creator may leak into the payload.
const EVENT_DTO_KEYS = ["authorId", "authorName", "description", "id", "lat", "lng", "startsAt", "tags", "title"];
const jar = new Map();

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
    const { readFileSync } = await import("node:fs");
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

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function storeCookies(response) {
  for (const raw of response.headers.getSetCookie()) {
    const [pair, ...attrs] = raw.split(";");
    const [name, ...rest] = pair.split("=");
    const expired = attrs.some((a) => /max-age=0/i.test(a.trim()));
    if (expired) jar.delete(name.trim());
    else jar.set(name.trim(), rest.join("="));
  }
}

async function request(path, { method = "GET", form } = {}) {
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: {
      Cookie: cookieHeader(),
      Origin: BASE_URL,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  storeCookies(response);
  return { status: response.status, location: response.headers.get("location") ?? "", html: await response.text() };
}

// JSON variant for API routes: same cookie jar. `raw` sends a body verbatim (e.g. malformed JSON).
async function requestJson(path, { method = "POST", json, raw } = {}) {
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: { Cookie: cookieHeader(), Origin: BASE_URL, "Content-Type": "application/json" },
    body: raw ?? JSON.stringify(json),
  });
  storeCookies(response);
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

const steps = [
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
    { status: 302, location: "/auth/confirm-email" },
  ],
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
    { status: 302, location: "/" },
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
  ["signed-in user bounces off signin page", () => request("/auth/signin"), { status: 302, location: "/" }],
  [
    "signed-in user on signin page goes to next",
    () => request(`/auth/signin?next=${encodeURIComponent(eventPath)}`),
    { status: 302, exactLocation: eventPath },
  ],
  ["named user is sent away from the name page", () => request("/profil/imie"), { status: 302, exactLocation: "/" }],
  ["home renders for signed-in user", () => request("/"), { status: 200 }],
  ["signout clears session", () => request("/api/auth/signout", { method: "POST" }), { status: 302, location: "/" }],
  ["home redirects after signout", () => request("/"), { status: 302, location: "/auth/signin" }],
  ["events api rejects anonymous user", () => requestJson("/api/events", { json: validEvent }), { status: 401 }],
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
