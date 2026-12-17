"use client";

import {
  type ComponentRef,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import { closeButtonProps } from "../../components/Modal";
import { useDismiss } from "../../hooks/useDismiss";
import { useIsSSR } from "../../hooks/useIsSSR";

export function Modal({ children }: { children: React.ReactNode }) {
  const isSSR = useIsSSR();
  const dismiss = useDismiss("/diary");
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
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.close();
    };
  }, [isSSR]);

  if (isSSR) return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      onClick={() => dialogRef.current?.close()}
      className="m-0 size-full max-h-none max-w-none items-center justify-center overscroll-contain bg-transparent backdrop:bg-black/50 backdrop:backdrop-blur-xs open:flex"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[min(90dvh,100dvh-5.5rem)] max-w-[min(36rem,90vw)] min-w-[min(20rem,90vw)] flex-col"
      >
        <div className="overflow-y-auto overscroll-contain rounded-xl bg-white p-5 font-medium shadow-xl shadow-black/50">
          {children}
        </div>
        <button
          {...closeButtonProps}
          onClick={() => dialogRef.current?.close()}
        />
      </div>
    </dialog>,
    modalRootEl!,
  );
}
