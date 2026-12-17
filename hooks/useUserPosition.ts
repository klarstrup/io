import { useSyncExternalStore } from "react";
import type { UserPosition } from "../models/nearby";

interface UserPositionState {
  position: UserPosition | null;
  isLocating: boolean;
  /** Whether requestUserPosition could find it, if the user wants it to */
  canAsk: boolean;
  /** Why it couldn't be found, the last time */
  failure: "denied" | "unavailable" | "timeout" | null;
}

const unknownPosition: UserPositionState = {
  position: null,
  isLocating: false,
  canAsk: false,
  failure: null,
};
let state = unknownPosition;
/**
 * Set in localStorage once it's been allowed. Until a page has used the
 * position, Safari says it'd have to ask, even when it's been allowed to.
 */
const ALLOWED_KEY = "user-position-allowed";
const listeners = new Set<() => void>();
const setState = (newState: UserPositionState) => {
  state = newState;
  for (const listener of listeners) listener();
};

/**
 * Finds where the user is, which the browser asks for permission for unless it
 * has it, so only call it for something the user did. It stays in the browser.
 */
export function requestUserPosition() {
  if (!("geolocation" in navigator)) return;
  setState({ ...state, isLocating: true, canAsk: false });
  navigator.geolocation.getCurrentPosition(
    ({ coords: { latitude, longitude, accuracy } }) => {
      localStorage.setItem(ALLOWED_KEY, "true");
      setState({
        ...unknownPosition,
        position: { latitude, longitude, accuracy },
      });
    },
    (error) => {
      console.error("Failed to get position:", error.message);
      const isDenied = error.code === error.PERMISSION_DENIED;
      if (isDenied) localStorage.removeItem(ALLOWED_KEY);
      setState({
        ...unknownPosition,
        canAsk: !isDenied,
        failure: isDenied
          ? "denied"
          : error.code === error.TIMEOUT
            ? "timeout"
            : "unavailable",
      });
    },
    // Places can be next door to each other
    { enableHighAccuracy: true, maximumAge: 60 * 1000, timeout: 15 * 1000 },
  );
}

let permission: PermissionStatus | null = null;
const refreshUserPosition = async () => {
  if (document.hidden || state.isLocating) return;
  // Allowing it in the browser's settings doesn't hide the page
  permission?.removeEventListener("change", refreshUserPosition);
  permission =
    (await navigator.permissions
      ?.query({ name: "geolocation" })
      .catch(() => null)) ?? null;
  permission?.addEventListener("change", refreshUserPosition);
  if (state.isLocating) return;
  if (
    permission?.state === "granted" ||
    (permission?.state !== "denied" && localStorage.getItem(ALLOWED_KEY))
  ) {
    requestUserPosition();
  } else {
    const isDenied = permission?.state === "denied";
    setState({
      ...unknownPosition,
      canAsk: !isDenied,
      failure: isDenied ? "denied" : null,
    });
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  if (listeners.size === 1) {
    void refreshUserPosition();
    // A phone's in a pocket while it's moved
    document.addEventListener("visibilitychange", refreshUserPosition);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      document.removeEventListener("visibilitychange", refreshUserPosition);
    }
  };
};

/** Where the user is, as of when the page was last shown, if that's been allowed */
export const useUserPosition = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => unknownPosition,
  );
