import { ObjectId } from "mongodb";
import { Suspense } from "react";
import { authUser } from "../../../../auth";
import { ModalNote } from "../../../../components/Modal";
import { SignIn } from "../../../../components/SignIn";
import UserStuffLocations from "../../../../components/UserStuffLocations";
import type { GQWorkout } from "../../../../graphql.generated/graphql";
import { Locations } from "../../../../models/location.server";
import { MaterializedWorkoutsView } from "../../../../models/workout.server";
import WorkoutEntry from "../../WorkoutEntry";
import { LocationTodos } from "./LocationTodos";

export default async function DiaryExercise({
  locationId,
}: {
  locationId: string;
}) {
  const user = await authUser();

  if (!user) return <SignIn />;

  const location = ObjectId.isValid(locationId)
    ? await Locations.findOne({
        _id: new ObjectId(locationId),
        userId: user.id,
      })
    : null;

  if (!location) return <ModalNote>You don’t have this location</ModalNote>;

  const allWorkoutsOfLocation = await MaterializedWorkoutsView.find(
    { userId: user.id, locationId, deletedAt: { $exists: false } },
    { sort: { workedOutAt: -1 } },
  ).toArray();

  return (
    <>
      <h1 className="text-2xl font-semibold">
        <span className="text-gray-300">Location:</span> {location.name}
      </h1>
      <Suspense>
        <UserStuffLocations locationId={locationId} />
      </Suspense>
      <Suspense>
        <LocationTodos locationId={locationId} />
      </Suspense>
      <div className="mt-4 flex items-center gap-2">
        <h2 className="text-xl font-semibold">Workouts</h2>
      </div>
      <ul
        style={{
          display: "grid",
          gap: "8px 4px",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        }}
      >
        {allWorkoutsOfLocation.map((workout) => (
          <li key={workout.id} className="min-h-full">
            <WorkoutEntry
              showDate
              showLocation={false}
              workout={workout as unknown as GQWorkout}
              location={location}
            />
          </li>
        ))}
        {allWorkoutsOfLocation.length ? null : <li>No workouts yet</li>}
      </ul>
    </>
  );
}
