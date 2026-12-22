import { useId, type SubmitEvent } from "react";

import FieldError from "@/components/form/FieldError";
import TagToggleGroup from "@/components/form/TagToggleGroup";
import { useProfileForm, type ProfileFormStatus, type ProfileFormValues } from "@/components/hooks/useProfileForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DISPLAY_NAME_MAX } from "@/lib/display-name";
import { BIO_MAX_LENGTH, type ProfileErrors, type ProfileField } from "@/lib/profile-schema";
import { HOBBY_TAG_SLUGS } from "@/lib/tags";
import type { ProfileDTO, TagSlug } from "@/types";

interface ProfileFormProps {
  profile: ProfileDTO;
  /** Page to open after a successful save; without it, saving stays on the page. */
  continueTo?: string;
}

/** The signed-in user's own profile. */
export default function ProfileForm({ profile, continueTo }: ProfileFormProps) {
  const form = useProfileForm(profile);

  const handleSubmit = async () => {
    const saved = await form.save();
    if (saved && continueTo) window.location.assign(continueTo);
  };

  return (
    <ProfileFormFields
      values={form.values}
      status={form.status}
      fieldErrors={form.fieldErrors}
      formError={form.formError}
      onChange={form.update}
      onToggleHobby={form.toggleHobby}
      onSubmit={() => void handleSubmit()}
    />
  );
}

export interface ProfileFormFieldsProps {
  values: ProfileFormValues;
  status: ProfileFormStatus;
  fieldErrors: ProfileErrors;
  formError: string | null;
  onChange: <K extends ProfileField>(field: K, value: ProfileFormValues[K]) => void;
  onToggleHobby: (slug: TagSlug) => void;
  onSubmit: () => void;
}

/** The form without its data flow, so every state can be shown on its own. */
export function ProfileFormFields({
  values,
  status,
  fieldErrors,
  formError,
  onChange,
  onToggleHobby,
  onSubmit,
}: ProfileFormFieldsProps) {
  const id = useId();
  const saving = status === "saving";
  const bioHintId = `${id}-bio-hint`;
  const bioErrorId = `${id}-bio-error`;
  const nameErrorId = `${id}-name-error`;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!saving) onSubmit();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {formError && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
          {formError}
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor={`${id}-name`}>Imię</Label>
        <Input
          id={`${id}-name`}
          disabled={saving}
          value={values.name}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="given-name"
          onChange={(e) => {
            onChange("name", e.target.value);
          }}
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={fieldErrors.name ? nameErrorId : undefined}
        />
        <FieldError id={nameErrorId} message={fieldErrors.name} />
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${id}-bio`}>O mnie</Label>
        <Textarea
          id={`${id}-bio`}
          disabled={saving}
          value={values.bio}
          maxLength={BIO_MAX_LENGTH}
          rows={4}
          placeholder="Np. od niedawna mieszkam we Włochach i szukam kogoś do gry w kosza."
          onChange={(e) => {
            onChange("bio", e.target.value);
          }}
          aria-invalid={Boolean(fieldErrors.bio)}
          aria-describedby={fieldErrors.bio ? `${bioHintId} ${bioErrorId}` : bioHintId}
        />
        <div id={bioHintId} className="text-muted-foreground flex justify-between gap-3 text-sm">
          <span>Widoczne dla zalogowanych sąsiadów.</span>
          <span className="shrink-0">
            {values.bio.length}/{BIO_MAX_LENGTH}
          </span>
        </div>
        <FieldError id={bioErrorId} message={fieldErrors.bio} />
      </div>

      <TagToggleGroup
        legend="Hobby"
        slugs={HOBBY_TAG_SLUGS}
        selected={values.hobbies}
        disabled={saving}
        error={fieldErrors.hobbies}
        onToggle={onToggleHobby}
      />

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={saving} aria-busy={saving}>
          {saving ? "Zapisywanie…" : "Zapisz"}
        </Button>
        {/* Always present, so screen readers announce the change. */}
        <p role="status" className="text-muted-foreground text-sm">
          {status === "saved" ? "Zapisano" : ""}
        </p>
      </div>
    </form>
  );
}
