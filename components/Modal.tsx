"use client";

import type { Route } from "next";
import {
  type ComponentRef,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import { twMerge } from "tailwind-merge";
import LoadingIndicator from "../app/LoadingIndicator";
import { useDismiss } from "../hooks/useDismiss";
import { useIsSSR } from "../hooks/useIsSSR";
import { buttonClassName } from "./FormButtons";

/**
 * Below it, as what's in it scrolls, with a form's buttons right after it. A
 * Save there takes its place, for there to be one thing to press.
 */
const closeButtonProps = {
  type: "button",
  className: `absolute left-0 top-full mt-1.5 w-23 group-has-[.popup-buttons_[type=submit]]/popup:hidden ${buttonClassName}`,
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

/** Escape closes it, and Tab stays in it */
export function Modal<R extends string>({
  children,
  dismissTo,
  focusless,
  top,
}: {
  children: React.ReactNode;
  dismissTo?: Route<R>;
  /** Opens with nothing in it focused, for one that starts with a picker */
  focusless?: boolean;
  /**
   * Hangs from where the tallest start instead of being in the middle, for one
   * whose height changes while it's open to not move about
   */
  top?: boolean;
}) {
  const isSSR = useIsSSR();
  const dismiss = useDismiss(dismissTo ?? "/diary");
  const dialogRef = useRef<ComponentRef<"dialog">>(null);
  const modalRootEl = useMemo(
    () => (!isSSR ? document.getElementById("modal-root") : null),
    [isSSR],
  );

  const onClose = useEffectEvent(() => {
    // The event comes a moment after closing, when it may be open again
    if (!dialogRef.current?.open) dismiss();
  });

  // Next keeps the page around, hidden, after it's left. A dialog left open there
  // would still block clicks on everything else.
  useEffect(() => {
    const dialog = dialogRef.current;
    // showModal throws if the dialog isn't attached to the document
    if (isSSR || !dialog || !document.body.contains(dialog)) return;

    const handleClose = () => onClose();
    dialog.showModal();
    if (focusless && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.close();
    };
  }, [isSSR, focusless]);

  if (isSSR) return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      onClick={() => dialogRef.current?.close()}
      // A react-select uses up Escape even when its menu is closed
      onKeyDownCapture={(e) => {
        if (e.key === "Escape" && e.target instanceof Element)
          if (e.target.ariaExpanded === "false") dialogRef.current?.close();
      }}
      className={
        "m-0 size-full max-h-none max-w-none justify-center overscroll-contain bg-transparent backdrop:bg-black/50 backdrop:backdrop-blur-xs open:flex " +
        // What's left above one as tall as they get, see its max-h
        (top ? "items-start pt-[max(5dvh,2.75rem)]" : "items-center")
      }
    >
      <LoadingIndicator inPopup />
      <div
        onClick={(e) => e.stopPropagation()}
        className="group/popup relative flex max-h-[min(90dvh,100dvh-5.5rem)] max-w-[90vw] flex-col"
      >
        {children}
        <button
          {...closeButtonProps}
          onClick={() => dialogRef.current?.close()}
        />
      </div>
    </dialog>,
    modalRootEl!,
  );
}
