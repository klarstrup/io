import { type DependencyList, useState } from "react";

const areDepsEqual = (a: DependencyList, b: DependencyList) =>
  a.length === b.length && a.every((dep, i) => Object.is(dep, b[i]));

/**
 * Like useMemo, but `compute` also gets the previous result, so it can hand back
 * the parts of it whose inputs haven't changed instead of recreating them.
 *
 * The previous result is kept with React's "storing information from previous
 * renders" pattern: when the deps change, the new result is stored in state during
 * render and React immediately re-runs the component with it.
 */
export function useMemoWithPrevious<T>(
  compute: (previous: T | undefined) => T,
  deps: DependencyList,
): T {
  const [memo, setMemo] = useState(() => ({ deps, value: compute(undefined) }));

  if (!areDepsEqual(memo.deps, deps)) {
    const value = compute(memo.value);
    setMemo({ deps, value });
    return value;
  }

  return memo.value;
}
