"use client";
import { roundToNearestMinutes } from "date-fns";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { OPEN_SEARCH_EVENT } from "./Search";

/**
 * Keys for a keyboard, where nothing is being typed and no popup is open: / to
 * search, or the - a Danish keyboard has in its place, t for a todo at NOW, w
 * for a workout and e for an event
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
