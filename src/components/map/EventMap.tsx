import { useEffect, useRef, useState } from "react";
import type { Marker as LeafletMarker } from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";

import { useCreateEvent, type CreateEventFormValues, type DraftPosition } from "@/components/hooks/useCreateEvent";
import { useEventDetails } from "@/components/hooks/useEventDetails";
import { Button } from "@/components/ui/button";
import { formatEventDate } from "@/lib/dates";
import { authorLabel } from "@/lib/display-name";
import { AREA_BOUNDS, MAP_CENTER, MAP_MIN_ZOOM, MAP_ZOOM, TILE_ATTRIBUTION, TILE_URL } from "@/lib/map-config";
import { tagLabel } from "@/lib/tags";
import { cn } from "@/lib/utils";
import type { EventDTO } from "@/types";

import CreateEventSheet from "./CreateEventSheet";
import EventDetailsSheet from "./EventDetailsSheet";
import { draftPinIcon, eventPinIcon } from "./eventPin";

interface EventMapProps {
  initialEvents: EventDTO[];
  /** Opened from a /wydarzenia/<id> link: its sheet is open on load and the map starts centred on it. */
  initialOpenEvent?: EventDTO;
}

const MAX_BOUNDS: [[number, number], [number, number]] = [
  [AREA_BOUNDS.south, AREA_BOUNDS.west],
  [AREA_BOUNDS.north, AREA_BOUNDS.east],
];

export default function EventMap({ initialEvents, initialOpenEvent }: EventMapProps) {
  // Held in state so the create flow can append new events without a reload.
  const [events, setEvents] = useState<EventDTO[]>(initialEvents);
  const [openEventId, setOpenEventId] = useState<string | null>(null);
  const create = useCreateEvent();
  const details = useEventDetails(events, initialOpenEvent);

  const handleSubmit = async (form: CreateEventFormValues) => {
    const event = await create.submit(form);
    if (event) {
      setEvents((current) => [...current, event]);
      setOpenEventId(event.id);
    }
  };

  const sheetOpen = create.status === "editing" || create.status === "submitting";

  return (
    // Own stacking context: Leaflet panes/controls (z-index 400–1000) and the floating controls below
    // stay under the portalled z-50 sheet.
    <div className={cn("relative isolate z-0 h-full w-full", create.status === "placing" && "map-placing")}>
      <MapContainer
        center={initialOpenEvent ? [initialOpenEvent.lat, initialOpenEvent.lng] : MAP_CENTER}
        zoom={MAP_ZOOM}
        minZoom={MAP_MIN_ZOOM}
        maxBounds={MAX_BOUNDS}
        maxBoundsViscosity={1}
        className="h-full w-full"
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        {create.status === "placing" && <PlacementHandler onPlace={create.placeDraft} />}
        {events.map((event) => (
          <EventMarker key={event.id} event={event} autoOpen={event.id === openEventId} onShowDetails={details.open} />
        ))}
        {create.draftPosition && (
          <Marker
            position={[create.draftPosition.lat, create.draftPosition.lng]}
            icon={draftPinIcon}
            interactive={false}
          />
        )}
      </MapContainer>

      {create.status === "idle" && (
        <Button
          type="button"
          size="lg"
          onClick={create.startPlacing}
          className="absolute right-4 bottom-8 z-[1000] rounded-full shadow-lg"
        >
          Dodaj wydarzenie
        </Button>
      )}

      {create.status === "placing" && (
        <div className="bg-background absolute inset-x-2 top-2 z-[1000] flex items-center justify-between gap-3 rounded-lg border px-4 py-2 shadow-lg">
          <span className={cn("text-sm", create.formError && "text-destructive")} role="status">
            {create.formError ?? "Dotknij mapy, aby wskazać miejsce"}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={create.cancel}>
            Anuluj
          </Button>
        </div>
      )}

      <CreateEventSheet
        open={sheetOpen}
        submitting={create.status === "submitting"}
        fieldErrors={create.fieldErrors}
        formError={create.formError}
        onSubmit={(form) => void handleSubmit(form)}
        onCancel={create.cancel}
      />

      <EventDetailsSheet event={details.openEvent} onClose={details.close} />
    </div>
  );
}

function PlacementHandler({ onPlace }: { onPlace: (position: DraftPosition) => void }) {
  useMapEvents({
    click: (e) => {
      onPlace({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

interface EventMarkerProps {
  event: EventDTO;
  autoOpen: boolean;
  onShowDetails: (event: EventDTO) => void;
}

function EventMarker({ event, autoOpen, onShowDetails }: EventMarkerProps) {
  const markerRef = useRef<LeafletMarker>(null);

  // A just-created event opens its popup so the author sees it landed.
  useEffect(() => {
    if (autoOpen) markerRef.current?.openPopup();
  }, [autoOpen]);

  return (
    <Marker ref={markerRef} position={[event.lat, event.lng]} icon={eventPinIcon}>
      <Popup>
        <div className="space-y-1">
          <p className="text-base font-semibold">{event.title}</p>
          <p className="text-muted-foreground text-sm">{formatEventDate(event.startsAt)}</p>
          {event.tags.length > 0 && (
            <ul className="flex flex-wrap gap-1">
              {event.tags.map((tag) => (
                <li key={tag} className="bg-secondary rounded-full px-2 py-0.5 text-xs">
                  {tagLabel(tag)}
                </li>
              ))}
            </ul>
          )}
          <p className="text-muted-foreground text-sm">Utworzone przez: {authorLabel(event.authorName)}</p>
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
      </Popup>
    </Marker>
  );
}
