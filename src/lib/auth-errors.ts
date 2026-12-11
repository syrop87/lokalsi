import { DISPLAY_NAME_MAX } from "@/lib/display-name";

export const SUPABASE_NOT_CONFIGURED_MESSAGE = "Usługa logowania nie jest skonfigurowana.";
export const INVALID_FORM_MESSAGE = "Wypełnij wszystkie pola.";
export const INVALID_SIGNUP_FORM_MESSAGE = `Wypełnij wszystkie pola. Imię może mieć maks. ${DISPLAY_NAME_MAX} znaków i nie może zawierać znaku @.`;

const GENERIC_MESSAGES = {
  signin: "Nie udało się zalogować. Spróbuj ponownie.",
  signup: "Nie udało się utworzyć konta. Spróbuj ponownie.",
} as const;

const KNOWN_MESSAGES: Record<string, string> = {
  invalid_credentials: "Nieprawidłowy e-mail lub hasło.",
  user_already_exists: "Konto z tym adresem e-mail już istnieje.",
  email_exists: "Konto z tym adresem e-mail już istnieje.",
  weak_password: "Hasło jest zbyt słabe. Wybierz dłuższe, trudniejsze do odgadnięcia hasło.",
  over_request_rate_limit: "Zbyt wiele prób. Spróbuj ponownie za chwilę.",
  over_email_send_rate_limit: "Zbyt wiele prób. Spróbuj ponownie za chwilę.",
  email_address_invalid: "Podany adres e-mail jest nieprawidłowy.",
};

export function polishAuthError(error: { code?: string; message: string }, context: "signin" | "signup"): string {
  const known = error.code ? KNOWN_MESSAGES[error.code] : undefined;
  return known ?? GENERIC_MESSAGES[context];
}
