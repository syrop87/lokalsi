import { defineMiddleware } from "astro:middleware";
import { NAME_PAGE, nameGate, signinRedirect } from "@/lib/access";
import { safeNextPath } from "@/lib/redirect";
import { getOwnDisplayName } from "@/lib/services/profiles";
import { createClient } from "@/lib/supabase";

// Default-deny: anything not matched here requires a session. Add public routes deliberately.
// Note: "/auth/" is a prefix, so every page added under /auth/ is public by default.
const PUBLIC_PATH_PREFIXES = ["/auth/", "/_astro/", "/brand/"];
const PUBLIC_PATHS_EXACT = [
  "/api/auth/signin",
  "/api/auth/signup",
  "/api/auth/signout",
  "/favicon.png",
  "/favicon.svg",
  "/apple-touch-icon.png",
];
const SIGNED_OUT_ONLY_PATHS = ["/auth/signin", "/auth/signup"];

const NAME_REQUIRED_MESSAGE = "Uzupełnij imię, aby kontynuować.";

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS_EXACT.includes(pathname) || PUBLIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export const onRequest = defineMiddleware(async (context, next) => {
  const supabase = createClient(context.request.headers, context.cookies);

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    context.locals.user = user ?? null;
  } else {
    context.locals.user = null;
  }
  context.locals.displayName = null;

  const { pathname, search } = context.url;
  const { user } = context.locals;

  if (!user) {
    if (!isPublicPath(pathname)) {
      if (pathname.startsWith("/api/")) {
        return new Response(null, { status: 401 });
      }
      return context.redirect(signinRedirect(pathname, search));
    }
    return next();
  }

  if (SIGNED_OUT_ONLY_PATHS.includes(pathname)) {
    return context.redirect(pathname === "/auth/signin" ? safeNextPath(context.url.searchParams.get("next")) : "/");
  }

  if (supabase && !isPublicPath(pathname)) {
    let hasName = true;
    try {
      context.locals.displayName = await getOwnDisplayName(supabase, user.id);
      hasName = context.locals.displayName !== null;
    } catch (error) {
      // Fail open: a database outage must not lock everyone out; the UI falls back to "Sąsiad(ka)".
      // eslint-disable-next-line no-console
      console.error("display name lookup failed", error);
    }

    // The name is set once; a user who already has one continues where they were going.
    if (pathname === NAME_PAGE && context.locals.displayName !== null) {
      return context.redirect(safeNextPath(context.url.searchParams.get("next")));
    }

    const decision = nameGate({ pathname, search, hasName });
    if (decision.kind === "redirect") {
      return context.redirect(decision.location);
    }
    if (decision.kind === "forbidden") {
      return new Response(JSON.stringify({ message: NAME_REQUIRED_MESSAGE }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  return next();
});
