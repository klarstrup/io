import { useApolloClient, useQuery } from "@apollo/client/react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { UserLocationsDocumentDocument } from "../../graphql.generated/graphql";
import { useClickOutside } from "../../hooks";
import { type cotemporality, encodeGeohash } from "../../utils";
import { addAddressToLocation } from "./actions";
import { DiaryAgendaDayEntry } from "./DiaryAgendaDayEntry";
import { DiaryAgendaDayLocationChangeWeather } from "./DiaryAgendaDayLocationChangeWeather";
import type { LocationChange } from "./diaryUtils";
import { getJournalEntryPrincipalDate } from "./diaryUtils";

/** Names an address, as a new location or as another address of an existing one */
function AddLocationForm({
  address,
  date,
  onDismiss,
}: {
  address: string;
  /** When what's at the address is */
  date: Date;
  onDismiss: () => void;
}) {
  const client = useApolloClient();
  const user = useQuery(UserLocationsDocumentDocument).data?.user;
  const [status, setStatus] = useState<"saving" | "failed" | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const datalistId = useId();
  useClickOutside(ref, onDismiss, status !== "saving");

  return (
    <form
      ref={ref}
      className="flex gap-1 [font-variant:normal]"
      onSubmit={async (e) => {
        e.preventDefault();
        const name = new FormData(e.currentTarget).get("name");
        if (!user || typeof name !== "string") return;
        setStatus("saving");
        try {
          // What's coming up is at the location's current address
          const isCurrent = +new Date(date) > Date.now() - 24 * 60 * 60 * 1000;
          await addAddressToLocation(user.id, name, address, isCurrent);
          await client.refetchQueries({
            include: [UserLocationsDocumentDocument],
          });
          onDismiss();
        } catch (error) {
          console.error("Failed to add location:", error);
          setStatus("failed");
        }
      }}
    >
      <input
        name="name"
        aria-label="Location name"
        placeholder="Location name"
        autoFocus
        required
        autoComplete="off"
        list={datalistId}
        defaultValue={address.split(/[,(\n]/)[0]!.trim()}
        onFocus={(e) => e.currentTarget.select()}
        readOnly={status === "saving"}
        className="rounded border border-black/20 bg-white px-1 py-0.5"
      />
      <datalist id={datalistId}>
        {user?.locations?.map(({ id, name }) => (
          <option key={id} value={name} />
        ))}
      </datalist>
      <button
        type="submit"
        disabled={status === "saving"}
        className="cursor-pointer rounded bg-[#ff0] px-1 disabled:opacity-50"
      >
        {status === "failed" ? "Failed, try again" : "Add"}
      </button>
    </form>
  );
}

/**
 * Where a location change goes: a saved location, linked to, or an address,
 * to name as a location
 */
export function LocationChangePlace({
  locationId,
  location,
  date,
}: {
  locationId: string | null;
  location: string;
  date: Date;
}) {
  const [isAdding, setIsAdding] = useState(false);

  return (
    <>
      {locationId ? (
        <Link prefetch={false} href={`/diary/locations/${locationId}`}>
          📍
        </Link>
      ) : (
        <button
          type="button"
          title="Add location"
          className="shrink-0 cursor-pointer"
          style={{ letterSpacing: 0, wordSpacing: 0 }}
          onClick={() => setIsAdding(!isAdding)}
        >
          <span
            style={{
              textShadow:
                "0 0 4px limegreen,0 0 4px limegreen,0 0 4px limegreen",
            }}
          >
            ➕
          </span>
          <span style={{ marginLeft: "-1em" }}>📍</span>
        </button>
      )}
      {isAdding ? (
        <AddLocationForm
          address={location}
          date={date}
          onDismiss={() => setIsAdding(false)}
        />
      ) : (
        // On one line: the whole address is the row's title
        <span className="line-clamp-1">
          {location
            .replace(/\d\d\d\d (.+), Denmark/g, "$1")
            .replace(/(.+)\(.+\)/, "$1")}
        </span>
      )}
    </>
  );
}

export function DiaryAgendaDayLocationChange({
  locationChange,
  cotemporalityOfSurroundingEvent,
  className,
  timeZone,
  now,
}: {
  locationChange: LocationChange;
  cotemporalityOfSurroundingEvent?: ReturnType<typeof cotemporality> | null;
  className?: string;
  timeZone: string;
  now: Date;
}) {
  const location = useQuery(
    UserLocationsDocumentDocument,
  ).data?.user?.locations?.find(({ id }) => id === locationChange.locationId);

  return (
    <DiaryAgendaDayEntry
      date={getJournalEntryPrincipalDate(locationChange).start}
      userTimeZone={timeZone}
      entry={locationChange}
      cotemporalityOfSurroundingEvent={cotemporalityOfSurroundingEvent}
      className={className}
    >
      <center
        key={locationChange.id}
        className="flex w-full items-center justify-center gap-1 text-xs leading-none font-medium text-stone-600 [font-variant:small-caps]"
        title={locationChange.location}
      >
        <LocationChangePlace
          locationId={locationChange.locationId}
          location={locationChange.location}
          date={locationChange.end}
        />
        <DiaryAgendaDayLocationChangeWeather
          date={locationChange.end}
          geohash={
            location?.latitude != null && location.longitude != null
              ? encodeGeohash(location.latitude, location.longitude, 6)
              : undefined
          }
          now={now}
        />
      </center>
    </DiaryAgendaDayEntry>
  );
}
