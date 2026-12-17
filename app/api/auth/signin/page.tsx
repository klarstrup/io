"use client";

import { useMutation } from "@tanstack/react-query";
import { authClient } from "../../../../lib/auth-client";

const providers = { github: "GitHub", google: "Google" };

export default function AuthPage() {
  const { mutate, isPending, isError } = useMutation({
    mutationFn: (provider: keyof typeof providers) =>
      authClient.signIn.social({ provider, fetchOptions: { throw: true } }),
  });

  return (
    <div className="mt-4 flex flex-col items-center gap-2 self-center rounded-xl bg-white px-4 py-3">
      <h1 className="text-lg font-bold">Sign in</h1>
      {Object.entries(providers).map(([provider, name]) => (
        <button
          key={provider}
          type="button"
          disabled={isPending}
          className="w-full cursor-pointer rounded-xl bg-[#ff0] px-4 py-2 leading-none font-semibold shadow-md shadow-black/30 disabled:opacity-50"
          onClick={() => mutate(provider as keyof typeof providers)}
        >
          Continue with {name}
        </button>
      ))}
      {isError ? (
        <div role="alert" className="text-xs text-red-600">
          Couldn’t sign in, try again
        </div>
      ) : null}
    </div>
  );
}
