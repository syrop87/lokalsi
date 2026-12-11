import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatEventDate, isPastEvent } from "@/lib/dates";
import { authorLabel } from "@/lib/display-name";
import { tagLabel } from "@/lib/tags";
import type { EventDTO } from "@/types";

interface EventDetailsSheetProps {
  /** The event to show; null closes the sheet. */
  event: EventDTO | null;
  onClose: () => void;
}

export default function EventDetailsSheet({ event, onClose }: EventDetailsSheetProps) {
  // Keeps the last event on screen while the sheet slides out after `event` becomes null.
  const [shown, setShown] = useState<EventDTO | null>(event);
  if (event !== null && event !== shown) setShown(event);
  const current = event ?? shown;

  return (
    <Sheet
      open={event !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent side="bottom" showCloseButton={false} className="max-h-[85dvh] gap-0 rounded-t-xl">
        {current && (
          <>
            <SheetHeader className="shrink-0 border-b">
              <SheetTitle className="text-lg">{current.title}</SheetTitle>
              <SheetDescription>{formatEventDate(current.startsAt)}</SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              {isPastEvent(current.startsAt, new Date()) && (
                <p role="status" className="bg-muted text-muted-foreground rounded-md px-3 py-2 text-sm">
                  To wydarzenie już się odbyło
                </p>
              )}
              {current.tags.length > 0 && (
                <ul className="flex flex-wrap gap-1">
                  {current.tags.map((tag) => (
                    <li key={tag} className="bg-secondary rounded-full px-2 py-0.5 text-xs">
                      {tagLabel(tag)}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-sm break-words whitespace-pre-line">{current.description}</p>
              <p className="text-muted-foreground text-sm">Utworzone przez: {authorLabel(current.authorName)}</p>
            </div>
            <div className="flex shrink-0 border-t p-4">
              <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
                Zamknij
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
