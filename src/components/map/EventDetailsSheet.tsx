import { useState } from "react";

import { useParticipants, type ParticipantsStatus } from "@/components/hooks/useParticipants";
import { useShareLink } from "@/components/hooks/useShareLink";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatEventDate, isPastEvent } from "@/lib/dates";
import { authorLabel } from "@/lib/display-name";
import { eventShareUrl } from "@/lib/share";
import type { EventDTO, ParticipationDTO, ParticipationState } from "@/types";

import ParticipantList from "./ParticipantList";
import TagList from "./TagList";

interface EventDetailsSheetProps {
  /** The event to show; null closes the sheet. */
  event: EventDTO | null;
  onClose: () => void;
  /** Called with the new participant count after the viewer joins or leaves. */
  onParticipationChange?: (eventId: string, count: number) => void;
}

export default function EventDetailsSheet({ event, onClose, onParticipationChange }: EventDetailsSheetProps) {
  // Keeps the last event on screen while the sheet slides out after `event` becomes null.
  const [shown, setShown] = useState<EventDTO | null>(event);
  if (event !== null && event !== shown) setShown(event);
  const current = event ?? shown;
  const { status: shareStatus, share } = useShareLink();
  const participation = useParticipants(event?.id ?? null);

  const changeParticipation = async (action: () => Promise<ParticipationDTO | null>, eventId: string) => {
    const result = await action();
    if (result) onParticipationChange?.(eventId, result.participants.length);
  };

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
              <TagList tags={current.tags} />
              <p className="text-sm break-words whitespace-pre-line">{current.description}</p>
              <ParticipantsSection
                eventId={current.id}
                status={participation.status}
                data={participation.data}
                onRetry={participation.reload}
              />
              <p className="text-muted-foreground text-sm">Utworzone przez: {authorLabel(current.authorName)}</p>
            </div>
            {participation.actionError && <ActionError message={participation.actionError} />}
            {shareStatus === "failed" && (
              <p role="status" className="text-muted-foreground shrink-0 border-t px-4 pt-3 text-sm">
                Nie udało się udostępnić. Skopiuj link:{" "}
                <span className="text-foreground break-all select-all">
                  {eventShareUrl(window.location.origin, current.id)}
                </span>
              </p>
            )}
            <div className="shrink-0 space-y-2 border-t p-4">
              <ParticipationAction
                state={participation.data?.state ?? null}
                pending={participation.pending}
                onJoin={() => void changeParticipation(participation.join, current.id)}
                onLeave={() => void changeParticipation(participation.leave, current.id)}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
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
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

interface ParticipantsSectionProps {
  eventId: string;
  status: ParticipantsStatus;
  data: ParticipationDTO | null;
  onRetry: () => void;
}

/** The participant list, or its loading / error line. Exported for the /dev/ui kitchen sink. */
export function ParticipantsSection({ eventId, status, data, onRetry }: ParticipantsSectionProps) {
  // A failed join or leave keeps the last list, so data wins over the load status.
  if (data) return <ParticipantList eventId={eventId} participants={data.participants} />;
  if (status === "error") {
    return (
      <div role="status" className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
        <span className="text-muted-foreground">Nie udało się wczytać uczestników.</span>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Spróbuj ponownie
        </Button>
      </div>
    );
  }
  if (status === "loading") {
    return (
      <p role="status" className="text-muted-foreground text-sm">
        Wczytywanie uczestników…
      </p>
    );
  }
  return null;
}

interface ParticipationActionProps {
  /** null while the participation state is not known yet: nothing to offer. */
  state: ParticipationState | null;
  pending: boolean;
  onJoin: () => void;
  onLeave: () => void;
}

/** The one thing the viewer may do: join, leave, or a note why not. Exported for the /dev/ui kitchen sink. */
export function ParticipationAction({ state, pending, onJoin, onLeave }: ParticipationActionProps) {
  if (state === null) return null;
  if (state === "author" || state === "closed") {
    return (
      <p className="text-muted-foreground text-center text-sm">
        {state === "author" ? "Jesteś autorem" : "Zapisy zamknięte"}
      </p>
    );
  }
  const joining = state === "can-join";
  const label = joining ? (pending ? "Dołączanie…" : "Dołącz") : pending ? "Wypisywanie…" : "Wypisz się";
  return (
    <Button
      type="button"
      className="w-full"
      disabled={pending}
      aria-busy={pending}
      onClick={joining ? onJoin : onLeave}
    >
      {label}
    </Button>
  );
}

/** A failed join or leave, in Polish. Exported for the /dev/ui kitchen sink. */
export function ActionError({ message }: { message: string }) {
  return (
    <p role="status" className="text-destructive shrink-0 border-t px-4 pt-3 text-sm">
      {message}
    </p>
  );
}
