// The single source of truth for event tag slugs and their Polish labels.
// The slugs are repeated in the events migration's check constraint; tags.test.ts keeps the two in sync.
export const EVENT_TAGS = [
  { slug: "koszykowka", label: "koszykówka" },
  { slug: "pilka-nozna", label: "piłka nożna" },
  { slug: "siatkowka", label: "siatkówka" },
  { slug: "bieganie", label: "bieganie" },
  { slug: "nordic-walking", label: "nordic walking" },
  { slug: "tenis", label: "tenis" },
  { slug: "spacery-z-psem", label: "spacery z psem" },
  { slug: "obserwowanie-ptakow", label: "obserwowanie ptaków" },
  { slug: "zabawy-z-dziecmi", label: "zabawy z dziećmi" },
  { slug: "szachy", label: "szachy" },
  { slug: "joga", label: "joga" },
  { slug: "ogrodnictwo", label: "ogrodnictwo" },
  { slug: "rolki", label: "rolki" },
  { slug: "rower", label: "rower" },
  { slug: "frisbee", label: "frisbee" },
  { slug: "inne", label: "inne" },
] as const;

export type TagSlug = (typeof EVENT_TAGS)[number]["slug"];

/** Every slug except `inne`: the hobbies a profile can pick (S-02) and recommendations match on (S-06). */
export const HOBBY_TAG_SLUGS: readonly TagSlug[] = EVENT_TAGS.map((t) => t.slug).filter((slug) => slug !== "inne");

const LABELS = new Map<string, string>(EVENT_TAGS.map((t) => [t.slug, t.label]));

export function isTagSlug(value: string): value is TagSlug {
  return LABELS.has(value);
}

export function tagLabel(slug: TagSlug): string {
  return LABELS.get(slug) ?? slug;
}
