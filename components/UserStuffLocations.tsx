import { ObjectId } from "mongodb";
import { authUser } from "../auth";
import { Locations } from "../models/location.server";
import { omit } from "../utils";
import UserStuffLocationsForm from "./UserStuffLocationsForm";

/** The user's locations to edit, or just the one with `locationId` */
export default async function UserStuffLocations({
  locationId,
}: {
  locationId?: string;
} = {}) {
  const user = await authUser();
  const locations = user
    ? await Locations.find(
        {
          userId: user.id,
          ...(locationId ? { _id: new ObjectId(locationId) } : {}),
        },
        { sort: { name: 1 } },
      ).toArray()
    : [];

  return (
    <UserStuffLocationsForm
      user={user}
      locationId={locationId}
      locations={locations?.map((document) => ({
        ...omit(document, "_id"),
        id: document._id.toString(),
      }))}
    />
  );
}
