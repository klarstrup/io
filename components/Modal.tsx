import type { Route } from "next";
import { twMerge } from "tailwind-merge";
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

/**
 * As big as it gets from the start, for what's loading to not move it around,
 * unless it turns out to be just a ModalNote
 */
export function ModalSheet({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={twMerge(
        "group/sheet h-screen w-full max-w-3xl overflow-auto overscroll-contain rounded-xl bg-white p-2 shadow-xl shadow-black/50 has-data-modal-note:h-auto has-data-modal-note:min-w-[min(20rem,90vw)] has-data-modal-note:p-5",
        className,
      )}
    >
      {children}
      {/* What makes it wide */}
      <div
        aria-hidden
        className="opacity-0 select-none group-has-data-modal-note/sheet:hidden"
      >
        {"x ".repeat(80)}
      </div>
    </div>
  );
}

/** Why there's nothing in a ModalSheet */
export const ModalNote = ({ children }: { children: React.ReactNode }) => (
  <p data-modal-note className="font-medium">
    {children}
  </p>
);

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
          "relative z-10 flex max-h-[min(90dvh,100dvh-5.5rem)] max-w-[90vw] flex-col " +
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
