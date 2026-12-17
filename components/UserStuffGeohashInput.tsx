"use client";
import { useState } from "react";
import { encodeGeohash } from "../utils";

export function UserStuffGeohashInput(props: {
  geohash: string | null;
  onGeohashChange: (geohash: string) => void;
}) {
  const [geohash, setGeohash] = useState(props.geohash ?? null);
  const [isGettingCurrentPosition, setIsGettingCurrentPosition] =
    useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  return (
    <>
      <input
        type="text"
        placeholder="Geohash"
        name="geohash"
        value={geohash || ""}
        readOnly
        disabled={isGettingCurrentPosition}
        className="w-full flex-1 border-b-2 border-gray-200 focus:border-gray-500"
      />
      <button
        type="button"
        title="Use where you are now"
        disabled={isGettingCurrentPosition}
        onClick={() => {
          setIsGettingCurrentPosition(true);
          setHasFailed(false);
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
              const geohash = encodeGeohash(
                coords.latitude,
                coords.longitude,
                6,
              );
              setIsGettingCurrentPosition(false);
              setGeohash(geohash);
              props.onGeohashChange(geohash);
            },
            (error) => {
              console.error("Failed to get position:", error.message);
              setIsGettingCurrentPosition(false);
              setHasFailed(true);
            },
            { timeout: 15 * 1000 },
          );
        }}
      >
        🌍
      </button>
      {hasFailed ? (
        <span role="alert" className="text-xs text-red-600">
          Couldn’t find where you are
        </span>
      ) : null}
    </>
  );
}
