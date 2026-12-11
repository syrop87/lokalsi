import React, { useState } from "react";
import { Check, User } from "lucide-react";
import { FormField } from "@/components/auth/FormField";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { ServerError } from "@/components/auth/ServerError";
import { DISPLAY_NAME_MAX, parseDisplayName } from "@/lib/display-name";

interface Props {
  serverError?: string | null;
  /** Page to continue to after saving; sent back as a hidden field. */
  next?: string | null;
}

export default function DisplayNameForm({ serverError, next }: Props) {
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | undefined>();

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    if (!displayName.trim()) {
      setError("Imię jest wymagane");
      e.preventDefault();
      return;
    }
    const name = parseDisplayName(displayName);
    if (!name.ok) {
      setError(name.error);
      e.preventDefault();
    }
  }

  return (
    <form method="POST" action="/api/profile/name" className="space-y-4" onSubmit={handleSubmit} noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}

      <FormField
        id="displayName"
        name="display_name"
        label="Imię"
        value={displayName}
        onChange={(v) => {
          setDisplayName(v);
          setError(undefined);
        }}
        placeholder={`Np. Ania (maks. ${DISPLAY_NAME_MAX} znaków)`}
        error={error}
        icon={<User className="size-4" />}
      />

      <ServerError message={serverError} />

      <SubmitButton pendingText="Zapisywanie..." icon={<Check className="size-4" />}>
        Zapisz i przejdź dalej
      </SubmitButton>
    </form>
  );
}
