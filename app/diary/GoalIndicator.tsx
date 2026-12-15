import { twMerge } from "tailwind-merge";

/** Beside the chip of something that's in the diary because of a goal */
export function GoalIndicator({ className }: { className?: string }) {
  return (
    <span
      title="From a goal"
      className={twMerge("cursor-help text-sm", className)}
    >
      🎯
    </span>
  );
}
