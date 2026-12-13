import { addWeeks } from "date-fns";
import type { NextRequest } from "next/server";
import { authUser } from "../../../auth";
import { Meyers } from "../../../sources/meyers";
import { MeyersMenus } from "../../../sources/meyers.server";
import { DataSource } from "../../../sources/utils";
import { wrapSources } from "../../../sources/utils.server";
import { dayStartHour } from "../../../utils";
import { jsonStreamResponse } from "../scraper-utils";

export const maxDuration = 45;

/**
 * The menu without what Meyers changes when the menu itself doesn't, so that
 * writing it only counts as an update when the menu changed: image links are
 * signed anew when they expire, so they're kept without the signature, and CO2
 * and nutrition figures are recalculated all the time, so they're left out.
 * Nothing uses them.
 */
const cleanMenu = (menu: Meyers.Menu): Meyers.Menu => ({
  ...menu,
  menu_sections: menu.menu_sections.map((section) => ({
    ...section,
    menu_dishes: section.menu_dishes.map(
      ({ co2: _co2, nutrition: _nutrition, ...dish }) => ({
        ...dish,
        image_url: dish.image_url?.split("?")[0] ?? null,
      }),
    ),
  })),
});

export const GET = (request: NextRequest) =>
  jsonStreamResponse(async function* () {
    const user = await authUser();
    if (!user) return new Response("Unauthorized", { status: 401 });

    yield* wrapSources(
      user,
      DataSource.Meyers,
      async function* (_, setUpdated) {
        setUpdated(false);

        // For the diary's lunch, which looks up one canteen's menus by date
        await MeyersMenus.createIndexes([
          { key: { "names.da": 1, date_time: 1 } },
        ]);

        for (let i = 0; i < 3; i++) {
          const res = await fetch(
            `https://meyers.dk/api/foodop/menus?external_ids=28101&end_date=${
              addWeeks(new Date(), i).toISOString().split("T")[0]!
            }`,
          );

          if (!res.ok) {
            throw new Error(
              `Failed to fetch Meyer menus: ${res.status} ${res.statusText}`,
            );
          }
          const menusResponses = (await res.json()) as Meyers.MenusResponse[];

          const writes = menusResponses.flatMap((menuResponse) =>
            menuResponse.menus.map((menu) => ({
              updateOne: {
                filter: {
                  external_id: menuResponse.external_id,
                  date: menu.date,
                  names: menu.names,
                },
                update: {
                  $set: {
                    ...cleanMenu(menu),
                    date_time: new Date(
                      menu.date +
                        `T${dayStartHour.toString().padStart(2, "0")}:00:00Z`,
                    ),
                    external_id: menuResponse.external_id,
                    subsidiary_name: menuResponse.subsidiary_name,
                  } satisfies Omit<Meyers.MongoMenu, "_id">,
                },
                upsert: true,
              },
            })),
          );
          // Menus for weeks ahead aren't always out yet, and MongoDB refuses an
          // empty bulk write
          if (!writes.length) {
            yield `No menus for week ${i + 1}`;
            continue;
          }

          yield await MeyersMenus.bulkWrite(writes);
        }
      },
      request.nextUrl.searchParams,
    );
  });
