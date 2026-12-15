"use client";
import { useQuery } from "@apollo/client/react";
import { UserLocationsDocumentDocument } from "../../graphql.generated/graphql";

const useLocations = () =>
  useQuery(UserLocationsDocumentDocument).data?.user?.locations;

/** Picks where a todo or goal is done, in its panel */
export function TodoLocationSelect({
  locationId,
  onChange,
}: {
  locationId?: string | null;
  onChange: (locationId: string | null) => void;
}) {
  const locations = useLocations();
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
        {locations.map(({ id, name }) => (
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
    <span className="text-[0.666rem] opacity-75">📍 {name}</span>
  ) : null;
}
