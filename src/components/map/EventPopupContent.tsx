import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatEventDate } from "@/lib/dates";
import { authorLabel } from "@/lib/display-name";
import { participantCountLabel } from "@/lib/participation";
import type { EventDTO } from "@/types";

import TagList from "./TagList";

interface EventPopupContentProps {
  event: EventDTO;
  /** Matches one of the viewer's hobbies. */
  recommended?: boolean;
  onShowDetails: (event: EventDTO) => void;
}

/** The body of an event's map popup, kept free of Leaflet so it can render on its own. */
export default function EventPopupContent({ event, recommended, onShowDetails }: EventPopupContentProps) {
  return (
    <div className="space-y-1">
      <p className="text-base font-semibold">{event.title}</p>
      <p className="text-muted-foreground text-sm">{formatEventDate(event.startsAt)}</p>
      {recommended && <Badge>Pasuje do Twoich hobby</Badge>}
      <TagList tags={event.tags} />
      <p className="text-muted-foreground text-sm">Utworzone przez: {authorLabel(event.authorName)}</p>
      <p className="text-muted-foreground text-sm">{participantCountLabel(event.participantCount)}</p>
      <Button
        type="button"
        size="sm"
        className="mt-1 w-full"
        onClick={() => {
          onShowDetails(event);
        }}
      >
        Szczegóły
      </Button>
    </div>
  );
}
