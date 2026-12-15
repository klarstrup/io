import { authUser } from "../auth";
import { getSleepSchedule } from "../models/goalSleep";
import { getUserSleepStats } from "../models/goalSleep.server";
import UserStuffSleepGoalForm from "./UserStuffSleepGoalForm";

export default async function UserStuffSleepGoal() {
  const user = await authUser();

  if (!user) return null;

  return (
    <UserStuffSleepGoalForm
      sleepSchedule={getSleepSchedule(user)}
      stats={await getUserSleepStats(user)}
    />
  );
}
