import { useSyncExternalStore } from "react";
import type { UserPosition } from "../models/nearby";

interface UserPositionState {
  position: UserPosition | null;
  isLocating: boolean;
  /** Whether requestUserPosition would have the browser ask for permission */
  canAsk: boolean;
}

const unknownPosition: UserPositionState = {
  position: null,
  isLocating: false,
  canAsk: false,
};
let state = unknownPosition;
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
    ({ coords: { latitude, longitude, accuracy } }) =>
      setState({
        ...unknownPosition,
        position: { latitude, longitude, accuracy },
      }),
    () => setState(unknownPosition),
    // Places can be next door to each other
    { enableHighAccuracy: true, maximumAge: 60 * 1000, timeout: 15 * 1000 },
  );
}

const refreshUserPosition = async () => {
  if (document.hidden || state.isLocating) return;
  const permission = await navigator.permissions
    ?.query({ name: "geolocation" })
    .catch(() => null);
  if (state.isLocating) return;
  if (permission?.state === "granted") requestUserPosition();
  else setState({ ...unknownPosition, canAsk: permission?.state !== "denied" });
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
