"use client";
import { roundToNearestMinutes } from "date-fns";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { PICK_DIARY_FILTER_EVENT } from "../app/diary/diaryUtils";
import { OPEN_SEARCH_EVENT } from "./Search";

/**
 * Keys for a keyboard, where nothing is being typed and no popup is open: / to
 * search, or the - a Danish keyboard has in its place, t for a todo at NOW, w
 * for a workout, e for an event, and in the diary 1 to 8 for one of its kinds
 * of entry alone, in its filters' order, and 0 for all of them
 */
export function KeyboardShortcuts() {
  const router = useRouter();
  const pathname = usePathname();

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (
      (e.target instanceof Element &&
        e.target.closest("input, textarea, select, [contenteditable]")) ||
      document.querySelector("dialog[open]")
    ) {
      return;
    }

    if (e.key === "/" || e.key === "-") {
      window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
    } else if (e.key === "t") {
      // Which the NOW row opens its todo for, see DiaryAgendaDayNow
      if (pathname === "/diary") {
        window.history.replaceState(null, "", "/diary?new=todo");
      } else router.push("/diary?new=todo");
    } else if (e.key === "w") router.push("/diary?new=workout");
    else if (e.key === "e") {
      // At the next half hour, like the NOW row's, see DiaryAgendaDayNow
      router.push(
        `/diary/entries/NewEvent:${roundToNearestMinutes(new Date(), {
          nearestTo: 30,
          roundingMethod: "ceil",
        }).getTime()}`,
      );
    } else if (/^[0-8]$/.test(e.key)) {
      // Which the diary's filters pick by, see DiaryFilters
      window.dispatchEvent(
        new CustomEvent(PICK_DIARY_FILTER_EVENT, { detail: Number(e.key) }),
      );
    } else return;

    // Or it'd be typed into what opens
    e.preventDefault();
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return null;
}
