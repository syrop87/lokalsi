import { useCallback, useEffect, useState } from "react";

import type { EventDTO } from "@/types";

const DETAILS_PATH = /^\/wydarzenia\/([^/]+)\/?$/;
const HOME_PATH = "/";

/** Marks history entries this hook pushed, so closing can step back instead of adding another entry. */
interface DetailsHistoryState {
  lokalsiEventDetails: true;
}

function isPushedByApp(state: unknown): state is DetailsHistoryState {
  return typeof state === "object" && state !== null && "lokalsiEventDetails" in state;
}

function detailsPath(id: string): string {
  return `/wydarzenia/${encodeURIComponent(id)}`;
}

/**
 * The event details sheet, kept in sync with the address bar: an open sheet is `/wydarzenia/<id>`,
 * a closed one is `/`. Back closes the sheet; forward reopens it.
 */
export function useEventDetails(events: EventDTO[], initialOpenEvent?: EventDTO) {
  // A shared link opens the sheet on load, without a history entry of its own.
  const [openEvent, setOpenEvent] = useState<EventDTO | null>(initialOpenEvent ?? null);

  useEffect(() => {
    const onPopState = () => {
      const id = DETAILS_PATH.exec(window.location.pathname)?.[1];
      if (!id) {
        setOpenEvent(null);
        return;
      }
      const decoded = decodeURIComponent(id);
      // A past event is not in the upcoming list, but may be the one the page was opened with.
      const found =
        events.find((event) => event.id === decoded) ??
        (initialOpenEvent?.id === decoded ? initialOpenEvent : undefined);
      setOpenEvent(found ?? null);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, [events, initialOpenEvent]);

  const open = useCallback((event: EventDTO) => {
    const state: DetailsHistoryState = { lokalsiEventDetails: true };
    // Switching from one open event to another replaces the entry, so back still leads to the map.
    if (isPushedByApp(window.history.state)) window.history.replaceState(state, "", detailsPath(event.id));
    else window.history.pushState(state, "", detailsPath(event.id));
    setOpenEvent(event);
  }, []);

  const close = useCallback(() => {
    setOpenEvent(null);
    // Already back on the map (e.g. a repeated close): nothing to undo in the history.
    if (!DETAILS_PATH.test(window.location.pathname)) return;
    if (isPushedByApp(window.history.state)) {
      // Pops our own entry, so back after closing does not reopen the sheet.
      window.history.back();
    } else {
      // Opened from a link: there is no entry of ours to pop, and back would leave the site.
      window.history.replaceState(null, "", HOME_PATH);
    }
  }, []);

  return { openEvent, open, close };
}
