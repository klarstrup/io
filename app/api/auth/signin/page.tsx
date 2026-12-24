"use client";

import { useMutation } from "@tanstack/react-query";
import { Fragment } from "react";
import { FieldSetY } from "../../../../components/FieldSet";
import { authClient } from "../../../../lib/auth-client";

const providers = { github: "GitHub", google: "Google" };

export default function AuthPage() {
  const { mutate, isPending, isError } = useMutation({
    mutationFn: (provider: keyof typeof providers) =>
      authClient.signIn.social({ provider, fetchOptions: { throw: true } }),
  });

  return (
    // Like the panel that the diary asks somebody to log in with
    <div className="fixed inset-0 z-10 flex items-center justify-center p-4 backdrop-blur-sm">
      <FieldSetY
        legend={null}
        className="flex max-w-2xl flex-col items-center justify-center border-black/50 bg-black/50 px-[3.2vw] py-[1.6vw] text-center text-white"
      >
        <span className="text-4xl">
          Sign in with{" "}
          {Object.entries(providers).map(([provider, name], index) => (
            <Fragment key={provider}>
              {index ? " or " : null}
              <button
                type="button"
                disabled={isPending}
                onClick={() => mutate(provider as keyof typeof providers)}
                className="cursor-pointer text-yellow-300 underline underline-offset-4 hover:text-yellow-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {name}
              </button>
            </Fragment>
          ))}
        </span>
        {isError ? (
          <p role="alert" className="mt-4 font-medium text-gray-100">
            Couldn’t sign in, try again
          </p>
        ) : null}
      </FieldSetY>
    </div>
  );
}
