const NEXT_PATH_MAX = 512;

/**
 * Returns `raw` if it is safe to redirect to after login or the name prompt, otherwise "/".
 *
 * Safe means a same-site page path: it starts with a single "/", has no backslash, whitespace or
 * control character (browsers strip tabs/newlines and read "\" as "/", so "/\t/evil" or "/\evil"
 * would become "//evil", another site), and is not an API or auth route.
 */
export function safeNextPath(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > NEXT_PATH_MAX) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/";
  // eslint-disable-next-line no-control-regex
  if (/[\\\s\u0000-\u001f\u007f]/.test(raw)) return "/";
  if (raw.startsWith("/api/") || raw.startsWith("/auth/")) return "/";
  return raw;
}
