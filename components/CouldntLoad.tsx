"use client";

import { useSession } from "../lib/auth-client";
import { SignIn } from "./SignIn";

/** In place of what would be loaded, when that failed */
export function CouldntLoad({ onRetry }: { onRetry: () => Promise<unknown> }) {
  const { data: session, isPending, error } = useSession();
  // Without a connection there's no telling
  if (!session && !isPending && !error) return <SignIn />;

  return (
    // A ModalSheet is no bigger than it, like with a ModalNote
    <div
      role="alert"
      data-modal-note
      className="flex items-center gap-2 text-sm"
    >
      Couldn’t load it
      <button
        type="button"
        onClick={() => onRetry().catch(console.error)}
        className="cursor-pointer rounded-xl bg-stone-100 px-3 py-1 font-semibold hover:bg-stone-200"
      >
        Try again
      </button>
    </div>
  );
}
