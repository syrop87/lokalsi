import { Badge } from "@/components/ui/badge";
import { tagLabel } from "@/lib/tags";
import type { TagSlug } from "@/types";

/** An event's tags as read-only badges; renders nothing when there are none. */
export default function TagList({ tags }: { tags: TagSlug[] }) {
  if (tags.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <li key={tag}>
          <Badge variant="secondary">{tagLabel(tag)}</Badge>
        </li>
      ))}
    </ul>
  );
}
