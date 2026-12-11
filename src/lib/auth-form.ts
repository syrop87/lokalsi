import { parseDisplayName } from "@/lib/display-name";
import { safeNextPath } from "@/lib/redirect";

export interface Credentials {
  email: string;
  password: string;
}

export interface SignUpFields extends Credentials {
  displayName: string;
}

export interface SignInFields {
  /** null when email or password is missing (see readCredentials). */
  credentials: Credentials | null;
  /** Where to go after signing in; always a safe same-site path ("/" by default). */
  next: string;
}

async function readForm(request: Request): Promise<FormData | null> {
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

function credentialsFromForm(form: FormData): Credentials | null {
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return null;
  }

  return { email: email.trim(), password };
}

/**
 * Reads email and password from a form POST. Returns null when the body is not a form
 * or when a field is missing, not a string, or empty.
 */
export async function readCredentials(request: Request): Promise<Credentials | null> {
  const form = await readForm(request);
  return form ? credentialsFromForm(form) : null;
}

/**
 * Reads the signup form: credentials as in readCredentials plus a valid `display_name` (trimmed).
 * Returns null when the body is not a form, a credential is missing, or the name is missing or invalid.
 */
export async function readSignUp(request: Request): Promise<SignUpFields | null> {
  const form = await readForm(request);
  if (!form) return null;

  const credentials = credentialsFromForm(form);
  const name = parseDisplayName(form.get("display_name"));
  if (!credentials || !name.ok) return null;

  return { ...credentials, displayName: name.name };
}

/** Reads the sign-in form: credentials as in readCredentials plus the guarded `next` path. */
export async function readSignIn(request: Request): Promise<SignInFields> {
  const form = await readForm(request);
  if (!form) return { credentials: null, next: "/" };

  return { credentials: credentialsFromForm(form), next: safeNextPath(form.get("next")) };
}
