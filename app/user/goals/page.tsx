import { authUser } from "../../../auth";
import { SignIn } from "../../../components/SignIn";
import UserStuffSleepGoal from "../../../components/UserStuffSleepGoal";
import UserStuffTodoGoals from "../../../components/UserStuffTodoGoals";
import UserStuffWorkoutSchedule from "../../../components/UserStuffWorkoutSchedule";

export default async function UserGoalsPage() {
  if (!(await authUser())) return <SignIn />;

  return (
    <div className="flex flex-col gap-6">
      <UserStuffSleepGoal />
      <UserStuffTodoGoals />
      <UserStuffWorkoutSchedule />
    </div>
  );
}
