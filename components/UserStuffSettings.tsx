import { waitUntil } from "@vercel/functions";
import { ObjectId } from "mongodb";
import { refresh } from "next/cache";
import { authUser } from "../auth";
import {
  bedtimeToTime,
  getSleepSchedule,
  parseSleepSchedule,
} from "../models/idealSleep";
import { getUserFallAsleepSeconds } from "../models/idealSleep.server";
import { Users } from "../models/user.server";
import { notifyUserDataChanged } from "../sources/utils.server";
import { FieldSetX, FieldSetY } from "./FieldSet";
import { SignOutButton } from "./SignOutButton";

async function updateUser(formData: FormData) {
  "use server";

  const user = await authUser();

  if (!user) throw new Error("No user found");

  const newUser = { ...user };

  const timeZone = formData.get("timeZone");
  if (typeof timeZone === "string") {
    try {
      if (timeZone.trim()) {
        // Crash out if the timezone is invalid
        new Date().toLocaleString("da-DK", { timeZone: timeZone.trim() });
      }
      newUser.timeZone = timeZone.trim() || null;
    } catch (e) {
      console.error(e);
    }
  }

  await Users.updateOne({ _id: new ObjectId(user.id) }, { $set: newUser });

  refresh();
}

async function updateSleepSchedule(formData: FormData) {
  "use server";

  const user = await authUser();
  if (!user) throw new Error("No user found");

  await Users.updateOne(
    { _id: new ObjectId(user.id) },
    { $set: { sleepSchedule: parseSleepSchedule(formData) } },
  );

  // The ideal sleeps in open diaries change with it
  waitUntil(notifyUserDataChanged(user.id, "io"));
  refresh();
}

/** By the weekday of the evening, starting the week on Monday */
const eveningsOfTheWeek = [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
  weekday,
  name: new Date(Date.UTC(2026, 0, 4 + weekday)).toLocaleDateString("en-DK", {
    weekday: "short",
    timeZone: "UTC",
  }),
}));

export default async function UserStuffSettings() {
  const user = await authUser();
  const sleepSchedule = getSleepSchedule(user);
  const fallAsleepSeconds = user ? await getUserFallAsleepSeconds(user) : 0;

  return user ? (
    <div>
      <span>
        Hello, <strong>{user.name}</strong>
        <small>({user.email})</small>!
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img
          src={user.image || ""}
          className="h-6 max-h-6 w-6 max-w-6 rounded-full"
        />
      </span>
      <p>
        <SignOutButton />
      </p>
      <FieldSetX legend="Settings">
        <form action={updateUser}>
          <input
            type="submit"
            value="Update"
            className="rounded-sm bg-blue-500 px-4 py-2 font-bold text-white hover:bg-blue-700"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <FieldSetY legend="Time Zone">
              <input
                type="text"
                name="timeZone"
                defaultValue={user.timeZone || ""}
                className="flex-1 border-b-2 border-gray-200 focus:border-gray-500"
              />
            </FieldSetY>
          </div>
        </form>
      </FieldSetX>
      <FieldSetX legend="Sleep">
        <form action={updateSleepSchedule} className="flex flex-col gap-1.5">
          <FieldSetY legend="Usual bedtime, unless the next morning needs earlier">
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5">
              {eveningsOfTheWeek.map(({ weekday, name }) => (
                <label key={weekday} className="flex flex-col text-sm">
                  {name} evening
                  <input
                    type="time"
                    name={`bedtime${weekday}`}
                    required
                    defaultValue={bedtimeToTime(
                      sleepSchedule.bedtimes[weekday]!,
                    )}
                    className="border-b-2 border-gray-200 focus:border-gray-500"
                  />
                </label>
              ))}
            </div>
            <small className="text-gray-500">
              Times before noon are after midnight
            </small>
          </FieldSetY>
          <div className="grid grid-cols-2 gap-1.5">
            <FieldSetY legend="Sleep (hours)">
              <input
                type="number"
                name="sleepHours"
                required
                min={1}
                max={16}
                step={0.25}
                defaultValue={sleepSchedule.sleepMinutes / 60}
                className="border-b-2 border-gray-200 focus:border-gray-500"
              />
            </FieldSetY>
            <FieldSetY legend="Getting ready (minutes)">
              <input
                type="number"
                name="getReadyMinutes"
                required
                min={0}
                max={240}
                step={5}
                defaultValue={sleepSchedule.getReadyMinutes}
                className="border-b-2 border-gray-200 focus:border-gray-500"
              />
            </FieldSetY>
          </div>
          <small className="text-gray-500">
            Bedtimes also leave the {Math.round(fallAsleepSeconds / 60)} minutes
            it usually takes to fall asleep, going by the latest nights from
            Withings
          </small>
          <input
            type="submit"
            value="Update"
            className="self-start rounded-sm bg-blue-500 px-4 py-2 font-bold text-white hover:bg-blue-700"
          />
        </form>
      </FieldSetX>
    </div>
  ) : (
    <div>
      <span>Hello, stranger!</span>
      <p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/auth/signin">Sign in</a>
      </p>
    </div>
  );
}
