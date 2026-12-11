"use client";

import { useRouter } from "next/navigation";
import { type ComponentRef, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useIsSSR } from "../../hooks/useIsSSR";

export function Modal({ children }: { children: React.ReactNode }) {
  const isSSR = useIsSSR();
  const router = useRouter();
  const dialogRef = useRef<ComponentRef<"dialog">>(null);
  const modalRootEl = useMemo(
    () => (!isSSR ? document.getElementById("modal-root") : null),
    [isSSR],
  );

  // Next keeps the page around, hidden, after it's left. A dialog left open there
  // would still block clicks on everything else.
  useEffect(() => {
    const dialog = dialogRef.current;
    // showModal throws if the dialog isn't attached to the document
    if (isSSR || !dialog || !document.body.contains(dialog)) return;

    const onClose = () => {
      // The event comes a moment after closing, when it may be open again
      if (!dialog.open) router.back();
    };
    dialog.showModal();
    dialog.addEventListener("close", onClose);
    return () => {
      dialog.removeEventListener("close", onClose);
      dialog.close();
    };
  }, [isSSR, router]);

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
