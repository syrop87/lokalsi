import type { CreateEventErrors } from "@/lib/event-schema";

import { CreateEventForm } from "@/components/map/CreateEventSheet";

interface CreateEventFormDemoProps {
  submitting?: boolean;
  fieldErrors?: CreateEventErrors;
  formError?: string | null;
}

const noop = () => undefined;

/** CreateEventForm with no-op handlers, so the /dev/ui kitchen sink can hydrate it (functions can't cross an island). */
export default function CreateEventFormDemo({
  submitting = false,
  fieldErrors = {},
  formError = null,
}: CreateEventFormDemoProps) {
  return (
    <CreateEventForm
      submitting={submitting}
      fieldErrors={fieldErrors}
      formError={formError}
      onSubmit={noop}
      onCancel={noop}
    />
  );
}
