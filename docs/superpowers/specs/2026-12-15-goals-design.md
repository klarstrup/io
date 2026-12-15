# Goals: exercise schedules and repeating todos as one thing

## Intent

A goal is the overarching term for anything done repeatedly (todos, chores,
practice, exercise) and for how well its target frequency is kept to. Exercise
schedules already work this way. Chores and practice don't: "practice
vulvatorious" has been added as a new todo by hand 8 times, "vacuum" 7 times.
Goals make those come back by themselves, and show how well every goal is
kept to in one place.

## Goals

- A todo goal: a name and a target frequency ("vacuum, every 7 days"), which
  can be turned off.
- When a todo goal is due, it shows in the diary as a todo to tick off.
- Ticking it off records a completed todo on that day, and it's next due the
  target frequency after that.
- A Goals page lists exercise goals and todo goals, each with its adherence.
- Adherence is the measure the workout schedules table shows today: how many
  times it was done in the last month and quarter, against how many times the
  target frequency asks for ("86% 1M / 92% 1Q").
- Past behaviour seeds goals. Todos already done repeatedly are suggested as
  goals, both as a starter set and when a new todo goal is added. Creating a
  goal counts the past completed todos with its name as its history.

## Non-goals

- Any change to how exercise goals progress (weights, reps, increments,
  deloads) or what counts as doing one (a logged workout with the exercise).
- Repeating on fixed calendar days ("every Monday"). Every goal is due its
  target frequency after it was last done.
- Locations for todo goals.
- Changing one-off todos.

## Anti-goals

- Moving or reshaping the existing 22 exercise schedules. They must keep
  working without a migration.
- A second adherence measure that disagrees with the one on the schedules
  table today.
- Anything that changes how due sets snooze, drag or move location, including
  their instant (optimistic) updates.

## Constraints

- Schedules live in `user.todoSchedules` (`ITodoSchedule` in models/user.ts);
  `exerciseProgram` is already optional. Better Auth exposes `todoSchedules`
  as a user field (auth.ts), so the field's name and shape stay.
- Todos are VTODO documents in `ical_events`, made by `createTodo`
  (graphql.ts).
- Every todo there today is made in the diary (`_io_source: "self"`).
- The due rule exercises use is `computeNextSetFromWorkout`
  (models/workout.server.tsx): last done + frequency; never done counts as
  due now; a later snooze wins; never earlier than now.

## Approaches

1. **Build on the existing schedules (chosen).** A schedule without an
   `exerciseProgram` is a todo goal. Goal todo goals are worked out beside due
   sets, and ticking one off saves a completed todo tagged with its schedule.
   No data moves. The code keeps saying "schedule" where the app says "goal".
2. A new `goals` collection the exercise schedules move into. It's the
   cleanest model, but means a migration and rewriting everything that reads
   `todoSchedules`, which is too much risk for a name.
3. iCalendar repeat rules on todos. These repeat on fixed calendar days and
   give no adherence measure, so they work against what a goal is.

Approach 1 was chosen because it delivers the feature with the least churn
and the naming gap is invisible in the app.

## Design

### Model

- A todo goal is an `ITodoSchedule` with no `exerciseProgram`: `id`, `name`,
  `frequency`, `enabled`, `snoozedUntil`. `locationId` and `nextSetLocation`
  stay unset.
- A completed todo from a todo goal is a VTODO with `summary` = the goal's
  name, `completed` = when it was ticked, and a new field
  `_io_todoScheduleId` = the goal's id.
- The goal's history is the completed, undeleted VTODOs with its
  `_io_todoScheduleId`. Add an index on
  `{ _io_userId: 1, _io_todoScheduleId: 1, completed: -1 }`.
- When a todo goal is created, and only then, the user's completed VTODOs
  get its `_io_todoScheduleId` if all of these hold:
  - their `summary` matches the goal's name (see Name matching);
  - they don't already have a `_io_todoScheduleId`.

  After that, only ticks from the goal count. A todo added by hand later
  with a matching name doesn't count, and neither does renaming the goal.

- Two todo goals can't have matching names.

### Name matching

Names match a little loosely, so "Pack monners", "Pack 2 monners" and
"Pack 2 monner" are one thing. Two names match when their match keys are
equal. A name's match key is made in these steps:

1. Normalize it (NFKC) and lowercase it.
2. Turn everything that isn't a letter, a digit or whitespace into a space.
   Letters include non-English ones, so "dødnavn" stays intact.
3. Split it into words.
4. Drop words that are only digits, like the "2" in "pack 2 monners".
5. Trim common English endings from each word:
   - "ing" from words longer than 5 letters;
   - "ed" from words longer than 4;
   - "ies" to "y";
   - "es" after s, x, z, ch or sh;
   - a final "s" unless it's "ss".
6. Join the words with single spaces.

The key is only for matching and is never shown. Todos whose summary has
more than one line (a checklist pasted into a todo) are never matched.

### When a todo goal is due

- The same rule as exercises: last done (the latest `completed` in its
  history) + frequency. Never done counts as due now.
- A snooze later than the last time it was done wins, and it's never due
  earlier than now.
- Implement it so that exercises and todos can't drift apart, ideally by
  sharing the part of `computeNextSetFromWorkout` that turns "last done,
  frequency, snooze" into `dueOn`.
- A turned-off goal is never due.

### In the diary

- A new journal entry type, `GoalTodo` (GraphQL
  `type GoalTodo implements JournalEntry`).
  - Its id is `goal-` + the goal's id, like `NextSet`'s `next-` prefix.
  - Its fields are `dueOn`, `lastDoneAt` and `todoSchedule`.
  - Add it to `journalEntryTypes`, and to the `getUserJournalEntries` cases
    next to `NextSet`. It's only in the future, like next sets.
- It shows where due sets show, on the day it's due. It looks like a todo
  with an unticked box and a small mark that it comes from a goal. When it
  has slipped, it says "2x overdue" the way due sets do.
- It can be snoozed and dragged to another day like a due set, and that sets
  the goal's `snoozedUntil`.
- Ticking it calls a new mutation, `completeTodoSchedule(input: { todoScheduleId, completedAt })`. It inserts the completed VTODO and returns
  the new `Todo` and the goal's next `GoalTodo` (or null).
  - The optimistic response removes the due entry and adds the completed
    todo, so the tick shows instantly.
  - It notifies other screens the way other mutations do.
- A due entry shown on a later day can be ticked early. It's recorded as
  done when ticked.
- Dragging it into the past records it as done at the time it's dropped at.
- The completed todo is an ordinary todo afterwards. Deleting it removes it
  from the history, so the goal falls due again by the same rule. Unticking it
  deletes it, so that it isn't left over next to the goal. Dragging it into the
  future is unticking it and snoozing the goal until then.

### Goals page

- /user/goals replaces /user/workout-schedules. The old path redirects (a
  `redirects` entry in next.config.mjs), and the ⚙️ link in
  app/user/UserLayoutLinks.tsx and the screenshot test's route list point to
  the new path.
- Exercise goals: the existing schedules table, looking and working as before.
- Todo goals: the same table, edit form and frequency choices as the exercise
  goals, sharing their code in components/ScheduleTable.tsx, plus deleting.
  - New server actions in app/diary/actions.tsx mirror
    `createUserExerciseSchedule` and `updateUserExerciseSchedule`.
  - Deleting a goal leaves its completed todos in the diary.
- Adherence for todo goals uses the same formula as the table: completions in
  the last month (and quarter), divided by the days in that period times one
  over the frequency.

### Suggestions from past todos

- A suggestion is a group of completed todos with the same match key (see
  Name matching), done 3 or more times, whose key isn't already a todo
  goal's.
  - It's named after the group's most common spelling.
  - Below 3, the user's history is mostly one-offs ("bring camera", a job
    application).
  - Today this gives Pack monners (9, from five spellings, typical gap 4
    days), Practice Vulvatorious (8, 20 days) and Vacuum (7, 51 days).
- Each suggestion has the times done and a suggested frequency.
  - The frequency is the median gap between its completions, rounded to
    whole days, at least 1.
  - It describes past behaviour, not a target: vacuum's is 51 days. It's
    only the starting value, edited before or after adding.
- They're the options of the "Add todo goal..." box under the table, with the
  times done. Picking one creates the goal with that name and frequency, links
  its history as above, and opens it for editing. "All N of these" creates the
  starter set. Typing another name creates a weekly goal.
- The list is worked out on request from the todos; nothing about it is
  stored.

### Unchanged on purpose

Everything that filters `todoSchedules` to those with an `exerciseProgram`
keeps doing so: next sets, the exercise schedule fields, unsnoozing after a
workout, and setting a due set's location. Todo goals never reach that code.

## Left to the builder

- Whether todo goals get their own snooze and unsnooze mutations, or the
  existing ones are generalised. The exercise mutations' payloads and
  optimistic updates (`__tests__/snoozeOptimistic.spec.ts`) must not change.
- Where the shared due rule lives, and the `GoalTodo` card's exact markup,
  following `DiaryAgendaDayDueSet` and `DiaryAgendaDayTodo`.
- Whether adherence for todo goals is a GraphQL field or counted on the page.
