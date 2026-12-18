import type { ComponentProps, ReactNode } from "react";
import { twMerge } from "tailwind-merge";

export const buttonClassName =
  "flex cursor-pointer flex-wrap items-center justify-center gap-1.5 rounded-xl bg-[#ff0] px-3 py-1.5 text-base leading-none font-semibold whitespace-nowrap text-black disabled:cursor-not-allowed disabled:opacity-50";

/** Yellow, unless it has another color */
export function Button({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={twMerge(buttonClassName, className)}
    />
  );
}

export const SaveButton = ({
  children = "Save",
  ...props
}: ComponentProps<"button">) => (
  <Button type="submit" {...props}>
    <span className="text-sm">💾</span> {children}
  </Button>
);

/** Goes last in a row at the bottom, for it to be in the right corner */
export function DeleteButton({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      type="button"
      title="Delete"
      aria-label="Delete"
      {...props}
      className={twMerge(
        "ml-auto cursor-pointer text-2xl leading-none disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
    >
      🗑️
    </button>
  );
}

/**
 * For FormButtons to go below a popup's box, after its Close, which it leaves
 * room for unless it has a Save, and stay there as the box scrolls. From anywhere in the box, as
 * long as nothing around it there is positioned.
 */
export const belowPopupClassName =
  "popup-buttons absolute inset-x-0 top-full mt-1.5 gap-x-1 text-white before:h-8 before:w-23 has-[[type=submit]]:before:hidden [&>[title=Delete]]:brightness-200";

/** The row at the bottom of a form: what saves it, Cancel and Delete */
export function FormButtons({
  children,
  isSubmitting,
  onCancel,
  onDelete,
  className,
}: {
  /** What saves it */
  children?: ReactNode;
  isSubmitting: boolean;
  onCancel?: () => void;
  onDelete?: () => void;
  className?: string;
}) {
  return (
    <div
      className={twMerge(
        "flex flex-wrap items-center gap-2 text-sm",
        className,
      )}
    >
      {children}
      {onCancel ? (
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onCancel}
          className="cursor-pointer px-1 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>
      ) : null}
      {onDelete ? (
        <DeleteButton disabled={isSubmitting} onClick={onDelete} />
      ) : null}
    </div>
  );
}
