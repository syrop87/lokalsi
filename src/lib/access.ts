// Routing decisions of the middleware, kept free of astro:* imports so they can be unit-tested.

export const NAME_PAGE = "/profil/imie";

/** `target`, remembering the requested page as `next` unless it is the plain map. */
function withNext(target: string, pathname: string, search: string): string {
  if (pathname === "/" && !search) return target;
  return `${target}?next=${encodeURIComponent(pathname + search)}`;
}

/** Where to send an anonymous page request. */
export function signinRedirect(pathname: string, search: string): string {
  return withNext("/auth/signin", pathname, search);
}

export type NameGateDecision = { kind: "allow" } | { kind: "redirect"; location: string } | { kind: "forbidden" };

// Reachable without a name: the name page and its API, sign-in/out, and static assets.
const EXEMPT_EXACT = [NAME_PAGE, "/api/profile/name", "/favicon.png"];
const EXEMPT_PREFIXES = ["/api/auth/", "/auth/", "/_astro/"];

/**
 * A signed-in user without a display name must set one before using the site: pages redirect to
 * the name page (remembering where they were going), every other API route answers 403.
 */
export function nameGate({
  pathname,
  search,
  hasName,
}: {
  pathname: string;
  search: string;
  hasName: boolean;
}): NameGateDecision {
  if (hasName) return { kind: "allow" };
  if (EXEMPT_EXACT.includes(pathname) || EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return { kind: "allow" };
  }
  if (pathname.startsWith("/api/")) return { kind: "forbidden" };
  return { kind: "redirect", location: withNext(NAME_PAGE, pathname, search) };
}
