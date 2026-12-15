import { differenceInDays } from "date-fns";

const stem = (word: string) => {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (/(s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
};

/**
 * What todo names are matched by, a little loosely: "Pack 2 monners" and
 * "pack monner" are the same. Only for matching, not for showing. Null for names
 * that match nothing, like checklists pasted into a todo.
 */
export const getTodoMatchKey = (name: string) => {
  if (name.trim().includes("\n")) return null;
  return (
    name
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((word) => !/^\p{N}+$/u.test(word))
      .map(stem)
      .filter(Boolean)
      .join(" ") || null
  );
};

export interface TodoScheduleSuggestion {
  /** Its most common spelling */
  name: string;
  count: number;
  /** How far apart it's typically been done */
  frequencyDays: number;
}

/** Todos done so many times that they could be goals, the most done first */
export const getTodoScheduleSuggestions = (
  completedTodos: { summary?: string | null; completed: Date }[],
  existingGoalNames: string[],
): TodoScheduleSuggestion[] => {
  const existingKeys = new Set(existingGoalNames.map(getTodoMatchKey));
  const groups = new Map<string, { names: string[]; times: number[] }>();
  for (const { summary, completed } of completedTodos) {
    const key = summary && getTodoMatchKey(summary);
    if (!key || existingKeys.has(key)) continue;
    const group = groups.get(key) ?? { names: [], times: [] };
    group.names.push(summary.trim());
    group.times.push(completed.getTime());
    groups.set(key, group);
  }

  return [...groups.values()]
    .filter(({ times }) => times.length >= 3)
    .map(({ names, times }) => {
      const count = (name: string) => names.filter((n) => n === name).length;
      times.sort((a, b) => a - b);
      const gaps = times
        .slice(1)
        .map((time, i) => time - times[i]!)
        .sort((a, b) => a - b);
      return {
        name: names.reduce((most, name) =>
          count(name) > count(most) ? name : most,
        ),
        count: times.length,
        frequencyDays: Math.max(
          1,
          Math.round(
            gaps[Math.floor(gaps.length / 2)]! / (24 * 60 * 60 * 1000),
          ),
        ),
      };
    })
    .sort((a, b) => b.count - a.count);
};

/** How often something's been done since then, of how often it should have been */
export const getAdherencePercent = (
  count: number,
  since: Date,
  now: Date,
  frequencyDays: number,
) => (count / differenceInDays(now, since) / (1 / frequencyDays)) * 100;
