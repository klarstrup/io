"use client";
import { useApolloClient } from "@apollo/client/react";
import { isPast } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { v4 } from "uuid";
import { lookUpLocation, updateLocation } from "../app/diary/actions";
import { frenchRounded } from "../grades";
import {
  formatCoordinates,
  LocationData,
  parseCoordinates,
  toPoint,
} from "../models/location";
import type { IUser } from "../models/user";
import { omit } from "../utils";
import { FieldSetX, FieldSetY } from "./FieldSet";
import { TextAreaThatGrows } from "./TextAreaThatGrows";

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
  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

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

  const isDisabled = isSubmitting;
  const coordinates = parseCoordinates(watch("coordinates"));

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
        className="flex flex-col items-stretch gap-1"
      >
        <label>
          Favorite: <input type="checkbox" {...register("isFavorite")} />
        </label>
        <label>
          Known Addresses (line separated):
          <TextAreaThatGrows
            {...register("knownAddresses")}
            placeholder={`123 Main St\n456 Elm St`}
            className="-mt-px -mb-px w-full bg-transparent p-0.5 font-mono text-sm"
          />
        </label>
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
            {coordinates ? (
              <a
                href={`https://www.openstreetmap.org/?mlat=${coordinates.latitude}&mlon=${coordinates.longitude}#map=17/${coordinates.latitude}/${coordinates.longitude}`}
                target="_blank"
                rel="noreferrer"
                title="See on the map"
              >
                🗺️
              </a>
            ) : null}
          </div>
          {errors.coordinates ? (
            <div className="text-xs text-red-600">
              {errors.coordinates.message}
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
          className="flex flex-col items-stretch gap-1"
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
                    <th>Grade Range</th>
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
                      {deletedAt && isPast(deletedAt) ? (
                        <button
                          type="button"
                          onClick={() =>
                            setValue(
                              `boulderCircuits.${index}.deletedAt`,
                              undefined,
                              { shouldDirty: true },
                            )
                          }
                        >
                          🗑️
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setValue(
                              `boulderCircuits.${index}.deletedAt`,
                              new Date(),
                              { shouldDirty: true },
                            )
                          }
                        >
                          🗑️
                        </button>
                      )}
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
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => onDismiss()}
            disabled={isSubmitting}
            className={
              "rounded-md px-2 py-1 text-sm font-semibold " +
              (isSubmitting ? " cursor-not-allowed" : " cursor-pointer") +
              (isSubmitting ? " opacity-50" : "")
            }
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!isDirty || isSubmitting}
            className={
              "rounded-md px-2 py-1 text-sm font-semibold " +
              (isDirty
                ? "bg-blue-600 text-white hover:bg-blue-700 hover:text-white"
                : "bg-gray-300 text-gray-600") +
              " " +
              (isSubmitting ? " cursor-not-allowed" : "") +
              (isDirty ? " cursor-pointer" : "") +
              (isSubmitting ? " opacity-50" : "")
            }
          >
            Update
          </button>
          <button
            type="button"
            onClick={() => reset(defaultValues)}
            disabled={!isDirty || isSubmitting}
            className={
              "rounded-md px-2 py-1 text-sm font-semibold " +
              (isDirty
                ? "bg-blue-600 text-white hover:bg-blue-700 hover:text-white"
                : "bg-gray-300 text-gray-600") +
              " " +
              (isSubmitting ? " cursor-not-allowed" : "") +
              (isDirty ? " cursor-pointer" : "") +
              (isSubmitting ? " opacity-50" : "")
            }
          >
            Reset
          </button>
        </div>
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
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-2">
          {locations?.map((location) => (
            <div
              key={location.id}
              className="flex items-center gap-2 rounded-md bg-gray-100 px-2 py-1"
            >
              <button
                type="button"
                onClick={() => setEditingLocationId(location.id)}
                className={"cursor-pointer text-2xl"}
              >
                ✍️
              </button>
              <div className="flex flex-col">
                {locationId ? (
                  <span className="font-bold">{location.name}</span>
                ) : (
                  <Link
                    href={`/diary/locations/${location.id}`}
                    className="font-bold"
                    style={{ color: "#edab00" }}
                  >
                    {location.name}
                  </Link>
                )}
                <span className="text-xs">
                  <span
                    className={
                      location.knownAddresses?.length
                        ? "text-gray-500"
                        : "text-red-700"
                    }
                  >
                    {location.knownAddresses?.length
                      ? `${location.knownAddresses.length} ${location.knownAddresses.length === 1 ? "address" : "addresses"}`
                      : "No address"}
                  </span>
                  {" · "}
                  <span
                    className={
                      location.point ? "text-gray-500" : "text-red-700"
                    }
                  >
                    {location.point ? "On the map" : "Not on the map"}
                  </span>
                </span>
              </div>
            </div>
          ))}
          {locations?.length ? null : <div>No locations yet</div>}
        </div>
      )}
    </div>
  );
}
