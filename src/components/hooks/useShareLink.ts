import { useCallback, useEffect, useState } from "react";

import { formatEventDate } from "@/lib/dates";
import { eventShareUrl, pickShareMethod } from "@/lib/share";
import type { EventDTO } from "@/types";

export type ShareStatus = "idle" | "copied" | "failed";

const STATUS_RESET_MS = 3000;

async function copyToClipboard(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}

/** Shares an event's link: the phone's share sheet when available, otherwise a copy to the clipboard. */
export function useShareLink() {
  const [status, setStatus] = useState<ShareStatus>("idle");

  // "Copied" / "failed" are momentary feedback; the button returns to its label afterwards.
  useEffect(() => {
    if (status === "idle") return;
    const timer = window.setTimeout(() => {
      setStatus("idle");
    }, STATUS_RESET_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [status]);

  const share = useCallback(async (event: EventDTO) => {
    const url = eventShareUrl(window.location.origin, event.id);
    const method = pickShareMethod(navigator);

    if (method === "native") {
      try {
        await navigator.share({ title: event.title, text: `${event.title} – ${formatEventDate(event.startsAt)}`, url });
        return;
      } catch (error) {
        // The user closed the share sheet: nothing to report.
        if (error instanceof DOMException && error.name === "AbortError") return;
        // Anything else (e.g. not allowed in this context): try the clipboard instead.
      }
    }

    // copyToClipboard also reports false where the clipboard API is missing (native-only browsers).
    if (method !== "none" && (await copyToClipboard(url))) {
      setStatus("copied");
      return;
    }
    setStatus("failed");
  }, []);

  return { status, share };
}
