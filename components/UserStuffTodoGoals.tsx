import { authUser } from "../auth";
import {
  getTodoScheduleHistories,
  getUserTodoScheduleSuggestions,
} from "../models/todoSchedules.server";
import UserStuffTodoGoalsForm from "./UserStuffTodoGoalsForm";

export default async function UserStuffTodoGoals() {
  const user = await authUser();

  if (!user) return null;

  const todoSchedules = (user.todoSchedules ?? []).filter(
    (schedule) => !schedule.exerciseProgram,
  );
  const [histories, suggestions] = await Promise.all([
    getTodoScheduleHistories(
      user.id,
      todoSchedules.map(({ id }) => id),
    ),
    getUserTodoScheduleSuggestions(user),
  ]);

  return (
    <UserStuffTodoGoalsForm
      userId={user.id}
      todoSchedules={todoSchedules}
      histories={histories}
      suggestions={suggestions}
    />
  );
}
