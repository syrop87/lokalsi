/** The shareable details route of an event: the one link the map, the sheet and sharing agree on. */
export function eventPath(id: string): string {
  return `/wydarzenia/${encodeURIComponent(id)}`;
}

/** The absolute link to share; built from the id, never read from the address bar. */
export function eventShareUrl(origin: string, id: string): string {
  return `${origin}${eventPath(id)}`;
}

export type ShareMethod = "native" | "clipboard" | "none";

/** The subset of `navigator` sharing depends on; a plain object in tests. */
export interface ShareCapabilities {
  share?: unknown;
  clipboard?: { writeText?: unknown };
}

/** Native share sheet on phones, the clipboard elsewhere, none when the browser offers neither. */
export function pickShareMethod(nav: ShareCapabilities): ShareMethod {
  if (typeof nav.share === "function") return "native";
  if (typeof nav.clipboard?.writeText === "function") return "clipboard";
  return "none";
}
