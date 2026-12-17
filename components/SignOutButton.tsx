"use client";

import { useApolloClient } from "@apollo/client/react";
import { useMutation } from "@tanstack/react-query";
import { authClient } from "../lib/auth-client";
import { Button } from "./FormButtons";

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
      <Button disabled={isPending} onClick={() => mutate()} className="my-1.5">
        Sign out
      </Button>
      {isError ? (
        <span role="alert" className="block text-xs text-red-600">
          Couldn’t sign out, try again
        </span>
      ) : null}
    </>
  );
}
