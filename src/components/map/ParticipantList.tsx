import { useId } from "react";

import { Badge } from "@/components/ui/badge";
import { authorLabel } from "@/lib/display-name";
import { participantProfilePath } from "@/lib/share";
import type { ParticipantDTO } from "@/types";

interface ParticipantListProps {
  /** The event the list belongs to: each profile links back to it. */
  eventId: string;
  participants: ParticipantDTO[];
}

/**
 * "Uczestnicy (N)" and one row per person, in the server's order (author first). Names only, each linked to
 * the person's profile; never an email.
 */
export default function ParticipantList({ eventId, participants }: ParticipantListProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h3 id={headingId} className="text-sm font-semibold">
        Uczestnicy ({participants.length})
      </h3>
      <ul className="divide-y rounded-md border">
        {participants.map((participant) => (
          <li key={participant.userId} className="flex items-center justify-between gap-2 pr-3 text-sm">
            <a
              href={participantProfilePath(participant.userId, eventId)}
              className="focus-visible:outline-ring flex min-h-11 min-w-0 flex-1 items-center rounded-md px-3 focus-visible:outline-2 focus-visible:-outline-offset-2"
            >
              <span className="truncate underline underline-offset-2">{authorLabel(participant.name)}</span>
            </a>
            {participant.isAuthor && <Badge variant="secondary">autor</Badge>}
          </li>
        ))}
      </ul>
    </section>
  );
}
