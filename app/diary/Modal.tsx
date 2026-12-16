"use client";

import {
  type ComponentRef,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
} from "react";
import { createPortal } from "react-dom";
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
    <div
      className="modal-backdrop"
      onClick={() => {
        dialogRef.current?.close();
      }}
    >
      <dialog ref={dialogRef} className="modal">
        <div className="modal-content" onClick={(e) => e.stopPropagation()}>
          {children}
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            dialogRef.current?.close();
          }}
          className="close-button"
        />
      </dialog>
    </div>,
    modalRootEl!,
  );
}
