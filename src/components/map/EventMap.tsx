import { useEffect, useRef, useState } from "react";
import type { Marker as LeafletMarker } from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";

import { useCreateEvent, type CreateEventFormValues, type DraftPosition } from "@/components/hooks/useCreateEvent";
import { useEventDetails } from "@/components/hooks/useEventDetails";
import { Button } from "@/components/ui/button";
import { AREA_BOUNDS, MAP_CENTER, MAP_MIN_ZOOM, MAP_ZOOM, TILE_ATTRIBUTION, TILE_URL } from "@/lib/map-config";
import { isRecommended } from "@/lib/recommendation";
import { cn } from "@/lib/utils";
import type { EventDTO, TagSlug } from "@/types";

import CreateEventSheet from "./CreateEventSheet";
import EventDetailsSheet from "./EventDetailsSheet";
import EventPopupContent from "./EventPopupContent";
import MapEmptyState from "./MapEmptyState";
import PlacingBanner from "./PlacingBanner";
import { draftPinIcon, eventPinIcon, recommendedPinIcon } from "./eventPin";

interface EventMapProps {
  initialEvents: EventDTO[];
  /** The viewer's hobbies: events with a matching tag are recommended. Empty when unset or not loaded. */
  hobbies: TagSlug[];
  /** Opened from a /wydarzenia/<id> link: its sheet is open on load and the map starts centred on it. */
  initialOpenEvent?: EventDTO;
  /** The server could not load events: the page shows an error notice, so no empty state. */
  loadFailed?: boolean;
}

const MAX_BOUNDS: [[number, number], [number, number]] = [
  [AREA_BOUNDS.south, AREA_BOUNDS.west],
  [AREA_BOUNDS.north, AREA_BOUNDS.east],
];

export default function EventMap({ initialEvents, hobbies, initialOpenEvent, loadFailed }: EventMapProps) {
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

  // The viewer's own join or leave: the popup count follows without a reload.
  const handleParticipationChange = (eventId: string, count: number) => {
    setEvents((current) =>
      current.map((event) => (event.id === eventId ? { ...event, participantCount: count } : event)),
    );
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
        <PopupBoundsHandler />
        {create.status === "placing" && <PlacementHandler onPlace={create.placeDraft} />}
        {events.map((event) => (
          <EventMarker
            key={event.id}
            event={event}
            recommended={isRecommended(event.tags, hobbies)}
            autoOpen={event.id === openEventId}
            onShowDetails={details.open}
          />
        ))}
        {create.draftPosition && (
          <Marker
            position={[create.draftPosition.lat, create.draftPosition.lng]}
            icon={draftPinIcon}
            interactive={false}
          />
        )}
      </MapContainer>

      {events.length === 0 && !loadFailed && create.status === "idle" && <MapEmptyState />}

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

      {create.status === "placing" && <PlacingBanner error={create.formError} onCancel={create.cancel} />}

      <CreateEventSheet
        open={sheetOpen}
        submitting={create.status === "submitting"}
        fieldErrors={create.fieldErrors}
        formError={create.formError}
        onSubmit={(form) => void handleSubmit(form)}
        onCancel={create.cancel}
      />

      <EventDetailsSheet
        event={details.openEvent}
        onClose={details.close}
        onParticipationChange={handleParticipationChange}
      />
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

/**
 * Lifts the map's max bounds while a popup is open. Otherwise Leaflet pans to fit a popup near the edge
 * and the bounds pull the map straight back, cutting the popup off.
 */
function PopupBoundsHandler() {
  const restoreTimer = useRef<number | undefined>(undefined);

  const map = useMapEvents({
    popupopen: () => {
      window.clearTimeout(restoreTimer.current);
      map.setMaxBounds(null);
    },
    // Deferred: switching pins closes the old popup just before opening the next one, and restoring
    // in between would start a pan that competes with the next popup's.
    popupclose: () => {
      window.clearTimeout(restoreTimer.current);
      restoreTimer.current = window.setTimeout(() => {
        map.setMaxBounds(MAX_BOUNDS);
      }, 0);
    },
  });

  useEffect(
    () => () => {
      window.clearTimeout(restoreTimer.current);
    },
    [],
  );

  return null;
}

interface EventMarkerProps {
  event: EventDTO;
  /** Matches one of the viewer's hobbies: distinct pin, and a badge in the popup. */
  recommended: boolean;
  autoOpen: boolean;
  onShowDetails: (event: EventDTO) => void;
}

function EventMarker({ event, recommended, autoOpen, onShowDetails }: EventMarkerProps) {
  const markerRef = useRef<LeafletMarker>(null);

  // A just-created event opens its popup so the author sees it landed.
  useEffect(() => {
    if (autoOpen) markerRef.current?.openPopup();
  }, [autoOpen]);

  return (
    <Marker
      ref={markerRef}
      position={[event.lat, event.lng]}
      icon={recommended ? recommendedPinIcon : eventPinIcon}
      // The pin's accessible name: Leaflet applies `alt` only to <img> icons.
      title={recommended ? `${event.title} – pasuje do Twoich hobby` : event.title}
    >
      <Popup>
        <EventPopupContent event={event} recommended={recommended} onShowDetails={onShowDetails} />
      </Popup>
    </Marker>
  );
}
