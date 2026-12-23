"use client";
import type { ApolloCache } from "@apollo/client";
import { TZDate } from "@date-fns/tz";
import { CombinedGraphQLErrors } from "@apollo/client/errors";
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react";
import { addMilliseconds, format } from "date-fns";
import gql from "graphql-tag";
import { type ChangeEvent, type ReactNode, useId, useState } from "react";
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
import {
  belowPopupClassName,
  Button,
  FormButtons,
  SaveButton,
} from "../../components/FormButtons";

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
export type FormEvent = Pick<PopupEvent, "start" | "end" | "datetype"> &
  Partial<PopupEvent>;

export const inputClassName =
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
      <Button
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
      </Button>
      {error ? (
        <div role="alert" className="text-xs text-red-600">
          {error}
        </div>
      ) : null}
    </div>
  );
}

/** As what was clicked on can be in view without it. Just when it's new. */
const scrollIntoView = (element: HTMLElement | null) =>
  element?.scrollIntoView({ block: "nearest" });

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
      <div ref={scrollIntoView} className="flex flex-col gap-1">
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

const partNames = {
  summary: "title",
  times: "time",
  location: "place",
  description: "notes",
};
type EventPart = keyof typeof partNames;

/**
 * An event's parts, each to change where it is by clicking on it, and all of
 * them at once for a new one. Asks which of them to change if it repeats.
 */
export function EventForm({
  event,
  timeZone: userTimeZone,
  canEdit,
  onDone,
  children,
}: {
  event: FormEvent;
  timeZone: string | null | undefined;
  canEdit: boolean;
  /** Saved, cancelled or deleted, with whether there's still an event to show */
  onDone: (isStillThere: boolean) => void;
  /** Lays the parts out, given how each looks when it isn't being changed */
  children: (
    renderPart: (part: EventPart, shown: ReactNode) => ReactNode,
  ) => ReactNode;
}) {
  const [openParts, setOpenParts] = useState<EventPart[]>([]);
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

  const finish = (scope: EventScope, isStillThere: boolean) => {
    window.dispatchEvent(
      new CustomEvent(REFRESH_DIARY_EVENT, {
        detail: scope === "ONE" ? undefined : "all",
      }),
    );
    onDone(isStillThere);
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
        finish(recurrence ? "ALL" : "ONE", false);
      } catch (error) {
        await showError(error);
      }
      return;
    }

    if (!Object.keys(data).length) {
      onDone(true);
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
      const { data: result } = await updateEvent({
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
      // Not if it's another one now, in a series of its own
      finish(scope, Boolean(result?.updateEvent?.event));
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
      finish(scope, false);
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

  const inputs: Record<EventPart, ReactNode> = {
    summary: (
      <input
        type="text"
        aria-label="Title"
        placeholder="Title"
        required
        autoFocus
        autoComplete="off"
        {...register("summary")}
        className={`w-full ${inputClassName}`}
      />
    ),
    times: (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
              autoFocus={Boolean(event.id)}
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
        <label className="flex gap-1">
          <input type="checkbox" {...register("isFree")} /> Leaves me free
        </label>
      </div>
    ),
    location: (
      <label className="flex gap-1">
        📍
        <input
          type="text"
          aria-label="Place"
          placeholder="Place"
          autoFocus={Boolean(event.id)}
          autoComplete="off"
          list={datalistId}
          {...register("location")}
          className={`flex-1 ${inputClassName}`}
        />
        <datalist id={datalistId}>
          {locations?.map(({ id, name, knownAddresses }) => (
            <option key={id} value={knownAddresses?.[0] ?? name} label={name} />
          ))}
        </datalist>
      </label>
    ),
    description: (
      <TextAreaThatGrows
        aria-label="Notes"
        placeholder="Notes, with **bold**, [links](https://…) and - lists"
        autoFocus={Boolean(event.id)}
        {...register("description")}
        className={`block min-h-12 w-full resize-none ${inputClassName}`}
      />
    ),
  };
  const isEditing = !event.id || openParts.length > 0;

  return (
    <form onSubmit={save} className="flex flex-col gap-2 text-sm">
      {children((part, shown) =>
        !event.id || openParts.includes(part) ? (
          inputs[part]
        ) : canEdit ? (
          <div
            role="button"
            tabIndex={0}
            title={`Edit the ${partNames[part]}`}
            onClick={(e) => {
              // Not for a link in it, or to copy some of it
              if ((e.target as Element).closest("a")) return;
              if (getSelection()?.toString()) return;
              setOpenParts([...openParts, part]);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.target !== e.currentTarget) return;
              // Which would save it right away
              e.preventDefault();
              setOpenParts([...openParts, part]);
            }}
            className={`${part === "times" ? "cursor-pointer" : "cursor-text"} border-b-2 border-gray-200 hover:border-gray-500`}
          >
            {shown ?? (
              <span className="text-stone-400">Add {partNames[part]}</span>
            )}
          </div>
        ) : (
          shown
        ),
      )}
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
      {isEditing || (canEdit && event.isOrganizer) ? (
        <FormButtons
          isSubmitting={isSubmitting}
          onDelete={canEdit && event.isOrganizer ? remove : undefined}
          className={belowPopupClassName}
        >
          {isEditing ? (
            <SaveButton disabled={isSubmitting}>
              {isSubmitting && !scopeDialog ? "Saving…" : "Save"}
            </SaveButton>
          ) : null}
          {isEditing && hasGuests ? (
            <SaveButton value="tell" disabled={isSubmitting}>
              Save &amp; email
            </SaveButton>
          ) : null}
          {isEditing ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onDone(false)}
              className="cursor-pointer px-1 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Close
            </button>
          ) : null}
        </FormButtons>
      ) : null}
      {scopeDialog}
    </form>
  );
}
