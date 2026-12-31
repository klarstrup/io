"use client";
import { useApolloClient } from "@apollo/client/react";
import { isPast } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { v4 } from "uuid";
import {
  lookUpLocation,
  suggestBoulderCircuitGrades,
  updateLocation,
} from "../app/diary/actions";
import Grade, { frenchRounded } from "../grades";
import {
  formatCoordinates,
  LocationData,
  parseCoordinates,
  toPoint,
} from "../models/location";
import type { IUser } from "../models/user";
import { omit } from "../utils";
import { FieldSetX, FieldSetY } from "./FieldSet";
import { DeleteButton, FormButtons, SaveButton } from "./FormButtons";
import { TextAreaThatGrows } from "./TextAreaThatGrows";

const MapLink = ({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
}) => (
  <a
    href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`}
    target="_blank"
    rel="noreferrer"
    title="See on the map"
  >
    🗺️
  </a>
);

const toFormValues = (location: LocationData) => ({
  ...omit(location as LocationData & { id?: string }, "id"),
  knownAddresses: location.knownAddresses?.join("\n") ?? "",
  coordinates: location.point
    ? formatCoordinates({
        latitude: location.point.coordinates[1],
        longitude: location.point.coordinates[0],
      })
    : "",
});

function UserStuffLocationForm({
  user,
  location,
  onDismiss,
}: {
  user?: IUser;
  location: LocationData & { id: string };
  onDismiss: () => void;
}) {
  const router = useRouter();
  const client = useApolloClient();
  const defaultValues = useMemo(() => toFormValues(location), [location]);
  const {
    handleSubmit,
    register,
    watch,
    reset,
    control,
    setError,
    setValue,
    getValues,
    formState: { isDirty, isSubmitting, errors },
  } = useForm({ defaultValues });
  // A newer version of it shows unless this one's being changed
  useEffect(() => {
    if (!isDirty) reset(defaultValues);
  }, [isDirty, defaultValues, reset]);

  const { fields: boulderCircuits, append } = useFieldArray({
    control,
    name: "boulderCircuits",
    keyName: "key",
  });

  const [isEditingName, setIsEditingName] = useState(false);
  const [lookup, setLookup] = useState<
    | "looking"
    | "failed"
    | "not found"
    | "no position"
    | { label: string }
    | null
  >(null);

  const [gradeSuggestions, setGradeSuggestions] = useState<
    Awaited<ReturnType<typeof suggestBoulderCircuitGrades>> | "asking" | null
  >(null);

  const isDisabled = isSubmitting;
  const coordinates = parseCoordinates(watch("coordinates"));
  const addresses = watch("knownAddresses")
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  // The coordinates are where the current address is
  const isCurrentAddressNew =
    addresses[0] !== location.knownAddresses?.[0] &&
    watch("coordinates") === defaultValues.coordinates;

  return (
    <form
      onSubmit={handleSubmit(async (data) => {
        if (!user) {
          // login gate here
          return;
        }

        const coordinates = parseCoordinates(data.coordinates);
        const newLocation = await updateLocation(user.id, location.id, {
          ...omit(data, "coordinates"),
          knownAddresses: data.knownAddresses
            ?.split("\n")
            .map((s) => s.trim())
            .filter((s) => s.length > 0),
          point: coordinates ? toPoint(coordinates) : null,
        }).catch(console.error);
        if (!newLocation) {
          setError("root", { message: "Couldn’t save, try again" });
          return;
        }
        router.refresh();
        await client.refetchQueries({ include: "all" });
        reset(toFormValues(newLocation));
        onDismiss();
      })}
      className="flex min-w-[50%] flex-1 flex-col gap-1"
    >
      <FieldSetY
        legend={
          isEditingName ? (
            <div className="flex gap-1 text-sm">
              Name:{" "}
              <input
                type="text"
                {...register(`name`)}
                placeholder="Name"
                className="flex-1"
                autoFocus
              />{" "}
              <button
                type="button"
                onClick={() => {
                  setValue("name", defaultValues.name);
                  setIsEditingName(false);
                }}
              >
                ❌
              </button>
            </div>
          ) : (
            <>
              <Link
                href={`/diary/locations/${location.id}`}
                className="font-bold"
                style={{ color: "#edab00" }}
              >
                {watch("name")}
              </Link>{" "}
              <button type="button" onClick={() => setIsEditingName(true)}>
                ✍️
              </button>
            </>
          )
        }
        className="flex min-w-0 flex-col items-stretch gap-1"
      >
        <label>
          Favorite: <input type="checkbox" {...register("isFavorite")} />
        </label>
        <label>
          Addresses, the current one first. Older ones still match:
          <TextAreaThatGrows
            {...register("knownAddresses")}
            placeholder={`123 Main St\n456 Elm St`}
            className="-mt-px -mb-px w-full bg-transparent p-0.5 font-mono text-sm"
          />
        </label>
        {addresses.length > 1 ? (
          <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-gray-500">
            Make current:
            {addresses.slice(1).map((address) => (
              <button
                key={address}
                type="button"
                className="cursor-pointer underline"
                onClick={() =>
                  setValue(
                    "knownAddresses",
                    [address, ...addresses.filter((a) => a !== address)].join(
                      "\n",
                    ),
                    { shouldDirty: true },
                  )
                }
              >
                {address}
              </button>
            ))}
          </div>
        ) : null}
        <label>
          Coordinates (latitude, longitude):
          <div className="flex items-center gap-1">
            <input
              type="text"
              {...register("coordinates", {
                validate: (value) =>
                  parseCoordinates(value) !== undefined ||
                  "Write them as latitude, longitude",
              })}
              placeholder="55.6761, 12.5683"
              className="flex-1 font-mono text-sm"
            />
            <button
              type="button"
              title="Look up from the known addresses, or else the name"
              disabled={lookup === "looking"}
              className="cursor-pointer disabled:opacity-50"
              onClick={async () => {
                if (!user) return;
                setLookup("looking");
                try {
                  const knownAddresses = getValues("knownAddresses")
                    .split("\n")
                    .map((s) => s.trim())
                    .filter((s) => s.length > 0);
                  const found = await lookUpLocation(user.id, {
                    name: getValues("name"),
                    knownAddresses,
                  });
                  if (!found) {
                    setLookup("not found");
                    return;
                  }
                  setValue("coordinates", formatCoordinates(found), {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  setLookup({ label: found.label });
                } catch (error) {
                  console.error(error);
                  setLookup("failed");
                }
              }}
            >
              🔎
            </button>
            <button
              type="button"
              title="Use where you are now"
              className="cursor-pointer"
              onClick={() =>
                navigator.geolocation.getCurrentPosition(
                  ({ coords }) => {
                    setValue("coordinates", formatCoordinates(coords), {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                    setLookup(null);
                  },
                  () => setLookup("no position"),
                  { timeout: 15 * 1000 },
                )
              }
            >
              🌍
            </button>
            {coordinates ? <MapLink {...coordinates} /> : null}
          </div>
          {errors.coordinates ? (
            <div className="text-xs text-red-600">
              {errors.coordinates.message}
            </div>
          ) : isCurrentAddressNew && lookup === null ? (
            <div className="text-xs font-semibold text-[#b07d00]">
              The current address changed, 🔎 looks up where it is
            </div>
          ) : lookup ? (
            <div className="text-xs text-gray-500">
              {lookup === "looking"
                ? "Looking up…"
                : lookup === "failed"
                  ? "The lookup failed, try again"
                  : lookup === "not found"
                    ? "Not found on OpenStreetMap"
                    : lookup === "no position"
                      ? "Couldn’t find where you are"
                      : `Found ${lookup.label}`}
            </div>
          ) : null}
        </label>
        <FieldSetX
          legend="Bouldering Circuits"
          className="flex min-w-0 flex-col items-stretch gap-1 overflow-x-auto"
        >
          <table className="border-separate border-spacing-1">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    onClick={() => {
                      append({
                        id: v4(),
                        name: "",
                        createdAt: new Date(),
                        updatedAt: new Date(),
                      });
                    }}
                  >
                    ➕
                  </button>
                </th>
                {boulderCircuits?.length ? (
                  <>
                    <th>Name</th>
                    <th>Zones</th>
                    <th>Hold Color</th>
                    <th>Label Color</th>
                    <th>Grade</th>
                    <th>
                      Grade Range{" "}
                      <button
                        type="button"
                        disabled={gradeSuggestions === "asking"}
                        title="Going by the problems sent here, and at the other locations in the past half year"
                        onClick={async () => {
                          if (!user) return;
                          setGradeSuggestions("asking");
                          const suggestions = await suggestBoulderCircuitGrades(
                            user.id,
                            location.id,
                          ).catch(() => null);
                          setGradeSuggestions(suggestions);
                          // Filled in where there's none yet and one to suggest
                          for (const suggestion of suggestions ?? []) {
                            const index = getValues(
                              "boulderCircuits",
                            )?.findIndex(({ id }) => id === suggestion.id);
                            if (
                              index === undefined ||
                              index < 0 ||
                              suggestion.estimate === null ||
                              getValues(
                                `boulderCircuits.${index}.gradeEstimate`,
                              )
                            ) {
                              continue;
                            }
                            setValue(
                              `boulderCircuits.${index}.gradeEstimate`,
                              suggestion.estimate,
                              { shouldDirty: true },
                            );
                            // A grade to either side, like a circuit spans:
                            // how sure the suggestion is shows below it
                            const at = frenchRounded.data.findIndex(
                              ({ value }) => value === suggestion.estimate,
                            );
                            setValue(
                              `boulderCircuits.${index}.gradeRange`,
                              [
                                frenchRounded.data[at - 1]?.value ??
                                  suggestion.estimate,
                                frenchRounded.data[at + 1]?.value ??
                                  suggestion.estimate,
                              ],
                              { shouldDirty: true },
                            );
                          }
                        }}
                        className="cursor-pointer text-xs font-normal text-gray-500 underline disabled:opacity-50"
                      >
                        {gradeSuggestions === "asking"
                          ? "…"
                          : gradeSuggestions?.length === 0
                            ? "nothing to go by"
                            : "suggest"}
                      </button>
                    </th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {boulderCircuits.map((bC, index) => {
                const initialDeletedAt = location.boulderCircuits?.find(
                  ({ id }) => id === bC.id,
                )?.deletedAt;
                if (initialDeletedAt && isPast(initialDeletedAt)) {
                  return null;
                }

                // eslint-disable-next-line react-hooks/incompatible-library
                const deletedAt = watch(`boulderCircuits.${index}.deletedAt`);
                return (
                  <tr
                    key={bC.key}
                    className={
                      deletedAt && isPast(deletedAt) ? "bg-red-500" : ""
                    }
                  >
                    <td>
                      {/* Or undoes it */}
                      <DeleteButton
                        onClick={() =>
                          setValue(
                            `boulderCircuits.${index}.deletedAt`,
                            deletedAt && isPast(deletedAt)
                              ? undefined
                              : new Date(),
                            { shouldDirty: true },
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className="w-full"
                        {...register(`boulderCircuits.${index}.name`)}
                      />
                      <input
                        type="text"
                        className="w-full"
                        placeholder="Description"
                        {...register(`boulderCircuits.${index}.description`)}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        className="w-full"
                        {...register(`boulderCircuits.${index}.hasZones`)}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className="w-full"
                        placeholder="Primary"
                        {...register(`boulderCircuits.${index}.holdColor`)}
                      />{" "}
                      <input
                        type="text"
                        className="w-full"
                        placeholder="Secondary"
                        {...register(
                          `boulderCircuits.${index}.holdColorSecondary`,
                        )}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className="w-full"
                        {...register(`boulderCircuits.${index}.labelColor`)}
                      />
                    </td>
                    <td>
                      <select
                        disabled={isDisabled}
                        {...register(`boulderCircuits.${index}.gradeEstimate`, {
                          valueAsNumber: true,
                        })}
                        className="w-full"
                      >
                        <option value="">---</option>
                        {frenchRounded.data.map(({ value, name }) => (
                          <option key={value} value={value}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="flex items-center justify-center gap-1">
                        <select
                          disabled={isDisabled}
                          {...register(
                            `boulderCircuits.${index}.gradeRange.0`,
                            {
                              valueAsNumber: true,
                            },
                          )}
                        >
                          <option value="">---</option>
                          {frenchRounded.data.map(({ value, name }) => (
                            <option key={value} value={value}>
                              {name}
                            </option>
                          ))}
                        </select>
                        -
                        <select
                          disabled={isDisabled}
                          {...register(
                            `boulderCircuits.${index}.gradeRange.1`,
                            { valueAsNumber: true },
                          )}
                        >
                          <option value="">---</option>
                          {frenchRounded.data.map(({ value, name }) => (
                            <option key={value} value={value}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </div>
                      {Array.isArray(gradeSuggestions)
                        ? gradeSuggestions
                            .filter(({ id }) => id === bC.id)
                            .map(({ sent, tried, range: [from, to] }) => (
                              <div
                                key={bC.id}
                                className="text-center text-xs whitespace-nowrap text-gray-500"
                              >
                                {sent} of {tried} sent:{" "}
                                {from === null
                                  ? `up to ${new Grade(to!).name}`
                                  : to === null
                                    ? `${new Grade(from).name} or harder`
                                    : `${new Grade(from).name}–${new Grade(to).name}`}
                              </div>
                            ))
                        : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </FieldSetX>
        {errors.root ? (
          <div role="alert" className="text-xs text-red-600">
            {errors.root.message}
          </div>
        ) : null}
        <FormButtons isSubmitting={isSubmitting} onCancel={onDismiss}>
          <SaveButton disabled={!isDirty || isSubmitting}>Update</SaveButton>
          <button
            type="button"
            onClick={() => reset(defaultValues)}
            disabled={!isDirty || isSubmitting}
            className="cursor-pointer px-1 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Reset
          </button>
        </FormButtons>
      </FieldSetY>
    </form>
  );
}

export default function UserStuffLocationsForm({
  user,
  locations,
  locationId,
}: {
  user?: IUser;
  locations?: (LocationData & { id: string })[];
  /** On the location's own page, so it's the only one */
  locationId?: string;
}) {
  const [editingLocationId, setEditingLocationId] = useState<string | null>(
    null,
  );

  const locationBeingEdited = locations?.find(
    (location) => location.id === editingLocationId,
  );

  return (
    <div className="flex flex-col items-stretch gap-2">
      <h1 className="text-lg font-bold">
        {locationId ? "Settings" : "Locations"}
      </h1>
      {locationBeingEdited ? (
        <div className="flex flex-col gap-1">
          <UserStuffLocationForm
            user={user}
            location={locationBeingEdited}
            onDismiss={() => setEditingLocationId(null)}
          />
        </div>
      ) : locations?.length ? (
        <table className="w-full table-auto border-collapse border border-gray-200">
          <thead>
            <tr className="border-b-2 border-gray-200 text-left text-sm whitespace-nowrap">
              <th className="px-1 font-semibold">
                Location <small>(address)</small>
              </th>
              <th className="px-1 text-center font-semibold">Map</th>
            </tr>
          </thead>
          <tbody>
            {locations.map(({ id, name, knownAddresses, point }) => (
              <tr key={id}>
                <td className="flex items-center gap-1 px-1 text-left leading-snug">
                  <button
                    type="button"
                    onClick={() => setEditingLocationId(id)}
                    className="cursor-pointer text-xl"
                  >
                    ✍️
                  </button>
                  <div>
                    <div className="font-semibold">
                      {locationId ? (
                        name
                      ) : (
                        <Link
                          href={`/diary/locations/${id}`}
                          style={{ color: "#edab00" }}
                        >
                          {name}
                        </Link>
                      )}
                    </div>
                    <div
                      title={knownAddresses?.join("\n")}
                      className="text-xs text-gray-500"
                    >
                      {knownAddresses?.[0] ?? "❌ No address"}
                      {knownAddresses && knownAddresses.length > 1
                        ? ` (+${knownAddresses.length - 1})`
                        : null}
                    </div>
                  </div>
                </td>
                <td className="px-1 text-center text-xl">
                  {point ? (
                    <MapLink
                      latitude={point.coordinates[1]}
                      longitude={point.coordinates[0]}
                    />
                  ) : (
                    <span title="Not on the map" className="text-xs">
                      ❌
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div>No locations yet</div>
      )}
    </div>
  );
}
