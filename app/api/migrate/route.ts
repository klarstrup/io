import { ObjectId } from "mongodb";
import { authUser } from "../../../auth";
import { Users } from "../../../models/user.server";
import { DataSource } from "../../../sources/utils";

export const maxDuration = 45;

/**
 * Songkick sources' dates are what limit their gigs now, so the limits that
 * were in code move onto the sources, and Liuwina's mistyped year is fixed.
 * Each change applies only while the source still has the dates it replaces,
 * so running this again, or after an edit in the form, changes nothing.
 * Dates are midnight in Copenhagen, as the form saves them.
 */
const changes = [
  {
    name: "Ethereal Kingdoms",
    artistId: 9563419,
    from: { "source.config.startDate": null },
    to: {
      "dataSources.$[source].config.startDate": new Date(
        "2021-01-01T00:00+01:00",
      ),
    },
  },
  {
    name: "Vulvatorious",
    artistId: 10189431,
    from: { "source.config.startDate": null },
    to: {
      "dataSources.$[source].config.startDate": new Date(
        "2025-05-01T00:00+02:00",
      ),
    },
  },
  {
    name: "Liuwina",
    artistId: 10418182,
    from: {
      "source.config.startDate": new Date("2014-04-12T00:00+02:00"),
      "source.config.endDate": new Date("2014-04-14T00:00+02:00"),
    },
    to: {
      "dataSources.$[source].config.startDate": new Date(
        "2018-04-12T00:00+02:00",
      ),
      "dataSources.$[source].config.endDate": new Date(
        "2018-04-14T00:00+02:00",
      ),
    },
  },
];

export async function GET() {
  const user = await authUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const updated: Record<string, number> = {};
  for (const { name, artistId, from, to } of changes) {
    const { modifiedCount } = await Users.updateOne(
      { _id: new ObjectId(user.id) },
      { $set: { ...to, "dataSources.$[source].updatedAt": new Date() } },
      {
        arrayFilters: [
          {
            "source.source": DataSource.Songkick,
            "source.config.artistId": artistId,
            ...from,
          },
        ],
      },
    );
    updated[name] = modifiedCount;
  }

  return Response.json(updated);
}
