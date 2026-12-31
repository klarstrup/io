"use client";
import { faCalendar } from "@fortawesome/free-regular-svg-icons";
import {
  faBed,
  faBoxesPacking,
  faCircleCheck,
  faDumbbell,
  faFilter,
  faTrain,
  faTrophy,
  faUtensils,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { useApolloClient } from "@apollo/client/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { FontAwesomeIcon } from "../../components/FontAwesomeIcon";
import { UserJournalEntriesDocument } from "../../graphql.generated/graphql";
import { useClickOutside } from "../../hooks";
import { getDaysAroundToday, type JournalEntryType } from "./diaryUtils";

// By the icon their entries have in the diary, each with what's to come of it
export const diaryFilters: {
  name: string;
  icon: IconDefinition;
  types: JournalEntryType[];
}[] = [
  { name: "Workouts", icon: faDumbbell, types: ["Workout", "GoalSet"] },
  { name: "Todos", icon: faCircleCheck, types: ["Todo", "GoalTodo"] },
  { name: "Events", icon: faCalendar, types: ["Event"] },
  { name: "Sleep", icon: faBed, types: ["Sleep"] },
  { name: "Trips", icon: faTrain, types: ["Trip"] },
  { name: "Meals", icon: faUtensils, types: ["Meal"] },
  { name: "Deliveries", icon: faBoxesPacking, types: ["Delivery"] },
  { name: "Achievements", icon: faTrophy, types: ["Achievement"] },
];

// Slim under the bar, where the days' names begin, and a fingertip's size
// over it
const cellClassName =
  "flex items-center justify-center gap-1 rounded-md px-1 py-0.5 text-sm leading-none pointer-coarse:py-1.5 ";

/**
 * A tab hanging off the bar under the diary's button, as part of it, to show
 * only one kind of entry in the diary, each at its name in small letters after
 * /diary/only/: pressed again, everything is back. With none on it's shut to a
 * button, which opens it to all of them; with one on, the others show too.
 */
export function DiaryFilters({
  only,
  isTuckedAway,
}: {
  only?: string;
  isTuckedAway: boolean;
}) {
  const client = useApolloClient();
  const router = useRouter();
  // As it'll be from the moment one is pressed, while the diary stays as it is
  // until the next one is here
  const [shownOnly, setShownOnly] = useOptimistic(only);
  const [, startTransition] = useTransition();
  // Open while one is on, to go from it to another, and shut to its button
  // while none is: the button has the last say until the next pick
  const [isOpenByButton, setIsOpenByButton] = useState<boolean>();
  const isOpen = isOpenByButton ?? shownOnly !== undefined;
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(
    ref,
    () => setIsOpenByButton(undefined),
    isOpen && shownOnly === undefined,
  );

  return (
    // The bar's own look and glow, cut off where the two meet, which it slides
    // in behind to get out of the way. Shut, it's as wide as the diary's button
    // and right under it.
    <div
      ref={ref}
      inert={isTuckedAway}
      className={
        "absolute left-2 flex w-max items-center gap-x-0.5 border border-inherit bg-inherit px-1 py-0.5 [box-shadow:inherit] transition-[translate,clip-path] duration-200 ease-out pointer-coarse:bottom-full pointer-coarse:rounded-t-xl pointer-coarse:border-b-0 pointer-fine:top-full pointer-fine:rounded-b-xl pointer-fine:border-t-0 " +
        (isOpen ? "pointer-coarse:w-[calc(100%-1rem)] " : "") +
        (isTuckedAway
          ? "pointer-coarse:translate-y-full pointer-coarse:[clip-path:inset(0_-4rem_100%)] pointer-fine:-translate-y-full pointer-fine:[clip-path:inset(100%_-4rem_0)]"
          : "pointer-coarse:[clip-path:inset(-4rem_-4rem_0)] pointer-fine:[clip-path:inset(0_-4rem_-4rem)]")
      }
    >
      <button
        type="button"
        title="Filter"
        aria-expanded={isOpen}
        onClick={() => setIsOpenByButton(!isOpen)}
        className={
          "cursor-pointer pointer-coarse:flex-1 " +
          // More of it to hit with a finger than there is to see
          (isOpen
            ? ""
            : "relative pointer-coarse:after:absolute pointer-coarse:after:-top-3 pointer-coarse:after:-right-0.5 pointer-coarse:after:bottom-0 pointer-coarse:after:-left-2")
        }
      >
        <span
          className={
            cellClassName +
            (isOpen ? "text-black" : "text-black/60 hover:text-black")
          }
        >
          <FontAwesomeIcon icon={faFilter} />
        </span>
      </button>
      {diaryFilters.map(({ name, icon, types }) => {
        const kind = name.toLowerCase();
        const isOn = kind === shownOnly;
        if (!isOpen && !isOn) return null;
        const href = isOn ? "/diary" : (`/diary/only/${kind}` as const);

        return (
          <Link
            key={name}
            // They're the same page, which the diary asks for once
            prefetch={false}
            href={href}
            onNavigate={(e) => {
              e.preventDefault();
              setIsOpenByButton(undefined);
              startTransition(async () => {
                setShownOnly(isOn ? undefined : kind);
                // With its days, as the diary would ask for them, if they
                // aren't here from before: a diary without them is today alone
                // until they come
                if (!isOn) {
                  await client
                    .query({
                      query: UserJournalEntriesDocument,
                      variables: {
                        ...getDaysAroundToday(new Date(), true),
                        types,
                      },
                      errorPolicy: "all",
                    })
                    .catch(() => {});
                }
                startTransition(() => router.push(href));
              });
            }}
            title={name}
            aria-current={isOn ? "page" : undefined}
            className="pointer-coarse:flex-1"
          >
            <span
              className={
                cellClassName +
                (isOn
                  ? "bg-[#ff0] font-semibold text-black"
                  : "text-black/60 hover:text-black")
              }
            >
              <FontAwesomeIcon icon={icon} />
              {/* Not among the others on a phone, which hasn't the width */}
              {isOn ? (
                <span className={isOpen ? "max-sm:hidden" : undefined}>
                  {name}
                </span>
              ) : null}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
