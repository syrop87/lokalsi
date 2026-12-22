import { useId } from "react";

import { Toggle } from "@/components/ui/toggle";
import { tagLabel } from "@/lib/tags";
import type { TagSlug } from "@/types";

import FieldError from "./FieldError";

interface TagToggleGroupProps {
  legend: string;
  /** The tags to offer, in display order. */
  slugs: readonly TagSlug[];
  selected: readonly TagSlug[];
  disabled?: boolean;
  error?: string;
  onToggle: (slug: TagSlug) => void;
}

/** A set of on/off tag buttons: an event's tags or a profile's hobbies. */
export default function TagToggleGroup({ legend, slugs, selected, disabled, error, onToggle }: TagToggleGroupProps) {
  const errorId = useId();
  return (
    <fieldset className="space-y-2" aria-describedby={error ? errorId : undefined}>
      <legend className="mb-2 text-sm leading-none font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {slugs.map((slug) => (
          <Toggle
            key={slug}
            variant="outline"
            size="sm"
            className="rounded-full px-3"
            pressed={selected.includes(slug)}
            disabled={disabled}
            onPressedChange={() => {
              onToggle(slug);
            }}
          >
            {tagLabel(slug)}
          </Toggle>
        ))}
      </div>
      <FieldError id={errorId} message={error} />
    </fieldset>
  );
}
