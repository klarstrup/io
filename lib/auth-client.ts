import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { auth } from "../auth";
import { IUser } from "../models/user";

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<typeof auth>()],
  // Sessions are only renewed when the browser checks them, and a screen on the
  // wall never reloads or regains focus, which are the other times it does
  sessionOptions: { refetchInterval: 60 * 60 },
});

export const useSession = authClient.useSession as () => Omit<
  ReturnType<typeof authClient.useSession>,
  "data"
> & {
  data:
    | (Omit<ReturnType<typeof authClient.useSession>["data"], "user"> & {
        // Without what's left out of the session, see auth.ts
        user: Omit<IUser, "dataSources" | "todoSchedules" | "sleepSchedule">;
      })
    | null;
};
