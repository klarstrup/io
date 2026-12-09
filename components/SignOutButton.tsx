"use client";

import { useApolloClient } from "@apollo/client/react";
import { authClient } from "../lib/auth-client";

export function SignOutButton() {
  const client = useApolloClient();

  return (
    <button
      type="button"
      className="cursor-pointer"
      onClick={async () => {
        await authClient.signOut({ fetchOptions: { throw: true } });
        // The Apollo cache is saved here, with the diary in it
        await client.clearStore();
        window.localStorage.clear();
        window.location.reload();
      }}
    >
      Sign out
    </button>
  );
}
