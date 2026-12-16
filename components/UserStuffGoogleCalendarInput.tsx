"use client";
import { useEffect, useState } from "react";
import { getGoogleCalendars } from "../app/diary/actions";

type GoogleCalendarOption = Awaited<
  ReturnType<typeof getGoogleCalendars>
>[number];

export function UserStuffGoogleCalendarInput({
  calendarId,
  onCalendarChange,
}: {
  calendarId: string;
  onCalendarChange: (calendar: GoogleCalendarOption) => void;
}) {
  const [calendars, setCalendars] = useState<
    GoogleCalendarOption[] | "loading" | "failed"
  >("loading");

  useEffect(() => {
    getGoogleCalendars().then(setCalendars, () => setCalendars("failed"));
  }, []);

  if (calendars === "loading") return <span>⏳</span>;
  if (calendars === "failed") {
    return (
      <span className="text-red-600">
        Couldn&apos;t get your calendars, try{" "}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/auth/signin" className="underline">
          signing in with Google
        </a>{" "}
        again.
      </span>
    );
  }

  return (
    <select
      value={calendarId}
      onChange={(event) => {
        const calendar = calendars.find(({ id }) => id === event.target.value);
        if (calendar) onCalendarChange(calendar);
      }}
      className="w-full"
    >
      <option value="" disabled>
        Choose a calendar
      </option>
      {/* One that has since been removed from the account */}
      {calendarId && !calendars.some(({ id }) => id === calendarId) ? (
        <option value={calendarId}>{calendarId}</option>
      ) : null}
      {calendars.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}
