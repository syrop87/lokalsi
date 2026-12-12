import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PlacingBannerProps {
  /** A save error to show instead of the placing hint. */
  error: string | null;
  onCancel: () => void;
}

/** The banner at the top of the map while the user picks a spot for a new event. */
export default function PlacingBanner({ error, onCancel }: PlacingBannerProps) {
  return (
    <div className="bg-background absolute inset-x-2 top-2 z-[1000] flex items-center justify-between gap-3 rounded-lg border px-4 py-2 shadow-lg">
      <span className={cn("text-sm", error && "text-destructive")} role="status">
        {error ?? "Dotknij mapy, aby wskazać miejsce"}
      </span>
      <Button type="button" variant="outline" size="sm" onClick={onCancel}>
        Anuluj
      </Button>
    </div>
  );
}
