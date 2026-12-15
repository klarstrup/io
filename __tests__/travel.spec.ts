import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
  getTravelSeconds,
  googleRoutes,
  travelSlot,
} from "../models/travel.server";
import { mongoClient } from "../mongodb";

const home = { latitude: 55.6761, longitude: 12.5683 };
const office = { latitude: 55.6794, longitude: 12.5794 };

describe("googleRoutes", () => {
  const fetchSpy = spyOn(globalThis, "fetch");
  afterEach(() => fetchSpy.mockReset());

  test("asks for the public transport route arriving in time", async () => {
    fetchSpy.mockResolvedValue(
      Response.json({ routes: [{ duration: "2100s" }] }),
    );

    expect(
      await googleRoutes("key").getTravelSeconds(
        home,
        office,
        new Date("2026-12-15T08:00+01:00"),
      ),
    ).toBe(2100);

    const [url, init] = fetchSpy.mock.calls[0]!;
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    expect(String(url as URL)).toBe(
      "https://routes.googleapis.com/directions/v2:computeRoutes",
    );
    const headers = new Headers(init?.headers);
    expect(headers.get("X-Goog-Api-Key")).toBe("key");
    // Only the duration, which keeps the request in the cheapest tier
    expect(headers.get("X-Goog-FieldMask")).toBe("routes.duration");
    expect(JSON.parse(init?.body as string)).toEqual({
      origin: { location: { latLng: home } },
      destination: { location: { latLng: office } },
      travelMode: "TRANSIT",
      arrivalTime: "2026-12-15T07:00:00.000Z",
    });
  });

  test("is null when there's no route", async () => {
    fetchSpy.mockResolvedValue(Response.json({}));

    expect(
      await googleRoutes("key").getTravelSeconds(home, office, new Date()),
    ).toBeNull();
  });

  test("fails when Google refuses", async () => {
    fetchSpy.mockResolvedValue(new Response("nope", { status: 403 }));

    const failure = await googleRoutes("key")
      .getTravelSeconds(home, office, new Date())
      .catch((error: unknown) => error);
    expect(String(failure)).toContain("403");
  });
});

describe("travelSlot", () => {
  const timeZone = "Europe/Copenhagen";

  test("is the half hour of the arrival, on a weekday or the weekend", () => {
    // A Tuesday
    expect(travelSlot(new Date("2026-12-15T08:44+01:00"), timeZone)).toBe(
      "weekday 08:30",
    );
    // A Saturday
    expect(travelSlot(new Date("2026-12-19T10:05+01:00"), timeZone)).toBe(
      "weekend 10:00",
    );
  });
});

describe("getTravelSeconds", () => {
  test("asks about a journey once, when it's asked about twice at the same time", async () => {
    // Nothing cached, without a database
    const connect = spyOn(mongoClient, "connect").mockResolvedValue({
      db: () => ({
        collection: () => ({
          findOne: () => Promise.resolve(null),
          updateOne: () => Promise.resolve({}),
        }),
      }),
    } as never);
    let asked = 0;
    const provider = {
      name: "test",
      getTravelSeconds: async () => {
        asked++;
        await Bun.sleep(1);
        return 600;
      },
    };
    const arriveBy = new Date("2026-12-15T08:00+01:00");

    expect(
      await Promise.all([
        getTravelSeconds(home, office, arriveBy, "Europe/Copenhagen", provider),
        getTravelSeconds(home, office, arriveBy, "Europe/Copenhagen", provider),
      ]),
    ).toEqual([600, 600]);
    expect(asked).toBe(1);

    connect.mockRestore();
  });
});
