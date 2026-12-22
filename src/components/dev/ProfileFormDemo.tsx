import type { ProfileFormStatus, ProfileFormValues } from "@/components/hooks/useProfileForm";
import { ProfileFormFields } from "@/components/profile/ProfileForm";
import type { ProfileErrors } from "@/lib/profile-schema";

interface ProfileFormDemoProps {
  values: ProfileFormValues;
  status?: ProfileFormStatus;
  fieldErrors?: ProfileErrors;
  formError?: string | null;
}

const noop = () => undefined;

/** ProfileFormFields with no-op handlers, so the /dev/ui kitchen sink can hydrate it (functions can't cross an island). */
export default function ProfileFormDemo({
  values,
  status = "idle",
  fieldErrors = {},
  formError = null,
}: ProfileFormDemoProps) {
  return (
    <ProfileFormFields
      values={values}
      status={status}
      fieldErrors={fieldErrors}
      formError={formError}
      onChange={noop}
      onToggleHobby={noop}
      onSubmit={noop}
    />
  );
}
