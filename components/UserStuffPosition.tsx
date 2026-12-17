"use client";
import Link from "next/link";
import { linkClassName } from "../app/diary/EventDescription";
import { getMetersBetween } from "../app/diary/diaryUtils";
import { useLocationHere, useLocations } from "../app/diary/TodoLocation";
import { requestUserPosition, useUserPosition } from "../hooks/useUserPosition";
import { FieldSetX } from "./FieldSet";

const failures = {
  denied:
    "This browser doesn’t allow it. Allow it for this site in the browser’s settings, and for the browser in the device’s.",
  unavailable:
    "The device couldn’t tell where it is. Location services may be off for the browser.",
  timeout: "It took too long, try again",
};

/** Turns on using where the user is, and tells what's wrong if it isn't working */
export function UserStuffPosition() {
  const { position, isLocating, failure } = useUserPosition();
  const here = useLocationHere();
  const [nearest] = (useLocations() ?? [])
    .flatMap(({ name, latitude, longitude }) =>
      position && latitude != null && longitude != null
        ? [
            {
              name,
              meters: getMetersBetween({ latitude, longitude }, position),
            },
          ]
        : [],
    )
    .sort((a, b) => a.meters - b.meters);

  return (
    <FieldSetX legend="Where you are">
      <p className="text-sm text-gray-500">
        For the place beside NOW, and to start workouts and sort todos by
        what&apos;s nearby. It stays in this browser.
      </p>
      <button
        type="button"
        disabled={isLocating}
        onClick={requestUserPosition}
        className="my-1 rounded-sm bg-blue-500 px-4 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {isLocating ? "Looking…" : position ? "Look again" : "Use where I am"}
      </button>
      {position ? (
        <p className="text-sm">
          📍 Found you, give or take {Math.ceil(position.accuracy)} m,{" "}
          {here ? (
            <>
              at{" "}
              <Link
                prefetch={false}
                href={`/diary/locations/${here.id}`}
                className={linkClassName}
              >
                {here.name}
              </Link>
            </>
          ) : (
            <>
              but not at a saved place.
              {nearest
                ? ` The nearest is ${nearest.name}, ${
                    nearest.meters < 1000
                      ? `${Math.round(nearest.meters)} m`
                      : `${Math.round(nearest.meters / 1000)} km`
                  } away.`
                : null}
            </>
          )}
        </p>
      ) : failure && !isLocating ? (
        <p role="alert" className="text-xs text-red-600">
          {failures[failure]}
        </p>
      ) : null}
    </FieldSetX>
  );
}
