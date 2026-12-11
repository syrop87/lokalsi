// Map parameters for Warszawa–Włochy (research §1). Shared by the map, the create form and the API.

export const MAP_CENTER: [number, number] = [52.19, 20.93];
export const MAP_ZOOM = 12;
export const MAP_MIN_ZOOM = 11;

/** The area events may be placed in: a rectangle around Włochy, bounds inclusive. */
export const AREA_BOUNDS = { south: 52.12, west: 20.85, north: 52.235, east: 21.02 } as const;

export function isInsideArea(lat: number, lng: number): boolean {
  return lat >= AREA_BOUNDS.south && lat <= AREA_BOUNDS.north && lng >= AREA_BOUNDS.west && lng <= AREA_BOUNDS.east;
}

export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
