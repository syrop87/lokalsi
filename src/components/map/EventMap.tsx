import { useState } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";

import { formatEventDate } from "@/lib/dates";
import { AREA_BOUNDS, MAP_CENTER, MAP_MIN_ZOOM, MAP_ZOOM, TILE_ATTRIBUTION, TILE_URL } from "@/lib/map-config";
import { tagLabel } from "@/lib/tags";
import type { EventDTO } from "@/types";

import { eventPinIcon } from "./eventPin";

interface EventMapProps {
  initialEvents: EventDTO[];
}

const MAX_BOUNDS: [[number, number], [number, number]] = [
  [AREA_BOUNDS.south, AREA_BOUNDS.west],
  [AREA_BOUNDS.north, AREA_BOUNDS.east],
];

export default function EventMap({ initialEvents }: EventMapProps) {
  // Held in state so the create flow can append new events without a reload.
  const [events] = useState<EventDTO[]>(initialEvents);

  return (
    // Own stacking context: Leaflet panes/controls (z-index 400–1000) stay below z-50 overlays.
    <div className="relative isolate z-0 h-full w-full">
      <MapContainer
        center={MAP_CENTER}
        zoom={MAP_ZOOM}
        minZoom={MAP_MIN_ZOOM}
        maxBounds={MAX_BOUNDS}
        maxBoundsViscosity={1}
        className="h-full w-full"
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        {events.map((event) => (
          <Marker key={event.id} position={[event.lat, event.lng]} icon={eventPinIcon}>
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
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
