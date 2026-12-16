"use client";
import type { ApolloCache } from "@apollo/client";
import { TZDate } from "@date-fns/tz";
import { CombinedGraphQLErrors } from "@apollo/client/errors";
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react";
import { addMilliseconds, format } from "date-fns";
import gql from "graphql-tag";
import { type ChangeEvent, useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { TextAreaThatGrows } from "../../components/TextAreaThatGrows";
import {
  CreateEventDocument,
  DeleteEventDocument,
  type EventScope,
  type GQEventInput,
  type JournalEntryQuery,
  JournalEntryDocument,
  UpdateEventDocument,
  UserLocationsDocumentDocument,
} from "../../graphql.generated/graphql";
import { authClient } from "../../lib/auth-client";
import { DEFAULT_TIMEZONE, isUTCMidnight } from "../../utils";
import { useWritableCalendars } from "./DiaryAgendaDayCreateEvent";
import { REFRESH_DIARY_EVENT } from "./diaryUtils";
import { fromMarkdown, toMarkdown } from "./EventDescription";
import { useRepeatingEventDialog } from "./RepeatingEventDialog";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  mutation CreateEvent($input: CreateEventInput!) {
    createEvent(input: $input)
  }
  mutation UpdateEvent($input: UpdateEventInput!) {
    updateEvent(input: $input) {
      event {
        id
        created
        summary
        start
        end
        datetype
        location
        url
        transparency
        description
        dataSourceIds
        seriesId
        guests {
          name
          response
          isSelf
        }
        isOrganizer
        version
        response
      }
    }
  }
  mutation DeleteEvent($input: DeleteEventInput!) {
    deleteEvent(input: $input)
  }
`;

export type PopupEvent = Extract<
  NonNullable<NonNullable<JournalEntryQuery["user"]>["journalEntry"]>,
  { __typename: "Event" }
>;

/** Without an id for one to be made */
type FormEvent = Pick<PopupEvent, "start" | "end" | "datetype"> &
  Partial<PopupEvent>;

const primaryButtonClassName =
  "cursor-pointer rounded-xl bg-blue-500/80 px-3 py-1 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";
const inputClassName =
  "min-w-0 border-b-2 border-gray-200 focus:border-gray-500";

// As removeTodoFromCache does for a todo
export const removeEventFromCache = (cache: ApolloCache, id: string) =>
  cache.modify({
    id: cache.identify({ __typename: "Event", id }),
    fields: (_value, { DELETE }) => DELETE as never,
  });

/** All-day events are at midnight, in UTC in some calendars */
export const getEventTimeZone = (
  event: Pick<PopupEvent, "datetype" | "start">,
  userTimeZone: string | null | undefined,
) =>
  event.datetype === "date" && isUTCMidnight(event.start)
    ? "UTC"
    : userTimeZone || DEFAULT_TIMEZONE;

/** Asks Google to let io change the calendars, rather than only read them */
export function AllowCalendarEditing() {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-1 text-sm">
      <button
        type="button"
        className={primaryButtonClassName}
        onClick={async () => {
          const { error } = await authClient.linkSocial({
            provider: "google",
            // Closing the popup there would go back to Google
            callbackURL: "/diary",
          });
          setError(error ? (error.message ?? "That didn't work") : null);
        }}
      >
        Let io change your Google calendars
      </button>
      {error ? (
        <div role="alert" className="text-xs text-red-600">
          {error}
        </div>
      ) : null}
    </div>
  );
}

/** What went wrong with a change to an event, and what can be done about it */
export function useEventError() {
  const client = useApolloClient();
  const [error, setError] = useState<{
    message: string;
    isPermissionNeeded?: boolean;
  } | null>(null);

  return {
    clearError: () => setError(null),
    showError: async (error: unknown) => {
      console.error("Failed to change event:", error);
      const code =
        CombinedGraphQLErrors.is(error) && error.errors[0]?.extensions?.code;
      if (code === "EVENT_CHANGED") {
        await client
          .refetchQueries({ include: [JournalEntryDocument] })
          .catch(() => {});
        setError({
          message:
            "It was changed in Google Calendar in the meantime. This is how it is now, so check it and try again.",
        });
        return;
      }
      setError({
        message: error instanceof Error ? error.message : "That didn't work",
        isPermissionNeeded: code === "CALENDAR_PERMISSION_NEEDED",
      });
    },
    errorElement: error ? (
      <div className="flex flex-col gap-1">
        <div role="alert" className="text-xs text-red-600">
          {error.message}
        </div>
        {error.isPermissionNeeded ? <AllowCalendarEditing /> : null}
      </div>
    ) : null,
  };
}

interface EventFormValues {
  summary: string;
  isAllDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  location: string;
  description: string;
  isFree: boolean;
  /** These two only for a new one */
  dataSourceId: string;
  recurrence: string;
}

// Times as they're read off a clock, whichever one, for counting with
const toClock = (date: string, time: string) =>
  Date.parse(`${date}T${time || "00:00"}Z`);
const fromClock = (clock: number) => {
  const [date, time] = new Date(clock).toISOString().split("T");
  return { date: date!, time: time!.slice(0, 5) };
};

const getLength = (values: EventFormValues) =>
  toClock(values.endDate, values.endTime) -
  toClock(values.startDate, values.startTime);

const toTimes = (values: EventFormValues) =>
  values.isAllDay
    ? { start: values.startDate, end: values.endDate }
    : {
        start: `${values.startDate}T${values.startTime}`,
        end: `${values.endDate}T${values.endTime}`,
      };

const toFormValues = (
  event: FormEvent,
  userTimeZone: string | null | undefined,
) => {
  const isAllDay = event.datetype === "date";
  const timeZone = getEventTimeZone(event, userTimeZone);
  const start = new TZDate(event.start, timeZone);
  // Events are stored a millisecond before they end
  const end = new TZDate(
    addMilliseconds(event.end, isAllDay ? 0 : 1),
    timeZone,
  );
  return {
    summary: event.summary ?? "",
    isAllDay,
    startDate: format(start, "yyyy-MM-dd"),
    startTime: isAllDay ? "12:00" : format(start, "HH:mm"),
    endDate: format(end, "yyyy-MM-dd"),
    endTime: isAllDay ? "13:00" : format(end, "HH:mm"),
    location: event.location ?? "",
    description: toMarkdown(event.description ?? ""),
    isFree: event.transparency === "TRANSPARENT",
  };
};

/** Makes an event or changes one, and asks which of them if it repeats */
export function EventForm({
  event,
  timeZone: userTimeZone,
  onDone,
}: {
  event: FormEvent;
  timeZone: string | null | undefined;
  /** Saved or deleted, or cancelled */
  onDone: (result: "changed" | "cancelled") => void;
}) {
  const client = useApolloClient();
  const locations = useQuery(UserLocationsDocumentDocument).data?.user
    ?.locations;
  const datalistId = useId();
  const calendars = useWritableCalendars();
  const [createEvent] = useMutation(CreateEventDocument);
  const [updateEvent] = useMutation(UpdateEventDocument);
  const [deleteEvent] = useMutation(DeleteEventDocument);
  const { clearError, showError, errorElement } = useEventError();
  const { askScope, scopeDialog } = useRepeatingEventDialog({
    canSplit: Boolean(event.isOrganizer),
  });

  const initialValues: EventFormValues = {
    ...toFormValues(event, userTimeZone),
    dataSourceId: calendars[0]?.id ?? "",
    recurrence: "",
  };
  const {
    formState: { isSubmitting },
    getValues,
    handleSubmit,
    register,
    setValue,
    control,
  } = useForm<EventFormValues>({
    defaultValues: initialValues,
    // What's changed elsewhere meanwhile, apart from what's been changed here
    values: initialValues,
    resetOptions: { keepDirtyValues: true },
  });
  const isAllDay = useWatch({ control, name: "isAllDay" });
  const hasGuests = event.guests?.some(({ isSelf }) => !isSelf);

  const finish = (scope: EventScope) => {
    window.dispatchEvent(
      new CustomEvent(REFRESH_DIARY_EVENT, {
        detail: scope === "ONE" ? undefined : "all",
      }),
    );
    onDone("changed");
  };

  const save = handleSubmit(async (values, submitEvent) => {
    clearError();
    const times = toTimes(values);
    if (isAllDay ? times.end < times.start : times.end <= times.start) {
      void showError(new Error("It has to end after it starts"));
      return;
    }
    const before = toTimes(initialValues);
    const data: GQEventInput = {};
    for (const field of ["summary", "location", "description"] as const) {
      const value = values[field].trim();
      if (value !== initialValues[field].trim()) data[field] = value;
    }
    if (data.description) {
      data.description = fromMarkdown(
        data.description,
        event.description ?? "",
      );
    }
    if (values.isFree !== initialValues.isFree) {
      data.transparency = values.isFree ? "TRANSPARENT" : "OPAQUE";
    }
    if (!event.id || times.start !== before.start || times.end !== before.end) {
      Object.assign(data, times, {
        timeZone: userTimeZone || DEFAULT_TIMEZONE,
      });
    }

    if (!event.id) {
      const { dataSourceId, recurrence } = values;
      try {
        await createEvent({
          variables: { input: { dataSourceId, recurrence, data } },
        });
        finish(recurrence ? "ALL" : "ONE");
      } catch (error) {
        await showError(error);
      }
      return;
    }

    if (!Object.keys(data).length) {
      finish("ONE");
      return;
    }
    const { submitter } = (submitEvent as React.SyntheticEvent)
      .nativeEvent as SubmitEvent;
    const scope = event.seriesId
      ? await askScope(
          "There are several events in this series. Which should your changes apply to?",
        )
      : "ONE";
    if (!scope) return;

    try {
      await updateEvent({
        variables: {
          input: {
            id: event.id,
            version: event.version!,
            scope,
            isTellingGuests: submitter?.getAttribute("value") === "tell",
            data,
          },
        },
      });
      finish(scope);
    } catch (error) {
      await showError(error);
    }
  });

  const remove = async () => {
    const guestsNote = hasGuests ? " Its guests get an email about it." : "";
    const scope = event.seriesId
      ? await askScope(
          `There are several events in this series. Which do you want to delete?${guestsNote}`,
        )
      : confirm(`Delete "${event.summary ?? ""}"?${guestsNote}`)
        ? "ONE"
        : null;
    if (!scope || !event.id) return;
    clearError();
    try {
      await deleteEvent({
        variables: {
          input: {
            id: event.id,
            version: event.version!,
            scope,
            isTellingGuests: Boolean(hasGuests),
          },
        },
      });
      finish(scope);
      removeEventFromCache(client.cache, event.id);
    } catch (error) {
      await showError(error);
    }
  };

  /** The end moves along with the start, for it to stay as long */
  const registerStart = (name: "startDate" | "startTime") => {
    const field = register(name);
    return {
      ...field,
      onChange: async (e: ChangeEvent<HTMLInputElement>) => {
        const length = getLength(getValues());
        await field.onChange(e);
        const { startDate, startTime } = getValues();
        const end = toClock(startDate, startTime) + length;
        // Not while it's being typed
        if (Number.isNaN(end)) return;
        const { date, time } = fromClock(end);
        setValue("endDate", date, { shouldDirty: true });
        setValue("endTime", time, { shouldDirty: true });
      },
    };
  };

  return (
    <form
      onSubmit={save}
      className="flex w-full max-w-xl flex-col gap-2 text-sm"
    >
      <input
        type="text"
        aria-label="Title"
        placeholder="Title"
        required
        autoFocus={!event.id}
        autoComplete="off"
        {...register("summary")}
        className={`${inputClassName} pr-8 text-xl font-semibold`}
      />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
        <span className="flex gap-1">
          <input
            type="date"
            aria-label="Start date"
            required
            {...registerStart("startDate")}
            className={inputClassName}
          />
          {isAllDay ? null : (
            <input
              type="time"
              aria-label="Start time"
              required
              {...registerStart("startTime")}
              className={inputClassName}
            />
          )}
        </span>
        –
        <span className="flex gap-1">
          <input
            type="date"
            aria-label="End date"
            required
            {...register("endDate")}
            className={inputClassName}
          />
          {isAllDay ? null : (
            <input
              type="time"
              aria-label="End time"
              required
              {...register("endTime")}
              className={inputClassName}
            />
          )}
        </span>
        <label className="flex gap-1">
          <input type="checkbox" {...register("isAllDay")} /> All day
        </label>
      </div>
      <label className="flex gap-1">
        📍
        <input
          type="text"
          aria-label="Place"
          placeholder="Place"
          autoComplete="off"
          list={datalistId}
          {...register("location")}
          className={`flex-1 ${inputClassName}`}
        />
      </label>
      <datalist id={datalistId}>
        {locations?.map(({ id, name, knownAddresses }) => (
          <option key={id} value={knownAddresses?.[0] ?? name} label={name} />
        ))}
      </datalist>
      <TextAreaThatGrows
        aria-label="Notes"
        placeholder="Notes, with **bold**, [links](https://…) and - lists"
        {...register("description")}
        className="max-h-60 w-full rounded border-2 border-gray-200 p-1 focus:border-gray-500"
      />
      <label className="flex gap-1">
        <input type="checkbox" {...register("isFree")} /> Leaves me free
      </label>
      {event.id ? null : (
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <label className="flex gap-1">
            Repeats
            <select {...register("recurrence")} className={inputClassName}>
              <option value="">never</option>
              <option value="FREQ=DAILY">daily</option>
              <option value="FREQ=WEEKLY">weekly</option>
              <option value="FREQ=WEEKLY;INTERVAL=2">every two weeks</option>
              <option value="FREQ=MONTHLY">monthly</option>
              <option value="FREQ=YEARLY">yearly</option>
            </select>
          </label>
          <label className="flex min-w-0 gap-1">
            Calendar
            <select {...register("dataSourceId")} className={inputClassName}>
              {calendars.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {errorElement}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className={primaryButtonClassName}
        >
          {isSubmitting && !scopeDialog
            ? "Saving…"
            : hasGuests
              ? "Save quietly"
              : "Save"}
        </button>
        {hasGuests ? (
          <button
            type="submit"
            value="tell"
            disabled={isSubmitting}
            className={primaryButtonClassName}
          >
            Save &amp; email guests
          </button>
        ) : null}
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => onDone("cancelled")}
          className="cursor-pointer px-1 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>
        {event.isOrganizer ? (
          <button
            type="button"
            title="Delete"
            aria-label="Delete"
            disabled={isSubmitting}
            onClick={remove}
            className="ml-auto cursor-pointer text-xl"
          >
            🗑️
          </button>
        ) : null}
      </div>
      {scopeDialog}
    </form>
  );
}
