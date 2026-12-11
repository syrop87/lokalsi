import { useState } from "react";

import { useShareLink } from "@/components/hooks/useShareLink";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatEventDate, isPastEvent } from "@/lib/dates";
import { authorLabel } from "@/lib/display-name";
import { eventShareUrl } from "@/lib/share";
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
  const { status: shareStatus, share } = useShareLink();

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
            {shareStatus === "failed" && (
              <p role="status" className="text-muted-foreground shrink-0 border-t px-4 pt-3 text-sm">
                Nie udało się udostępnić. Skopiuj link:{" "}
                <span className="text-foreground break-all select-all">
                  {eventShareUrl(window.location.origin, current.id)}
                </span>
              </p>
            )}
            <div className="flex shrink-0 gap-2 border-t p-4">
              <Button
                type="button"
                className="flex-1"
                onClick={() => {
                  void share(current);
                }}
              >
                {shareStatus === "copied" ? "Skopiowano link" : "Udostępnij"}
              </Button>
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
