import { ObjectId } from "mongodb";
import { authUser } from "../../../auth";
import { Users } from "../../../models/user.server";

export const maxDuration = 45;

/**
 * Exercise schedules snoozed from the workout form had their snoozedUntil
 * stored as a string (see snoozeUserExerciseSchedule), which turns back into
 * the Date it should be. Running this again changes nothing.
 */
export async function GET() {
  const user = await authUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { modifiedCount } = await Users.updateOne(
    {
      _id: new ObjectId(user.id),
      "todoSchedules.snoozedUntil": { $type: "string" },
    },
    [
      {
        $set: {
          todoSchedules: {
            $map: {
              input: "$todoSchedules",
              as: "schedule",
              in: {
                $cond: [
                  { $eq: [{ $type: "$$schedule.snoozedUntil" }, "string"] },
                  {
                    $mergeObjects: [
                      "$$schedule",
                      { snoozedUntil: { $toDate: "$$schedule.snoozedUntil" } },
                    ],
                  },
                  "$$schedule",
                ],
              },
            },
          },
        },
      },
    ],
  );

  return Response.json({ modifiedCount });
}
