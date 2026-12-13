import { authUser } from "../../../auth";
import { geocodeLocation } from "../../../models/geocode.server";
import { toPoint } from "../../../models/location";
import { Locations } from "../../../models/location.server";

// OpenStreetMap is asked once a second, a few times for some locations
export const maxDuration = 300;

/**
 * Finds the user's locations on the map, from their known addresses or else
 * their names, and lists what each was matched to so that wrong matches can be
 * corrected on the locations page. Running this again only looks up the
 * locations that are still missing.
 */
export async function GET() {
  const user = await authUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const locations = await Locations.find({
    userId: user.id,
    deletedAt: { $exists: false },
    point: { $in: [null] },
  }).toArray();

  const results: Record<string, string | null> = {};
  for (const location of locations) {
    const found = await geocodeLocation(location);
    results[location.name] = found && `${found.query} → ${found.label}`;
    if (!found) continue;

    await Locations.updateOne(
      { _id: location._id },
      { $set: { point: toPoint(found) } },
    );
  }

  return Response.json(results);
}
