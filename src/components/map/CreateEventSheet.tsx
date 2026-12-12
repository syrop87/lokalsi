import { useId, useState, type SubmitEvent } from "react";

import type { CreateEventFormValues } from "@/components/hooks/useCreateEvent";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Toggle } from "@/components/ui/toggle";
import type { CreateEventErrors } from "@/lib/event-schema";
import { EVENT_TAGS } from "@/lib/tags";
import type { TagSlug } from "@/types";

interface CreateEventSheetProps {
  open: boolean;
  submitting: boolean;
  fieldErrors: CreateEventErrors;
  formError: string | null;
  onSubmit: (form: CreateEventFormValues) => void;
  onCancel: () => void;
}

const EMPTY_FORM: CreateEventFormValues = { title: "", description: "", startsAtLocal: "", tags: [] };

export default function CreateEventSheet({
  open,
  submitting,
  fieldErrors,
  formError,
  onSubmit,
  onCancel,
}: CreateEventSheetProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && !submitting) onCancel();
      }}
    >
      <SheetContent side="bottom" showCloseButton={false} className="max-h-[85dvh] gap-0 rounded-t-xl">
        <SheetHeader className="shrink-0 border-b">
          <SheetTitle>Nowe wydarzenie</SheetTitle>
          <SheetDescription>Uzupełnij szczegóły wydarzenia w wybranym miejscu.</SheetDescription>
        </SheetHeader>
        {/* Mounted only while the sheet is open, so each new draft starts with an empty form. */}
        <CreateEventForm
          submitting={submitting}
          fieldErrors={fieldErrors}
          formError={formError}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      </SheetContent>
    </Sheet>
  );
}

export type CreateEventFormProps = Omit<CreateEventSheetProps, "open">;

export function CreateEventForm({ submitting, fieldErrors, formError, onSubmit, onCancel }: CreateEventFormProps) {
  const id = useId();
  const [form, setForm] = useState<CreateEventFormValues>(EMPTY_FORM);

  const update = <K extends keyof CreateEventFormValues>(key: K, value: CreateEventFormValues[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const toggleTag = (slug: TagSlug) => {
    setForm((current) => ({
      ...current,
      tags: current.tags.includes(slug) ? current.tags.filter((t) => t !== slug) : [...current.tags, slug],
    }));
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!submitting) onSubmit(form);
  };

  const errorId = (field: string) => `${id}-${field}-error`;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {/* Location and form-level errors have no field of their own, so they sit above the form. */}
        {[fieldErrors.location, formError].map(
          (message) =>
            message && (
              <p key={message} role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
                {message}
              </p>
            ),
        )}

        <div className="space-y-2">
          <Label htmlFor={`${id}-title`}>Tytuł</Label>
          <Input
            id={`${id}-title`}
            disabled={submitting}
            value={form.title}
            maxLength={80}
            onChange={(e) => {
              update("title", e.target.value);
            }}
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={fieldErrors.title ? errorId("title") : undefined}
          />
          <FieldError id={errorId("title")} message={fieldErrors.title} />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${id}-description`}>Opis</Label>
          <Textarea
            id={`${id}-description`}
            disabled={submitting}
            value={form.description}
            maxLength={1000}
            rows={3}
            onChange={(e) => {
              update("description", e.target.value);
            }}
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={fieldErrors.description ? errorId("description") : undefined}
          />
          <FieldError id={errorId("description")} message={fieldErrors.description} />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${id}-startsAt`}>Data i godzina (czas polski)</Label>
          <Input
            id={`${id}-startsAt`}
            disabled={submitting}
            type="datetime-local"
            value={form.startsAtLocal}
            onChange={(e) => {
              update("startsAtLocal", e.target.value);
            }}
            aria-invalid={Boolean(fieldErrors.startsAt)}
            aria-describedby={fieldErrors.startsAt ? errorId("startsAt") : undefined}
          />
          <FieldError id={errorId("startsAt")} message={fieldErrors.startsAt} />
        </div>

        <fieldset className="space-y-2" aria-describedby={fieldErrors.tags ? errorId("tags") : undefined}>
          <legend className="mb-2 text-sm leading-none font-medium">Tagi</legend>
          <div className="flex flex-wrap gap-2">
            {EVENT_TAGS.map((tag) => {
              const selected = form.tags.includes(tag.slug);
              return (
                <Toggle
                  key={tag.slug}
                  variant="outline"
                  size="sm"
                  className="rounded-full px-3"
                  pressed={selected}
                  disabled={submitting}
                  onPressedChange={() => {
                    toggleTag(tag.slug);
                  }}
                >
                  {tag.label}
                </Toggle>
              );
            })}
          </div>
          <FieldError id={errorId("tags")} message={fieldErrors.tags} />
        </fieldset>
      </div>

      <div className="flex shrink-0 gap-2 border-t p-4">
        <Button type="button" variant="outline" className="flex-1" onClick={onCancel} disabled={submitting}>
          Anuluj
        </Button>
        <Button type="submit" className="flex-1" disabled={submitting}>
          {submitting ? "Zapisywanie…" : "Zapisz"}
        </Button>
      </div>
    </form>
  );
}

export function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} className="text-destructive text-sm">
      {message}
    </p>
  );
}
