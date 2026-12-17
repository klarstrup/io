import type { Route } from "next";
import { BackButton } from "./BackButton";
import { buttonClassName } from "./FormButtons";

/** Above it, as what's in it scrolls */
export const closeButtonProps = {
  type: "button",
  className: `absolute right-0 bottom-full mb-1.5 ${buttonClassName}`,
  children: (
    <>
      <span className="rotate-45 text-sm">➕</span> Close
    </>
  ),
} as const;

export function Modal<R extends string>({
  className,
  children,
  dismissTo,
}: {
  className?: string;
  children: React.ReactNode;
  dismissTo?: Route<R>;
}) {
  return (
    <div className="max-h-vh fixed inset-0 z-60 flex items-center justify-center backdrop-blur-xs">
      <div
        className={
          "relative z-10 flex max-h-[min(90dvh,100dvh-4.5rem)] max-w-[90vw] flex-col " +
          (className || "")
        }
      >
        {children}
        <BackButton dismissTo={dismissTo} {...closeButtonProps} />
      </div>
      <BackButton
        dismissTo={dismissTo}
        className="absolute inset-0 bg-black/50"
      />
    </div>
  );
}
