"use client";
import { useState } from "react";
import { useQuery } from "@apollo/client/react";
import { UserLocationsDocumentDocument } from "../../graphql.generated/graphql";
import {
  requestUserPosition,
  useUserPosition,
} from "../../hooks/useUserPosition";
import { findLocationHere, sortNearbyFirst } from "../../models/nearby";

export const useLocations = () =>
  useQuery(UserLocationsDocumentDocument).data?.user?.locations;

/** The saved location the user's at */
export const useLocationHere = () =>
  findLocationHere(useLocations() ?? [], useUserPosition().position);

/** Picks where a todo or goal is done, in its panel */
export function TodoLocationSelect({
  locationId,
  onChange,
}: {
  locationId?: string | null;
  onChange: (locationId: string | null) => void;
}) {
  const locations = useLocations();
  const { position } = useUserPosition();
  if (!locations?.length) return null;

  return (
    <label className="flex w-full items-center justify-center gap-1 text-sm text-black/60">
      Done at
      <select
        aria-label="Done at"
        value={locationId ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        className="max-w-60 min-w-0 rounded-md border border-black/10 bg-white px-1 py-0.5 text-black"
      >
        <option value="">Anywhere</option>
        {sortNearbyFirst(locations, position).map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Where a todo is done, for lists without the diary's headings saying so */
export function TodoLocationName({ locationId }: { locationId: string }) {
  const name = useLocations()?.find(({ id }) => id === locationId)?.name;
  return name ? (
    <span className="shrink-0 text-[0.666rem] whitespace-nowrap opacity-75">
      📍 {name}
    </span>
  ) : null;
}

/** Makes the todo a form creates one for where the user is, once it's pressed */
export function TodoLocationHereButton() {
  const { position, isLocating, canAsk } = useUserPosition();
  const here = useLocationHere();
  const [isPicked, setIsPicked] = useState(false);
  if (!here && !canAsk && !isPicked) return null;

  return (
    <>
      <button
        type="button"
        aria-pressed={isPicked}
        // Keeps the keyboard open
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setIsPicked(!isPicked);
          if (!here) requestUserPosition();
        }}
        className={
          "mt-1 max-w-60 cursor-pointer self-start truncate rounded-md border px-1 text-xs " +
          (isPicked && here
            ? "border-black/20 bg-[#ff0] font-semibold"
            : "border-black/10 text-black/60")
        }
      >
        📍{" "}
        {here
          ? here.name
          : isLocating
            ? "Looking…"
            : !isPicked
              ? "Here"
              : position
                ? "Not at a saved place"
                : "Couldn’t find where you are"}
      </button>
      {isPicked && here ? (
        <input type="hidden" name="locationId" value={here.id} />
      ) : null}
    </>
  );
}
