import { useCallback, useEffect, useRef, useState } from "react";

import { isParticipationDTO, NETWORK_ERROR_MESSAGE, participationErrorMessage } from "@/lib/participation-response";
import type { ParticipationDTO } from "@/types";

export type ParticipantsStatus = "idle" | "loading" | "ready" | "error";

function participantsUrl(eventId: string): string {
  return `/api/events/${encodeURIComponent(eventId)}/participants`;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * An event's participants while its details sheet is open, plus join / leave. Nothing is optimistic:
 * the list changes only to what the server answers. A null `eventId` (sheet closed) keeps the last list on
 * screen for the closing animation but drops any answer still in flight.
 */
export function useParticipants(eventId: string | null) {
  const [status, setStatus] = useState<ParticipantsStatus>(eventId ? "loading" : "idle");
  const [data, setData] = useState<ParticipationDTO | null>(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  // Bumped by reload() to fetch the same event again.
  const [loadKey, setLoadKey] = useState(0);

  // A newly opened event starts from scratch: no earlier event's list, error or pending action.
  const [trackedId, setTrackedId] = useState(eventId);
  if (eventId !== trackedId) {
    setTrackedId(eventId);
    setPending(false);
    if (eventId) {
      setData(null);
      setActionError(null);
      setStatus("loading");
    }
  }

  // The event open right now, read after an await to drop answers meant for an event that's no longer open.
  const openIdRef = useRef(eventId);
  useEffect(() => {
    openIdRef.current = eventId;
  }, [eventId]);

  useEffect(() => {
    if (!eventId) return;
    let ignore = false;
    const load = async () => {
      try {
        const response = await fetch(participantsUrl(eventId));
        const body = await readJson(response);
        if (ignore) return;
        if (response.ok && isParticipationDTO(body)) {
          setData(body);
          setStatus("ready");
        } else {
          setStatus("error");
        }
      } catch {
        if (!ignore) setStatus("error");
      }
    };
    void load();
    return () => {
      ignore = true;
    };
  }, [eventId, loadKey]);

  const reload = useCallback(() => {
    setStatus("loading");
    setLoadKey((key) => key + 1);
  }, []);

  const change = useCallback(
    async (method: "POST" | "DELETE"): Promise<ParticipationDTO | null> => {
      if (!eventId || pending) return null;
      setPending(true);
      setActionError(null);

      let response: Response;
      try {
        response = await fetch(participantsUrl(eventId), { method });
      } catch {
        if (openIdRef.current === eventId) {
          setActionError(NETWORK_ERROR_MESSAGE);
          setPending(false);
        }
        return null;
      }

      const body = await readJson(response);
      if (openIdRef.current !== eventId) return null;
      setPending(false);

      if (response.ok && isParticipationDTO(body)) {
        setData(body);
        setStatus("ready");
        return body;
      }
      // The previous list stays on screen; only the error line is new.
      setActionError(participationErrorMessage(response.status, body));
      return null;
    },
    [eventId, pending],
  );

  const join = useCallback(() => change("POST"), [change]);
  const leave = useCallback(() => change("DELETE"), [change]);

  return { status, data, pending, actionError, join, leave, reload };
}
