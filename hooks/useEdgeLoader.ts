import { useEffect, useEffectEvent, useState } from "react";

const USER_INPUT_EVENTS = [
  "wheel",
  "touchmove",
  "pointerdown",
  "keydown",
] as const;

/**
 * Infinite-scroll trigger for one end of a list: attach the returned ref to an
 * element at that end. It loads while the element is within `margin` of the
 * viewport (in either axis, so it works for vertical and horizontal lists), so
 * content loads ahead of the user instead of when they reach the end. After each
 * load it checks again, and keeps loading one page at a time until the end is
 * out of range.
 *
 * Nothing loads before the user first interacts with the page, so opening it
 * only costs the initial range. A tap doesn't count, as what it opens would
 * have to share the connection, and the days would be dropped once it's open.
 *
 * @param load Starts a load and returns its promise, or null when it can't
 * start right now, in which case it's tried again shortly. A load that fails is
 * tried again later, and later still each time it fails again. Its signal aborts when
 * the list is left, as Next keeps the page around, hidden, where adding content
 * would lose its scroll position.
 */
export function useEdgeLoader(
  load: (signal: AbortSignal) => Promise<unknown> | null,
  {
    enabled = true,
    margin = "150%",
    waitsForInput = true,
  }: {
    enabled?: boolean;
    /** IntersectionObserver rootMargin: how far from the viewport to start loading */
    margin?: string;
    /**
     * False where the end says that it's loading, which it then is from the
     * start, and where what's there to begin with can be too little to scroll
     */
    waitsForInput?: boolean;
  } = {},
) {
  const [element, setElement] = useState<Element | null>(null);
  const startLoad = useEffectEvent(load);

  useEffect(() => {
    if (!enabled || !element) return;

    let isNear = false;
    let isLoading = false;
    let hasUserInteracted = !waitsForInput;
    let failures = 0;
    let retryTimeout: ReturnType<typeof setTimeout> | undefined;
    const abortController = new AbortController();

    // Observing again gets a fresh report of where the end is, once the
    // loaded content has been laid out
    const checkAgain = () => {
      observer.unobserve(element);
      observer.observe(element);
    };
    // From where the end is by then: what it waited for can have moved it away
    const retryIn = (ms: number) => {
      clearTimeout(retryTimeout);
      retryTimeout = setTimeout(checkAgain, ms);
    };
    function maybeLoad() {
      if (
        !isNear ||
        isLoading ||
        !hasUserInteracted ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      const promise = startLoad(abortController.signal);
      if (!promise) {
        retryIn(250);
        return;
      }

      isLoading = true;
      promise.then(
        () => {
          if (abortController.signal.aborted) return;
          isLoading = false;
          failures = 0;
          checkAgain();
        },
        () => {
          if (abortController.signal.aborted) return;
          isLoading = false;
          // Up to a minute apart, as with an expired session it keeps failing
          retryIn(Math.min(2000 * 2 ** failures++, 60000));
        },
      );
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        isNear = Boolean(entry?.isIntersecting);
        maybeLoad();
      },
      { rootMargin: margin },
    );
    observer.observe(element);

    const onUserInput = (event: Event) => {
      if (event instanceof PointerEvent && event.pointerType === "touch")
        return;

      hasUserInteracted = true;
      for (const type of USER_INPUT_EVENTS) {
        window.removeEventListener(type, onUserInput);
      }
      maybeLoad();
    };
    for (const type of USER_INPUT_EVENTS) {
      window.addEventListener(type, onUserInput, { passive: true });
    }
    document.addEventListener("visibilitychange", maybeLoad);

    return () => {
      abortController.abort();
      observer.disconnect();
      clearTimeout(retryTimeout);
      for (const type of USER_INPUT_EVENTS) {
        window.removeEventListener(type, onUserInput);
      }
      document.removeEventListener("visibilitychange", maybeLoad);
    };
  }, [enabled, element, margin, waitsForInput]);

  return setElement;
}
