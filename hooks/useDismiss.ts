import type { Route } from "next";
import { useRouter } from "next/navigation";

/** Goes back to where the page was opened from, or to dismissTo if it was opened directly */
export function useDismiss<R extends string>(dismissTo: Route<R>) {
  const router = useRouter();

  return () =>
    window.navigation?.canGoBack ? router.back() : router.push(dismissTo);
}
