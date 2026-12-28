"use client";
import { type ReactNode, useRef } from "react";
import { useIsomorphicLayoutEffect } from "../../hooks/useIsomorphicLayoutEffect";

/**
 * The calendar's weeks, started off at today, in the middle of the weeks to
 * come and those gone by, as the diary starts off at now
 */
export function CalendarWeeks({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Today is kept in the middle until it's first scrolled by hand, as the
  // weeks above it get taller with what's in them, and as the browser puts it
  // back where it was before a reload
  const isHeldRef = useRef(true);
  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    // Until it's touched, the very top is where coming to it again leaves it,
    // unlike going back to it, which leaves it where it was
    let isUntouched = true;
    const scrollToToday = () => {
      if (!isHeldRef.current && !(isUntouched && window.scrollY < 1)) return;
      element
        .querySelector("[data-today]")
        ?.scrollIntoView({ block: "center", behavior: "instant" });
    };
    const observer = new ResizeObserver(scrollToToday);
    observer.observe(element);

    const controller = new AbortController();
    const options = { passive: true, signal: controller.signal };
    window.addEventListener("scroll", scrollToToday, options);
    for (const type of ["wheel", "touchmove", "keydown", "pointerdown"]) {
      window.addEventListener(
        type,
        () => {
          isHeldRef.current = false;
          isUntouched = false;
        },
        options,
      );
    }

    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, []);

  return (
    <div
      ref={ref}
      // Wider where there's the width, with the same room at its sides. In an
      // order of its own, for a hovered day to stay under the navigation
      className="isolate mx-auto flex max-w-6xl flex-1 flex-col items-stretch xl:max-w-[min(100rem,calc(100%-8rem))]"
    >
      {children}
    </div>
  );
}
