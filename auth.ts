import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { OAuth2Client } from "google-auth-library";
import { ObjectId } from "mongodb";
import { cache } from "react";
import type { IUser } from "./models/user";
import { Accounts, Users } from "./models/user.server";
import { mongoClient } from "./mongodb";

export const auth = betterAuth({
  database: mongodbAdapter(mongoClient.db(), {
    client: mongoClient,
    usePlural: true,
  }),
  // The session and its user in one trip to the database, rather than two
  advanced: { database: { joins: true } },
  user: {
    additionalFields: {
      // These three are left out of the session, which the browser asks for on
      // every page: the sources alone are most of a 14 kB answer, tokens and
      // all. authUser has them, and the browser asks GraphQL for what it needs.
      dataSources: { type: "string[]", input: false, returned: false },
      timeZone: { type: "string", input: true },
      todoSchedules: { type: "string[]", input: false, returned: false },
      sleepSchedule: {
        type: "json",
        input: false,
        required: false,
        returned: false,
      },
    },
  },
  account: {
    accountLinking: {
      enabled: true,
      // The Google account holding the Gmail and Calendar doesn't have to
      // share an email with the GitHub login it's linked to
      allowDifferentEmails: true,
    },
    additionalFields: {
      tokenType: { type: "string", input: false, required: false },
    },
  },
  session: {
    // Renewing a session also renews its cookie, which only a request from the
    // browser can carry back. Server-side checks (page renders, /api/graphql)
    // otherwise renewed it first, so the cookie never was and screens on the
    // wall were logged out a week after signing in
    deferSessionRefresh: true,
  },
  baseURL: process.env.NEXTAUTH_URL ?? "http://localhost:1337/",
  secret: process.env.JWT_SECRET!,
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_ID!,
      clientSecret: process.env.GITHUB_SECRET!,
    },
    google: {
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
      // Google only hands out a refresh token, which keeps Gmail and Calendar
      // working after the hour an access token lasts, for offline access when
      // it asks for consent. Without both, signing in again gets none while
      // an earlier grant exists, and the stored one expiring broke Gmail until
      // the app was removed from the Google account.
      accessType: "offline",
      prompt: "select_account consent",
      scope: [
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/calendar.readonly",
        "https://www.googleapis.com/auth/calendar.events",
      ],
    },
  },
});

/** Looked up once per page render, rather than by every component that asks */
export const authUser = cache(async (): Promise<IUser | undefined> => {
  const { headers } = await import("next/headers");
  const user = (await auth.api.getSession({ headers: await headers() }))?.user;
  if (!user) return undefined;

  // What the session leaves out
  const rest = await Users.findOne(
    { _id: new ObjectId(user.id) },
    {
      projection: {
        _id: 0,
        dataSources: 1,
        todoSchedules: 1,
        sleepSchedule: 1,
      },
    },
  );
  return { ...user, ...rest };
});

const oAuth2ClientOptions = {
  clientId: process.env.AUTH_GOOGLE_ID!,
  clientSecret: process.env.AUTH_GOOGLE_SECRET!,
} as const;
export const ensureGoogleAuth = async (userId: string) => {
  const userGoogleAccount = await Accounts.findOne({
    userId: new ObjectId(userId) as unknown as string,
    providerId: "google",
  });
  if (!userGoogleAccount) throw new Error("Google account not found for user");

  const oAuth2Client = new OAuth2Client(oAuth2ClientOptions);
  oAuth2Client.setCredentials({
    access_token: userGoogleAccount.accessToken,
    refresh_token: userGoogleAccount.refreshToken,
    token_type: userGoogleAccount.tokenType,
    scope: userGoogleAccount.scope || undefined,
    expiry_date: userGoogleAccount.accessTokenExpiresAt?.getTime(),
    id_token: userGoogleAccount.idToken,
  });

  const getAccessTokenResponse = await oAuth2Client.getAccessToken();
  if (getAccessTokenResponse.token) {
    const credentials =
      (getAccessTokenResponse.res?.data as Parameters<
        Parameters<OAuth2Client["refreshAccessToken"]>[0]
      >[1]) || oAuth2Client.credentials;

    // This is present when it refreshes the access token using a refresh token i think
    if (credentials && "access_token" in credentials) {
      await Accounts.updateOne(
        { accountId: userGoogleAccount.accountId },
        {
          $set: {
            accessToken:
              credentials.access_token || userGoogleAccount.accessToken,
            refreshToken:
              credentials.refresh_token || userGoogleAccount.refreshToken,
            tokenType: credentials.token_type || userGoogleAccount.tokenType,
            scope: credentials.scope || userGoogleAccount.scope,
            accessTokenExpiresAt: credentials.expiry_date
              ? new Date(credentials.expiry_date)
              : userGoogleAccount.accessTokenExpiresAt,
            idToken: credentials.id_token || userGoogleAccount.idToken,
          },
        },
      );
    } else {
      await Accounts.updateOne(
        { accountId: userGoogleAccount.accountId },
        { $set: { accessToken: getAccessTokenResponse.token } },
      );
    }
  }

  // Diverging private 'redirectUri' fields
  return oAuth2Client;
};
