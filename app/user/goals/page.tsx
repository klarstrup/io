import UserStuffSleepGoal from "../../../components/UserStuffSleepGoal";
import UserStuffTodoGoals from "../../../components/UserStuffTodoGoals";
import UserStuffWorkoutSchedule from "../../../components/UserStuffWorkoutSchedule";

export default function UserGoalsPage() {
  return (
    <div className="flex flex-col gap-6">
      <UserStuffSleepGoal />
      <UserStuffTodoGoals />
      <UserStuffWorkoutSchedule />
    </div>
  );
}
