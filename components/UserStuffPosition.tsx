"use client";
import Link from "next/link";
import { linkClassName } from "../app/diary/EventDescription";
import { useLocationHere } from "../app/diary/TodoLocation";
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
          {here ? (
            <>
              📍 You&apos;re at{" "}
              <Link
                prefetch={false}
                href={`/diary/locations/${here.id}`}
                className={linkClassName}
              >
                {here.name}
              </Link>
            </>
          ) : (
            "📍 Found you, but not at a saved place"
          )}
          , give or take {Math.ceil(position.accuracy)} m
        </p>
      ) : failure && !isLocating ? (
        <p role="alert" className="text-xs text-red-600">
          {failures[failure]}
        </p>
      ) : null}
    </FieldSetX>
  );
}
