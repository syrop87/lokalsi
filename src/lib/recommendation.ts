import { HOBBY_TAG_SLUGS, type TagSlug } from "@/lib/tags";

/**
 * Whether an event is recommended to a user: one of its tags is one of their hobbies.
 * `inne` is not a hobby, so it never makes a match.
 */
export function isRecommended(eventTags: readonly TagSlug[], hobbies: readonly TagSlug[]): boolean {
  return eventTags.some((tag) => HOBBY_TAG_SLUGS.includes(tag) && hobbies.includes(tag));
}
