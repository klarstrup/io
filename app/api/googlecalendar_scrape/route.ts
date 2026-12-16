import type { NextRequest } from "next/server";
import { authUser } from "../../../auth";
import { syncGoogleCalendars } from "../../../sources/googleCalendarSync.server";
import { jsonStreamResponse } from "../scraper-utils";

export const maxDuration = 60;

export const GET = (request: NextRequest) =>
  jsonStreamResponse(async function* () {
    const user = await authUser();
    if (!user) return new Response("Unauthorized", { status: 401 });

    yield* syncGoogleCalendars(user, request.nextUrl.searchParams);
  });
