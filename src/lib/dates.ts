// Warsaw wall-clock ↔ exact-moment helpers. Correct on a UTC Worker and in any browser time zone:
// the Warsaw offset always comes from Intl with timeZone "Europe/Warsaw", never from Date's local getters.

const TIME_ZONE = "Europe/Warsaw";
const DAY_MS = 24 * 60 * 60 * 1000;
const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
});

/** Warsaw's UTC offset in ms at the given instant. */
function warsawOffsetMs(instantMs: number): number {
  const p = Object.fromEntries(
    partsFormatter.formatToParts(new Date(instantMs)).map((part) => [part.type, Number(part.value)]),
  );
  const wallMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wallMs - (instantMs - (instantMs % 1000));
}

/**
 * Reads a `datetime-local` value (`YYYY-MM-DDTHH:mm`) as Europe/Warsaw time and returns the UTC ISO string.
 * A time inside the spring gap is moved forward by the gap; a time in the autumn overlap takes the first
 * occurrence (CEST) — the Temporal "compatible" disambiguation. Returns null for malformed input.
 */
export function warsawLocalToIso(value: string): string | null {
  const match = LOCAL_PATTERN.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  if (month < 1 || month > 12 || hour > 23 || minute > 59) return null;

  const wallMs = Date.UTC(year, month - 1, day, hour, minute);
  if (new Date(wallMs).getUTCDate() !== day) return null; // e.g. 31 April

  const offsetBefore = warsawOffsetMs(wallMs - DAY_MS);
  const offsetAfter = warsawOffsetMs(wallMs + DAY_MS);

  const earlier = wallMs - offsetBefore;
  if (warsawOffsetMs(earlier) === offsetBefore) return new Date(earlier).toISOString(); // normal or overlap
  const later = wallMs - offsetAfter;
  if (warsawOffsetMs(later) === offsetAfter) return new Date(later).toISOString();
  return new Date(earlier).toISOString(); // spring gap: shift forward by the gap
}

const displayFormatter = new Intl.DateTimeFormat("pl-PL", {
  timeZone: TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Formats an exact moment as a Polish Warsaw date and time, e.g. "czw., 10 gru 2026, 18:00". */
export function formatEventDate(iso: string): string {
  return displayFormatter.format(new Date(iso));
}

/** Today's 00:00 in Warsaw (for the given instant) as an exact moment, in ms. */
function warsawMidnightMs(now: Date): number {
  const p = Object.fromEntries(partsFormatter.formatToParts(now).map((part) => [part.type, part.value]));
  const pad = (value: string) => value.padStart(2, "0");
  // Midnight is never inside a Polish DST gap or overlap (changes happen at 02:00/03:00).
  const iso = warsawLocalToIso(`${p.year}-${pad(p.month)}-${pad(p.day)}T00:00`);
  if (!iso) throw new Error(`cannot compute Warsaw midnight for ${now.toISOString()}`);
  return Date.parse(iso);
}

/**
 * True when the event started before today's 00:00 in Warsaw: the exact complement of the
 * upcoming_events view, so an event from earlier today is not past yet.
 */
export function isPastEvent(startsAtIso: string, now: Date): boolean {
  return Date.parse(startsAtIso) < warsawMidnightMs(now);
}
