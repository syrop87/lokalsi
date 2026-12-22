import { useId } from "react";

import { Badge } from "@/components/ui/badge";
import { authorLabel } from "@/lib/display-name";
import type { ParticipantDTO } from "@/types";

/** "Uczestnicy (N)" and one row per person, in the server's order (author first). Names only, never an email. */
export default function ParticipantList({ participants }: { participants: ParticipantDTO[] }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h3 id={headingId} className="text-sm font-semibold">
        Uczestnicy ({participants.length})
      </h3>
      <ul className="divide-y rounded-md border">
        {participants.map((participant) => (
          <li key={participant.userId} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
            <span className="min-w-0 truncate">{authorLabel(participant.name)}</span>
            {participant.isAuthor && <Badge variant="secondary">autor</Badge>}
          </li>
        ))}
      </ul>
    </section>
  );
}
