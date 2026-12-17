"use client";

import { useApolloClient } from "@apollo/client/react";
import { useMutation } from "@tanstack/react-query";
import { authClient } from "../lib/auth-client";

export function SignOutButton() {
  const client = useApolloClient();
  const { mutate, isPending, isError } = useMutation({
    mutationFn: async () => {
      await authClient.signOut({ fetchOptions: { throw: true } });
      // The Apollo cache is saved here, with the diary in it
      await client.clearStore();
      window.localStorage.clear();
      window.location.reload();
    },
  });

  return (
    <>
      <button
        type="button"
        disabled={isPending}
        className="cursor-pointer disabled:opacity-50"
        onClick={() => mutate()}
      >
        Sign out
      </button>
      {isError ? (
        <span role="alert" className="block text-xs text-red-600">
          Couldn’t sign out, try again
        </span>
      ) : null}
    </>
  );
}
