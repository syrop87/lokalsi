import L from "leaflet";

// CSS-styled pin (styles in src/styles/global.css under `.event-pin`). A divIcon avoids Leaflet's
// default image markers, whose icon URLs break under Vite bundling.
export const eventPinIcon = L.divIcon({
  className: "event-pin",
  html: '<span class="event-pin__dot"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28],
});

// An event matching one of the viewer's hobbies (styles under `.event-pin--recommended`).
export const recommendedPinIcon = L.divIcon({
  className: "event-pin event-pin--recommended",
  html: '<span class="event-pin__dot"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28],
});

// The not-yet-saved pin placed during the create flow (styles under `.event-pin--draft`).
export const draftPinIcon = L.divIcon({
  className: "event-pin event-pin--draft",
  html: '<span class="event-pin__dot"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});
