/* eslint-disable */
import type { GraphQLResolveInfo, GraphQLScalarType, GraphQLScalarTypeConfig } from 'graphql';
import type { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) =>
  | Promise<TResult>
  | TResult
  | (NonNullable<TResult> extends readonly (infer TItem)[]
      ? AsyncIterable<TItem>
      : never)
export type Omit<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>;
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CompleteTodoScheduleInput = {
  completedAt: Date;
  /** The id its completed todo gets, so that sending it again doesn't make another */
  todoId: string | number;
  todoScheduleId: string | number;
};

export type CreateEventInput = {
  data: EventInput;
  /** The calendar to make it in */
  dataSourceId: string | number;
  /** How it repeats, like FREQ=WEEKLY;INTERVAL=2 */
  recurrence?: string | null | undefined;
};

export type CreateTodoInput = {
  data: TodoInput;
  /** The id it gets, for it to be changed before it's been created */
  id?: string | number | null | undefined;
};

export type CreateWorkoutDataExercisesInput = {
  comment?: string | null | undefined;
  displayName?: string | null | undefined;
  exerciseId: number;
  id: string | number;
  sets: Array<CreateWorkoutDataWorkoutSetInput>;
};

export type CreateWorkoutDataInput = {
  exercises: Array<CreateWorkoutDataExercisesInput>;
  locationId?: string | null | undefined;
  source?: string | null | undefined;
  workedOutAt: Date;
};

export type CreateWorkoutDataWorkoutSetInput = {
  comment?: string | null | undefined;
  createdAt?: Date | null | undefined;
  id: string | number;
  inputs: Array<CreateWorkoutDataWorkoutSetInputInput>;
  meta?: Array<CreateWorkoutDataWorkoutSetMetaInput> | null | undefined;
  updatedAt?: Date | null | undefined;
};

export type CreateWorkoutDataWorkoutSetInputInput = {
  assistType?: string | null | undefined;
  unit?: string | null | undefined;
  value?: number | null | undefined;
};

export type CreateWorkoutDataWorkoutSetMetaInput = {
  key: string;
  value: string;
};

export type CreateWorkoutInput = {
  data: CreateWorkoutDataInput;
};

export type DeleteEventInput = {
  id: string | number;
  isTellingGuests?: boolean | null | undefined;
  scope?: EventScope | null | undefined;
  version: string;
};

/** What isn't given is left as it is */
export type EventInput = {
  description?: string | null | undefined;
  /** The last day itself, for an all-day event */
  end?: string | null | undefined;
  location?: string | null | undefined;
  /** Like 2026-12-16T09:00, or 2026-12-16 for an all-day event */
  start?: string | null | undefined;
  summary?: string | null | undefined;
  /** That the times are in, the user's if it isn't given */
  timeZone?: string | null | undefined;
  /** TRANSPARENT or OPAQUE */
  transparency?: string | null | undefined;
};

/** Which occurrences of a repeating event a change is for */
export type EventScope =
  | 'ALL'
  /** It and those after it */
  | 'FOLLOWING'
  | 'ONE';

export type IntervalInput = {
  end: Date;
  start: Date;
};

export type RespondToEventInput = {
  id: string | number;
  isSeries?: boolean | null | undefined;
  /** accepted, tentative or declined */
  response: string;
};

export type SetEventCountdownInput = {
  /** What its chip shows, an emoji or up to four letters, null for the usual one. Left as it is when not given. */
  emoji?: string | null | undefined;
  id: string | number;
  isCountedDown: boolean;
};

export type SetNextSetLocationInput = {
  exerciseScheduleId: string | number;
  /** Where the set that's due is done instead; none, or where it'd be done anyway, undoes that */
  locationId?: string | null | undefined;
};

export type SetTodoScheduleLocationInput = {
  /** Anywhere when left out */
  locationId?: string | null | undefined;
  todoScheduleId: string | number;
};

export type SnoozeExerciseScheduleInput = {
  exerciseScheduleId: string | number;
  snoozedUntil?: Date | null | undefined;
};

export type SnoozeTodoScheduleInput = {
  /** None unsnoozes it */
  snoozedUntil?: Date | null | undefined;
  todoScheduleId: string | number;
  /** A done todo of it to delete, for when it's snoozed instead of done */
  undoneTodoId?: string | number | null | undefined;
};

export type TodoInput = {
  completed?: Date | null | undefined;
  due?: Date | null | undefined;
  locationId?: string | null | undefined;
  summary?: string | null | undefined;
};

export type UnsnoozeExerciseScheduleInput = {
  exerciseScheduleId: string | number;
};

export type UpdateEventInput = {
  data: EventInput;
  id: string | number;
  /** Whether to email the guests about it */
  isTellingGuests?: boolean | null | undefined;
  /** Only itself if it isn't given */
  scope?: EventScope | null | undefined;
  /** The event's, for a change made elsewhere since not to be lost */
  version: string;
};

export type UpdateTodoInput = {
  data: TodoInput;
  id: string | number;
};

export type UpdateWorkoutDataExercisesInput = {
  comment?: string | null | undefined;
  displayName?: string | null | undefined;
  exerciseId: number;
  id: string | number;
  sets: Array<UpdateWorkoutDataWorkoutSetInput>;
};

export type UpdateWorkoutDataInput = {
  exercises: Array<UpdateWorkoutDataExercisesInput>;
  locationId?: string | null | undefined;
  source?: string | null | undefined;
  workedOutAt?: Date | null | undefined;
};

export type UpdateWorkoutDataWorkoutSetInput = {
  comment?: string | null | undefined;
  createdAt?: Date | null | undefined;
  id: string | number;
  inputs: Array<UpdateWorkoutDataWorkoutSetInputInput>;
  meta?: Array<UpdateWorkoutDataWorkoutSetMetaInput> | null | undefined;
  updatedAt?: Date | null | undefined;
};

export type UpdateWorkoutDataWorkoutSetInputInput = {
  assistType?: string | null | undefined;
  unit?: string | null | undefined;
  value?: number | null | undefined;
};

export type UpdateWorkoutDataWorkoutSetMetaInput = {
  key: string;
  value: string;
};

export type UpdateWorkoutInput = {
  data: UpdateWorkoutDataInput;
  id: string | number;
};

export type UpdateWorkoutWorkedOutAtDataInput = {
  workedOutAt: Date;
};

export type UpdateWorkoutWorkedOutAtInput = {
  data: UpdateWorkoutWorkedOutAtDataInput;
  id: string | number;
};

export type CalendarUserWorkoutsQueryVariables = Exact<{
  interval: IntervalInput;
}>;


export type CalendarUserWorkoutsQuery = { user: { __typename: 'User', id: string, workouts: Array<{ __typename: 'Workout', id: string, createdAt: Date, updatedAt: Date, workedOutAt: Date, location: { __typename: 'Location', id: string, createdAt: Date, updatedAt: Date, name: string, userId: string, boulderCircuits: Array<{ __typename: 'BoulderCircuit', id: string, holdColor: string | null, gradeEstimate: number | null, gradeRange: Array<number | null> | null, name: string, labelColor: string | null, hasZones: boolean | null, description: string | null, createdAt: Date, updatedAt: Date }> | null } | null, exercises: Array<{ __typename: 'WorkoutExercise', id: string, exerciseId: number, displayName: string | null, comment: string | null, exerciseInfo: { __typename: 'ExerciseInfo', id: number, aliases: Array<string>, name: string, isHidden: boolean, inputs: Array<{ __typename: 'ExerciseInfoInput', type: string, options: Array<{ __typename: 'WorkoutSetInputOption', value: string | null }> | null }>, tags: Array<{ __typename: 'ExerciseInfoTag', name: string, type: string }> | null }, sets: Array<{ __typename: 'WorkoutSet', id: string, comment: string | null, createdAt: Date | null, updatedAt: Date | null, inputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }>, meta: Array<{ __typename: 'WorkoutSetMeta', key: string, value: string }> | null }> }> }> | null, foodEntries: Array<{ __typename: 'FoodEntry', id: string, datetime: Date, type: string | null, mealName: string | null, servings: number | null, food: { __typename: 'Food', id: string, description: string, servingSizes: Array<{ __typename: 'ServingSize', value: number, unit: string, nutritionMultiplier: number }> | null }, servingSize: { __typename: 'ServingSize', value: number, unit: string, nutritionMultiplier: number } | null, nutritionalContents: { __typename: 'NutritionalContents', protein: number | null, energy: { __typename: 'CaloriesUnit', value: number, unit: string } } | null }> | null } | null };

export type GetLatestWeightEntryQueryVariables = Exact<{ [key: string]: never; }>;


export type GetLatestWeightEntryQuery = { user: { __typename: 'User', id: string, timeZone: string | null, pastBusynessFraction: number | null, futureBusynessFraction: number | null, availableBalance: number | null, weightTimeSeries: Array<{ __typename: 'FloatTimeSeriesEntry', timestamp: Date, value: number }> | null, sleepDebtFractionTimeSeries: Array<{ __typename: 'FloatTimeSeriesEntry', timestamp: Date, value: number }> | null, fatRatioTimeSeries: Array<{ __typename: 'FloatTimeSeriesEntry', timestamp: Date, value: number }> | null, withingsSources: Array<{ __typename: 'UserDataSource', id: string, url: string | null }> | null, weatherSources: Array<{ __typename: 'UserDataSource', id: string, config: unknown }> | null, countdownEvents: Array<{ __typename: 'Event', id: string, summary: string | null, start: Date, countdownEmoji: string | null }> | null } | null };

export type GetInboxEmailCountQueryVariables = Exact<{ [key: string]: never; }>;


export type GetInboxEmailCountQuery = { user: { __typename: 'User', id: string, inboxEmailCount: number | null } | null };

export type UserLocationsDocumentQueryVariables = Exact<{ [key: string]: never; }>;


export type UserLocationsDocumentQuery = { user: { __typename: 'User', id: string, timeZone: string | null, canEditCalendars: boolean | null, locations: Array<{ __typename: 'Location', id: string, createdAt: Date, updatedAt: Date, name: string, userId: string, knownAddresses: Array<string> | null, latitude: number | null, longitude: number | null, mostRecentVisit: Date | null, nightCount: number | null, boulderCircuits: Array<{ __typename: 'BoulderCircuit', id: string, holdColor: string | null, gradeEstimate: number | null, gradeRange: Array<number | null> | null, name: string, labelColor: string | null, hasZones: boolean | null, description: string | null, createdAt: Date, updatedAt: Date }> | null }> | null } | null };

export type UserJournalEntriesQueryVariables = Exact<{
  after?: string | null | undefined;
  before?: string | null | undefined;
  on?: string | null | undefined;
  type?: string | null | undefined;
  types?: Array<string> | null | undefined;
  includeSpanning?: boolean | null | undefined;
}>;


export type UserJournalEntriesQuery = { user: { __typename: 'User', id: string, journalEntries: { __typename: 'JournalEntriesConnection', pageInfo: { __typename: 'PageInfo', hasNextPage: boolean, hasPreviousPage: boolean, startCursor: string | null, endCursor: string | null }, nodes: Array<
        | { __typename: 'Achievement', id: string, name: string, gameName: string, description: string | null, icon: string, gameIcon: string, unlockedAt: Date, globalPercentage: number | null, url: string | null }
        | { __typename: 'Delivery', id: string, timestamp: Date, status: string, from: string, url: string | null }
        | { __typename: 'Event', id: string, created: Date | null, summary: string | null, start: Date, end: Date, datetype: string, location: string | null, url: string | null, transparency: string | null, description: string | null, dataSourceIds: Array<string> | null, seriesId: string | null, isOrganizer: boolean | null, version: string | null, response: string | null, guests: Array<{ __typename: 'EventGuest', name: string, response: string, isSelf: boolean }> | null }
        | { __typename: 'GoalSet', id: string, lastWorkedOutAt: Date | null, dueOn: Date, exerciseId: number, successful: boolean | null, nextWorkingSets: number | null, locationId: string | null, usualLocationId: string | null, nextWorkingSetInputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }> | null, effortChange: { __typename: 'WorkoutSetInput', unit: string | null, value: number | null } | null, exerciseSchedule: { __typename: 'ExerciseSchedule', id: string, exerciseId: number, enabled: boolean, increment: number | null, workingSets: number | null, workingReps: number | null, deloadFactor: number | null, baseWeight: number | null, snoozedUntil: Date | null, locationId: string | null, exerciseInfo: { __typename: 'ExerciseInfo', id: number, aliases: Array<string>, name: string, isHidden: boolean, inputs: Array<{ __typename: 'ExerciseInfoInput', type: string, options: Array<{ __typename: 'WorkoutSetInputOption', value: string | null }> | null }>, tags: Array<{ __typename: 'ExerciseInfoTag', name: string, type: string }> | null }, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } } }
        | { __typename: 'GoalTodo', id: string, lastDoneAt: Date | null, dueOn: Date, todoSchedule: { __typename: 'TodoSchedule', id: string, name: string, enabled: boolean, snoozedUntil: Date | null, locationId: string | null, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } } }
        | { __typename: 'Meal', id: string, datetime: Date, url: string | null, location: string | null, foodEntries: Array<{ __typename: 'FoodEntry', id: string, datetime: Date, food: { __typename: 'Food', id: string, description: string } }> }
        | { __typename: 'Sleep', id: string, startedAt: Date, endedAt: Date, totalSleepTime: number, deviceId: string | null, idealStartedAt: Date | null, idealEndedAt: Date | null, locationId: string | null, address: string | null, plan: { __typename: 'SleepPlan', summary: string, start: Date, travelSeconds: number, getReadySeconds: number, placeLocationId: string | null, address: string | null, originLocationId: string | null } | null }
        | { __typename: 'Todo', id: string, created: Date | null, summary: string | null, due: Date | null, completed: Date | null, todoScheduleId: string | null, locationId: string | null }
        | { __typename: 'Trip', id: string, start: Date, end: Date, legs: Array<{ __typename: 'TripLeg', start: Date, end: Date, from: string, to: string, fromLatitude: number, fromLongitude: number, toLatitude: number, toLongitude: number, mode: string, badgeColor: string, badgeTextColor: string, badgeText: string }> }
        | { __typename: 'Workout', id: string, createdAt: Date, updatedAt: Date, workedOutAt: Date, materializedAt: Date | null, locationId: string | null, source: string | null, exercises: Array<{ __typename: 'WorkoutExercise', id: string, exerciseId: number, displayName: string | null, comment: string | null, setPRs: Array<{ __typename: 'WorkoutSetPRs', allTimePR: boolean, oneYearPR: boolean, threeMonthPR: boolean }> | null, exerciseInfo: { __typename: 'ExerciseInfo', id: number, aliases: Array<string>, name: string, isHidden: boolean, inputs: Array<{ __typename: 'ExerciseInfoInput', type: string, options: Array<{ __typename: 'WorkoutSetInputOption', value: string | null }> | null }>, tags: Array<{ __typename: 'ExerciseInfoTag', name: string, type: string }> | null }, sets: Array<{ __typename: 'WorkoutSet', id: string, comment: string | null, createdAt: Date | null, updatedAt: Date | null, inputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }>, meta: Array<{ __typename: 'WorkoutSetMeta', key: string, value: string }> | null }> }> }
      > } } | null };

export type CreateTodoMutationVariables = Exact<{
  input: CreateTodoInput;
}>;


export type CreateTodoMutation = { createTodo: { __typename: 'CreateTodoPayload', todo: { __typename: 'Todo', id: string, created: Date | null, summary: string | null, due: Date | null, completed: Date | null, todoScheduleId: string | null, locationId: string | null } | null } | null };

export type CachedUserIdQueryVariables = Exact<{ [key: string]: never; }>;


export type CachedUserIdQuery = { user: { __typename: 'User', id: string } | null };

export type DiaryAgendaDayDayBacklogTodosQueryVariables = Exact<{ [key: string]: never; }>;


export type DiaryAgendaDayDayBacklogTodosQuery = { user: { __typename: 'User', id: string, timeZone: string | null, todos: Array<{ __typename: 'Todo', id: string, created: Date | null, due: Date | null, completed: Date | null, summary: string | null, locationId: string | null }> | null } | null };

export type SnoozeExerciseScheduleMutationVariables = Exact<{
  input: SnoozeExerciseScheduleInput;
}>;


export type SnoozeExerciseScheduleMutation = { snoozeExerciseSchedule: { __typename: 'SnoozeExerciseSchedulePayload', exerciseSchedule: { __typename: 'ExerciseSchedule', id: string, exerciseId: number, enabled: boolean, increment: number | null, workingSets: number | null, workingReps: number | null, deloadFactor: number | null, baseWeight: number | null, snoozedUntil: Date | null, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null }, nextSet: { __typename: 'GoalSet', id: string, lastWorkedOutAt: Date | null, dueOn: Date, exerciseId: number, successful: boolean | null, nextWorkingSets: number | null, nextWorkingSetInputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }> | null, exerciseSchedule: { __typename: 'ExerciseSchedule', id: string, exerciseId: number, enabled: boolean, increment: number | null, workingSets: number | null, workingReps: number | null, deloadFactor: number | null, baseWeight: number | null, snoozedUntil: Date | null, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } } } | null } | null } | null };

export type UnsnoozeExerciseScheduleMutationVariables = Exact<{
  input: UnsnoozeExerciseScheduleInput;
}>;


export type UnsnoozeExerciseScheduleMutation = { unsnoozeExerciseSchedule: { __typename: 'UnsnoozeExerciseSchedulePayload', exerciseSchedule: { __typename: 'ExerciseSchedule', id: string, exerciseId: number, enabled: boolean, increment: number | null, workingSets: number | null, workingReps: number | null, deloadFactor: number | null, baseWeight: number | null, snoozedUntil: Date | null, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null }, nextSet: { __typename: 'GoalSet', id: string, lastWorkedOutAt: Date | null, dueOn: Date, exerciseId: number, successful: boolean | null, nextWorkingSets: number | null, nextWorkingSetInputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }> | null, exerciseSchedule: { __typename: 'ExerciseSchedule', id: string, exerciseId: number, enabled: boolean, increment: number | null, workingSets: number | null, workingReps: number | null, deloadFactor: number | null, baseWeight: number | null, snoozedUntil: Date | null, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } } } | null } | null } | null };

export type SetNextSetLocationMutationVariables = Exact<{
  input: SetNextSetLocationInput;
}>;


export type SetNextSetLocationMutation = { setNextSetLocation: { __typename: 'SetNextSetLocationPayload', exerciseSchedule: { __typename: 'ExerciseSchedule', id: string, locationId: string | null, nextSet: { __typename: 'GoalSet', id: string, locationId: string | null, usualLocationId: string | null } | null } | null } | null };

export type CompleteTodoScheduleMutationVariables = Exact<{
  input: CompleteTodoScheduleInput;
}>;


export type CompleteTodoScheduleMutation = { completeTodoSchedule: { __typename: 'CompleteTodoSchedulePayload', todo: { __typename: 'Todo', id: string, created: Date | null, due: Date | null, completed: Date | null, summary: string | null, todoScheduleId: string | null, locationId: string | null }, goalTodo: { __typename: 'GoalTodo', id: string, lastDoneAt: Date | null, dueOn: Date, todoSchedule: { __typename: 'TodoSchedule', id: string, name: string, enabled: boolean, snoozedUntil: Date | null, locationId: string | null, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } } } | null } | null };

export type SetTodoScheduleLocationMutationVariables = Exact<{
  input: SetTodoScheduleLocationInput;
}>;


export type SetTodoScheduleLocationMutation = { setTodoScheduleLocation: { __typename: 'SetTodoScheduleLocationPayload', goalTodo: { __typename: 'GoalTodo', id: string, todoSchedule: { __typename: 'TodoSchedule', id: string, locationId: string | null } } | null } | null };

export type SnoozeTodoScheduleMutationVariables = Exact<{
  input: SnoozeTodoScheduleInput;
}>;


export type SnoozeTodoScheduleMutation = { snoozeTodoSchedule: { __typename: 'SnoozeTodoSchedulePayload', goalTodo: { __typename: 'GoalTodo', id: string, lastDoneAt: Date | null, dueOn: Date, todoSchedule: { __typename: 'TodoSchedule', id: string, name: string, enabled: boolean, snoozedUntil: Date | null, locationId: string | null, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } } } | null } | null };

export type DiaryWeatherQueryVariables = Exact<{
  at: Date;
  geohash?: string | null | undefined;
}>;


export type DiaryWeatherQuery = { user: { __typename: 'User', id: string, weather: { __typename: 'Weather', startTime: Date, weatherCode: number | null, temperatureApparent: number | null, precipitationIntensity: number | null, precipitationProbability: number | null } | null } | null };

export type OnThisDayQueryVariables = Exact<{
  date: string;
}>;


export type OnThisDayQuery = { user: { __typename: 'User', id: string, onThisDay: { __typename: 'OnThisDay', date: string, years: Array<{ __typename: 'OnThisDayYear', date: string, exerciseIds: Array<number>, events: Array<string> }> } | null } | null };

export type UserSleepScheduleQueryVariables = Exact<{ [key: string]: never; }>;


export type UserSleepScheduleQuery = { user: { __typename: 'User', id: string, sleepSchedule: { __typename: 'SleepSchedule', bedtimes: Array<number>, sleepMinutes: number, getReadyMinutes: number } } | null };

export type DiaryAgendaDayTodoFragment = { __typename: 'Todo', id: string, created: Date | null, due: Date | null, completed: Date | null, summary: string | null, todoScheduleId: string | null, locationId: string | null } & { ' $fragmentName'?: 'DiaryAgendaDayTodoFragment' };

export type UpdateTodoMutationVariables = Exact<{
  input: UpdateTodoInput;
}>;


export type UpdateTodoMutation = { updateTodo: { __typename: 'UpdateTodoPayload', todo: { __typename: 'Todo', id: string, created: Date | null, due: Date | null, completed: Date | null, summary: string | null, todoScheduleId: string | null, locationId: string | null } | null } | null };

export type DeleteTodoMutationVariables = Exact<{
  id: string;
}>;


export type DeleteTodoMutation = { deleteTodo: string | null };

export type CreateEventMutationVariables = Exact<{
  input: CreateEventInput;
}>;


export type CreateEventMutation = { createEvent: string | null };

export type UpdateEventMutationVariables = Exact<{
  input: UpdateEventInput;
}>;


export type UpdateEventMutation = { updateEvent: { __typename: 'UpdateEventPayload', event: { __typename: 'Event', id: string, created: Date | null, summary: string | null, start: Date, end: Date, datetype: string, location: string | null, url: string | null, transparency: string | null, description: string | null, dataSourceIds: Array<string> | null, seriesId: string | null, isOrganizer: boolean | null, version: string | null, response: string | null, guests: Array<{ __typename: 'EventGuest', name: string, response: string, isSelf: boolean }> | null } | null } | null };

export type DeleteEventMutationVariables = Exact<{
  input: DeleteEventInput;
}>;


export type DeleteEventMutation = { deleteEvent: string | null };

export type UserTodoSchedulesQueryVariables = Exact<{ [key: string]: never; }>;


export type UserTodoSchedulesQuery = { user: { __typename: 'User', id: string, todoSchedules: Array<{ __typename: 'TodoSchedule', id: string, name: string, enabled: boolean, snoozedUntil: Date | null, locationId: string | null, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } }> | null } | null };

export type RespondToEventMutationVariables = Exact<{
  input: RespondToEventInput;
}>;


export type RespondToEventMutation = { respondToEvent: { __typename: 'UpdateEventPayload', event: { __typename: 'Event', id: string, created: Date | null, summary: string | null, start: Date, end: Date, datetype: string, location: string | null, url: string | null, transparency: string | null, description: string | null, dataSourceIds: Array<string> | null, seriesId: string | null, isOrganizer: boolean | null, version: string | null, response: string | null, guests: Array<{ __typename: 'EventGuest', name: string, response: string, isSelf: boolean }> | null } | null } | null };

export type CountdownEventsQueryVariables = Exact<{ [key: string]: never; }>;


export type CountdownEventsQuery = { user: { __typename: 'User', id: string, countdownEvents: Array<{ __typename: 'Event', id: string, summary: string | null, start: Date, countdownEmoji: string | null }> | null } | null };

export type SetEventCountdownMutationVariables = Exact<{
  input: SetEventCountdownInput;
}>;


export type SetEventCountdownMutation = { setEventCountdown: { __typename: 'User', id: string, countdownEvents: Array<{ __typename: 'Event', id: string, summary: string | null, start: Date, countdownEmoji: string | null }> | null } | null };

export type JournalEntryQueryVariables = Exact<{
  type: string;
  id: string | number;
}>;


export type JournalEntryQuery = { user: { __typename: 'User', id: string, timeZone: string | null, canEditCalendars: boolean | null, journalEntry:
      | { __typename: 'Achievement', id: string, name: string, gameName: string, description: string | null, icon: string, gameIcon: string, unlockedAt: Date, globalPercentage: number | null, url: string | null }
      | { __typename: 'Delivery' }
      | { __typename: 'Event', id: string, created: Date | null, summary: string | null, start: Date, end: Date, datetype: string, location: string | null, url: string | null, transparency: string | null, description: string | null, dataSourceIds: Array<string> | null, seriesId: string | null, isOrganizer: boolean | null, version: string | null, response: string | null, guests: Array<{ __typename: 'EventGuest', name: string, response: string, isSelf: boolean }> | null }
      | { __typename: 'GoalSet' }
      | { __typename: 'GoalTodo' }
      | { __typename: 'Meal' }
      | { __typename: 'Sleep', id: string, deviceId: string | null, startedAt: Date, endedAt: Date, totalSleepTime: number }
      | { __typename: 'Todo', id: string, created: Date | null, summary: string | null, due: Date | null, completed: Date | null }
      | { __typename: 'Trip', id: string, start: Date, end: Date, legs: Array<{ __typename: 'TripLeg', start: Date, end: Date, from: string, to: string, fromLatitude: number, fromLongitude: number, toLatitude: number, toLongitude: number, mode: string, badgeColor: string, badgeTextColor: string, badgeText: string }> }
      | { __typename: 'Workout' }
     | null } | null };

export type UpdateWorkoutWorkedOutAtMutationVariables = Exact<{
  input: UpdateWorkoutWorkedOutAtInput;
}>;


export type UpdateWorkoutWorkedOutAtMutation = { updateWorkoutWorkedOutAt: { __typename: 'UpdateWorkoutPayload', workout: { __typename: 'Workout', id: string, createdAt: Date, updatedAt: Date, workedOutAt: Date, materializedAt: Date | null, locationId: string | null, source: string | null } | null } | null };

export type CachedGoalTodoFragment = { __typename: 'GoalTodo', id: string, lastDoneAt: Date | null, dueOn: Date, todoSchedule: { __typename: 'TodoSchedule', id: string, name: string, enabled: boolean, snoozedUntil: Date | null, locationId: string | null, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } } } & { ' $fragmentName'?: 'CachedGoalTodoFragment' };

export type CachedGoalSetFragment = { __typename: 'GoalSet', id: string, lastWorkedOutAt: Date | null, dueOn: Date, exerciseId: number, successful: boolean | null, nextWorkingSets: number | null, nextWorkingSetInputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }> | null, exerciseSchedule: { __typename: 'ExerciseSchedule', id: string, exerciseId: number, enabled: boolean, increment: number | null, workingSets: number | null, workingReps: number | null, deloadFactor: number | null, baseWeight: number | null, snoozedUntil: Date | null, exerciseInfo: { __typename: 'ExerciseInfo', id: number, aliases: Array<string>, name: string, isHidden: boolean, inputs: Array<{ __typename: 'ExerciseInfoInput', type: string, options: Array<{ __typename: 'WorkoutSetInputOption', value: string | null }> | null }>, tags: Array<{ __typename: 'ExerciseInfoTag', name: string, type: string }> | null }, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } } } & { ' $fragmentName'?: 'CachedGoalSetFragment' };

export type UpdateWorkoutForWorkoutFormMutationVariables = Exact<{
  input: UpdateWorkoutInput;
}>;


export type UpdateWorkoutForWorkoutFormMutation = { updateWorkout: { __typename: 'UpdateWorkoutPayload', workout: { __typename: 'Workout', id: string, createdAt: Date, updatedAt: Date, workedOutAt: Date, materializedAt: Date | null, locationId: string | null, source: string | null, exercises: Array<{ __typename: 'WorkoutExercise', id: string, exerciseId: number, displayName: string | null, comment: string | null, setPRs: Array<{ __typename: 'WorkoutSetPRs', allTimePR: boolean, oneYearPR: boolean, threeMonthPR: boolean }> | null, exerciseInfo: { __typename: 'ExerciseInfo', id: number, aliases: Array<string>, name: string, isHidden: boolean, inputs: Array<{ __typename: 'ExerciseInfoInput', type: string, options: Array<{ __typename: 'WorkoutSetInputOption', value: string | null }> | null }>, tags: Array<{ __typename: 'ExerciseInfoTag', name: string, type: string }> | null }, sets: Array<{ __typename: 'WorkoutSet', id: string, comment: string | null, createdAt: Date | null, updatedAt: Date | null, inputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }>, meta: Array<{ __typename: 'WorkoutSetMeta', key: string, value: string }> | null }> }> } | null } | null };

export type CreateWorkoutForWorkoutFormMutationVariables = Exact<{
  input: CreateWorkoutInput;
}>;


export type CreateWorkoutForWorkoutFormMutation = { createWorkout: { __typename: 'UpdateWorkoutPayload', workout: { __typename: 'Workout', id: string, createdAt: Date, updatedAt: Date, workedOutAt: Date, materializedAt: Date | null, locationId: string | null, source: string | null, exercises: Array<{ __typename: 'WorkoutExercise', id: string, exerciseId: number, displayName: string | null, comment: string | null, setPRs: Array<{ __typename: 'WorkoutSetPRs', allTimePR: boolean, oneYearPR: boolean, threeMonthPR: boolean }> | null, exerciseInfo: { __typename: 'ExerciseInfo', id: number, aliases: Array<string>, name: string, isHidden: boolean, inputs: Array<{ __typename: 'ExerciseInfoInput', type: string, options: Array<{ __typename: 'WorkoutSetInputOption', value: string | null }> | null }>, tags: Array<{ __typename: 'ExerciseInfoTag', name: string, type: string }> | null }, sets: Array<{ __typename: 'WorkoutSet', id: string, comment: string | null, createdAt: Date | null, updatedAt: Date | null, inputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }>, meta: Array<{ __typename: 'WorkoutSetMeta', key: string, value: string }> | null }> }> } | null } | null };

export type WorkoutFormNextSetsQueryVariables = Exact<{
  asOf: Date;
  exerciseIds?: Array<number> | null | undefined;
}>;


export type WorkoutFormNextSetsQuery = { user: { __typename: 'User', id: string, timeZone: string | null, nextSets: Array<{ __typename: 'GoalSet', id: string, lastWorkedOutAt: Date | null, dueOn: Date, exerciseId: number, successful: boolean | null, nextWorkingSets: number | null, nextWorkingSetInputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }> | null, exerciseSchedule: { __typename: 'ExerciseSchedule', id: string, exerciseId: number, enabled: boolean, increment: number | null, workingSets: number | null, workingReps: number | null, deloadFactor: number | null, baseWeight: number | null, snoozedUntil: Date | null, exerciseInfo: { __typename: 'ExerciseInfo', id: number, aliases: Array<string>, name: string, isHidden: boolean, inputs: Array<{ __typename: 'ExerciseInfoInput', type: string, options: Array<{ __typename: 'WorkoutSetInputOption', value: string | null }> | null }>, tags: Array<{ __typename: 'ExerciseInfoTag', name: string, type: string }> | null }, frequency: { __typename: 'Duration', years: number | null, months: number | null, weeks: number | null, days: number | null, hours: number | null, minutes: number | null, seconds: number | null } } }> | null } | null };

export type GetWorkoutQueryVariables = Exact<{
  id: string | number;
}>;


export type GetWorkoutQuery = { user: { __typename: 'User', id: string, workout: { __typename: 'Workout', id: string, createdAt: Date, updatedAt: Date, workedOutAt: Date, materializedAt: Date | null, locationId: string | null, source: string | null, exercises: Array<{ __typename: 'WorkoutExercise', id: string, exerciseId: number, displayName: string | null, comment: string | null, exerciseInfo: { __typename: 'ExerciseInfo', id: number, aliases: Array<string>, name: string, isHidden: boolean, inputs: Array<{ __typename: 'ExerciseInfoInput', type: string, options: Array<{ __typename: 'WorkoutSetInputOption', value: string | null }> | null }>, tags: Array<{ __typename: 'ExerciseInfoTag', name: string, type: string }> | null }, sets: Array<{ __typename: 'WorkoutSet', id: string, comment: string | null, createdAt: Date | null, updatedAt: Date | null, inputs: Array<{ __typename: 'WorkoutSetInput', unit: string | null, value: number | null, assistType: string | null }>, meta: Array<{ __typename: 'WorkoutSetMeta', key: string, value: string }> | null }> }> } | null } | null };

export type GetUserLocationsQueryVariables = Exact<{ [key: string]: never; }>;


export type GetUserLocationsQuery = { user: { __typename: 'User', id: string, timeZone: string | null, locations: Array<{ __typename: 'Location', id: string, createdAt: Date, updatedAt: Date, name: string, userId: string, knownAddresses: Array<string> | null, latitude: number | null, longitude: number | null, visitCount: number | null, mostRecentVisit: Date | null, boulderCircuits: Array<{ __typename: 'BoulderCircuit', id: string, holdColor: string | null, gradeEstimate: number | null, gradeRange: Array<number | null> | null, name: string, labelColor: string | null, hasZones: boolean | null, description: string | null, createdAt: Date, updatedAt: Date }> | null }> | null, exerciseStats: Array<{ __typename: 'ExerciseStat', id: string, exerciseId: number, workedOutAt: Date, exerciseCount: number, monthlyCount: number, quarterlyCount: number }> | null } | null };

export type ListPageUserQueryVariables = Exact<{ [key: string]: never; }>;


export type ListPageUserQuery = { user: { __typename: 'User', id: string, timeZone: string | null, todos: Array<{ __typename: 'Todo', id: string, created: Date | null, due: Date | null, completed: Date | null, summary: string | null, todoScheduleId: string | null, locationId: string | null }> | null } | null };

export type SearchQueryVariables = Exact<{
  text: string;
}>;


export type SearchQuery = { user: { __typename: 'User', id: string, search: { __typename: 'SearchResults', text: string, events: Array<{ __typename: 'SearchEvent', eventId: string, summary: string, location: string | null, start: Date, end: Date, count: number }>, todos: Array<{ __typename: 'Todo', id: string, created: Date | null, due: Date | null, completed: Date | null, summary: string | null, todoScheduleId: string | null, locationId: string | null }> } | null } | null };

export type SourceWidgetQueryVariables = Exact<{ [key: string]: never; }>;


export type SourceWidgetQuery = { user: { __typename: 'User', id: string, dataSources: Array<{ __typename: 'UserDataSource', id: string, name: string, paused: boolean | null, createdAt: Date, updatedAt: Date, lastSyncedAt: Date | null, lastSuccessfulAt: Date | null, lastSuccessfulRuntime: number | null, lastResult: string | null, lastFailedAt: Date | null, lastFailedRuntime: number | null, lastAttemptedAt: Date | null, lastError: string | null, source: string, url: string | null }> | null } | null };

export type UserSourcesQueryVariables = Exact<{ [key: string]: never; }>;


export type UserSourcesQuery = { user: { __typename: 'User', id: string, dataSources: Array<{ __typename: 'UserDataSource', id: string, paused: boolean | null, createdAt: Date, lastSuccessfulAt: Date | null, lastFailedAt: Date | null }> | null, weatherSources: Array<{ __typename: 'UserDataSource', id: string, config: unknown }> | null, calendars: Array<{ __typename: 'UserDataSource', id: string, name: string, paused: boolean | null, config: unknown }> | null } | null };

export const DiaryAgendaDayTodoFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"DiaryAgendaDayTodo"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Todo"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"due"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"todoScheduleId"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]} as unknown as DocumentNode<DiaryAgendaDayTodoFragment, unknown>;
export const CachedGoalTodoFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"CachedGoalTodo"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"GoalTodo"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"lastDoneAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueOn"}},{"kind":"Field","name":{"kind":"Name","value":"todoSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]} as unknown as DocumentNode<CachedGoalTodoFragment, unknown>;
export const CachedGoalSetFragmentDoc = {"kind":"Document","definitions":[{"kind":"FragmentDefinition","name":{"kind":"Name","value":"CachedGoalSet"},"typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"GoalSet"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"lastWorkedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueOn"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"successful"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSets"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSetInputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"exerciseSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"aliases"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"isHidden"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"tags"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"increment"}},{"kind":"Field","name":{"kind":"Name","value":"workingSets"}},{"kind":"Field","name":{"kind":"Name","value":"workingReps"}},{"kind":"Field","name":{"kind":"Name","value":"deloadFactor"}},{"kind":"Field","name":{"kind":"Name","value":"baseWeight"}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}}]}}]}}]} as unknown as DocumentNode<CachedGoalSetFragment, unknown>;
export const CalendarUserWorkoutsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"CalendarUserWorkouts"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"interval"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"IntervalInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"workouts"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"interval"},"value":{"kind":"Variable","name":{"kind":"Name","value":"interval"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"workedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"location"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"userId"}},{"kind":"Field","name":{"kind":"Name","value":"boulderCircuits"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"holdColor"}},{"kind":"Field","name":{"kind":"Name","value":"gradeEstimate"}},{"kind":"Field","name":{"kind":"Name","value":"gradeRange"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"labelColor"}},{"kind":"Field","name":{"kind":"Name","value":"hasZones"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"exercises"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"aliases"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"isHidden"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"tags"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"displayName"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"sets"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"meta"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"foodEntries"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"interval"},"value":{"kind":"Variable","name":{"kind":"Name","value":"interval"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"datetime"}},{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"food"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"servingSizes"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"nutritionMultiplier"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"mealName"}},{"kind":"Field","name":{"kind":"Name","value":"servings"}},{"kind":"Field","name":{"kind":"Name","value":"servingSize"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"nutritionMultiplier"}}]}},{"kind":"Field","name":{"kind":"Name","value":"nutritionalContents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"energy"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"unit"}}]}},{"kind":"Field","name":{"kind":"Name","value":"protein"}}]}}]}}]}}]}}]} as unknown as DocumentNode<CalendarUserWorkoutsQuery, CalendarUserWorkoutsQueryVariables>;
export const GetLatestWeightEntryDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"GetLatestWeightEntry"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"timeZone"}},{"kind":"Field","name":{"kind":"Name","value":"weightTimeSeries"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"timestamp"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}},{"kind":"Field","name":{"kind":"Name","value":"pastBusynessFraction"}},{"kind":"Field","name":{"kind":"Name","value":"futureBusynessFraction"}},{"kind":"Field","name":{"kind":"Name","value":"sleepDebtFractionTimeSeries"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"timestamp"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}},{"kind":"Field","name":{"kind":"Name","value":"fatRatioTimeSeries"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"timestamp"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}},{"kind":"Field","name":{"kind":"Name","value":"availableBalance"}},{"kind":"Field","alias":{"kind":"Name","value":"withingsSources"},"name":{"kind":"Name","value":"dataSources"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"source"},"value":{"kind":"StringValue","value":"withings","block":false}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}},{"kind":"Field","alias":{"kind":"Name","value":"weatherSources"},"name":{"kind":"Name","value":"dataSources"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"source"},"value":{"kind":"StringValue","value":"tomorrow","block":false}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"config"}}]}},{"kind":"Field","name":{"kind":"Name","value":"countdownEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"countdownEmoji"}}]}}]}}]}}]} as unknown as DocumentNode<GetLatestWeightEntryQuery, GetLatestWeightEntryQueryVariables>;
export const GetInboxEmailCountDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"GetInboxEmailCount"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"inboxEmailCount"}}]}}]}}]} as unknown as DocumentNode<GetInboxEmailCountQuery, GetInboxEmailCountQueryVariables>;
export const UserLocationsDocumentDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"UserLocationsDocument"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"timeZone"}},{"kind":"Field","name":{"kind":"Name","value":"canEditCalendars"}},{"kind":"Field","name":{"kind":"Name","value":"locations"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"userId"}},{"kind":"Field","name":{"kind":"Name","value":"knownAddresses"}},{"kind":"Field","name":{"kind":"Name","value":"latitude"}},{"kind":"Field","name":{"kind":"Name","value":"longitude"}},{"kind":"Field","name":{"kind":"Name","value":"mostRecentVisit"}},{"kind":"Field","name":{"kind":"Name","value":"nightCount"}},{"kind":"Field","name":{"kind":"Name","value":"boulderCircuits"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"holdColor"}},{"kind":"Field","name":{"kind":"Name","value":"gradeEstimate"}},{"kind":"Field","name":{"kind":"Name","value":"gradeRange"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"labelColor"}},{"kind":"Field","name":{"kind":"Name","value":"hasZones"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}}]}}]}}]}}]}}]} as unknown as DocumentNode<UserLocationsDocumentQuery, UserLocationsDocumentQueryVariables>;
export const UserJournalEntriesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"UserJournalEntries"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"after"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"before"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"on"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"type"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"types"}},"type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"includeSpanning"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"Boolean"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"journalEntries"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"after"},"value":{"kind":"Variable","name":{"kind":"Name","value":"after"}}},{"kind":"Argument","name":{"kind":"Name","value":"before"},"value":{"kind":"Variable","name":{"kind":"Name","value":"before"}}},{"kind":"Argument","name":{"kind":"Name","value":"on"},"value":{"kind":"Variable","name":{"kind":"Name","value":"on"}}},{"kind":"Argument","name":{"kind":"Name","value":"type"},"value":{"kind":"Variable","name":{"kind":"Name","value":"type"}}},{"kind":"Argument","name":{"kind":"Name","value":"types"},"value":{"kind":"Variable","name":{"kind":"Name","value":"types"}}},{"kind":"Argument","name":{"kind":"Name","value":"includeSpanning"},"value":{"kind":"Variable","name":{"kind":"Name","value":"includeSpanning"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"__typename"}},{"kind":"Field","name":{"kind":"Name","value":"pageInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"hasNextPage"}},{"kind":"Field","name":{"kind":"Name","value":"hasPreviousPage"}},{"kind":"Field","name":{"kind":"Name","value":"startCursor"}},{"kind":"Field","name":{"kind":"Name","value":"endCursor"}}]}},{"kind":"Field","name":{"kind":"Name","value":"nodes"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"__typename"}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Delivery"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"timestamp"}},{"kind":"Field","name":{"kind":"Name","value":"status"}},{"kind":"Field","name":{"kind":"Name","value":"from"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Achievement"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"gameName"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"icon"}},{"kind":"Field","name":{"kind":"Name","value":"gameIcon"}},{"kind":"Field","name":{"kind":"Name","value":"unlockedAt"}},{"kind":"Field","name":{"kind":"Name","value":"globalPercentage"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Meal"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"datetime"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"location"}},{"kind":"Field","name":{"kind":"Name","value":"foodEntries"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"datetime"}},{"kind":"Field","name":{"kind":"Name","value":"food"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"description"}}]}}]}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Sleep"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"endedAt"}},{"kind":"Field","name":{"kind":"Name","value":"totalSleepTime"}},{"kind":"Field","name":{"kind":"Name","value":"deviceId"}},{"kind":"Field","name":{"kind":"Name","value":"idealStartedAt"}},{"kind":"Field","name":{"kind":"Name","value":"idealEndedAt"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}},{"kind":"Field","name":{"kind":"Name","value":"address"}},{"kind":"Field","name":{"kind":"Name","value":"plan"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"travelSeconds"}},{"kind":"Field","name":{"kind":"Name","value":"getReadySeconds"}},{"kind":"Field","name":{"kind":"Name","value":"placeLocationId"}},{"kind":"Field","name":{"kind":"Name","value":"address"}},{"kind":"Field","name":{"kind":"Name","value":"originLocationId"}}]}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"GoalTodo"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"lastDoneAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueOn"}},{"kind":"Field","name":{"kind":"Name","value":"todoSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"GoalSet"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"lastWorkedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueOn"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"successful"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSets"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSetInputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"effortChange"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}},{"kind":"Field","name":{"kind":"Name","value":"usualLocationId"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"aliases"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"isHidden"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"tags"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"increment"}},{"kind":"Field","name":{"kind":"Name","value":"workingSets"}},{"kind":"Field","name":{"kind":"Name","value":"workingReps"}},{"kind":"Field","name":{"kind":"Name","value":"deloadFactor"}},{"kind":"Field","name":{"kind":"Name","value":"baseWeight"}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Todo"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"due"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"todoScheduleId"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Trip"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"legs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"from"}},{"kind":"Field","name":{"kind":"Name","value":"to"}},{"kind":"Field","name":{"kind":"Name","value":"fromLatitude"}},{"kind":"Field","name":{"kind":"Name","value":"fromLongitude"}},{"kind":"Field","name":{"kind":"Name","value":"toLatitude"}},{"kind":"Field","name":{"kind":"Name","value":"toLongitude"}},{"kind":"Field","name":{"kind":"Name","value":"mode"}},{"kind":"Field","name":{"kind":"Name","value":"badgeColor"}},{"kind":"Field","name":{"kind":"Name","value":"badgeTextColor"}},{"kind":"Field","name":{"kind":"Name","value":"badgeText"}}]}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Event"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"datetype"}},{"kind":"Field","name":{"kind":"Name","value":"location"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"transparency"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"dataSourceIds"}},{"kind":"Field","name":{"kind":"Name","value":"seriesId"}},{"kind":"Field","name":{"kind":"Name","value":"guests"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"response"}},{"kind":"Field","name":{"kind":"Name","value":"isSelf"}}]}},{"kind":"Field","name":{"kind":"Name","value":"isOrganizer"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"response"}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Workout"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"workedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"materializedAt"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"exercises"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"displayName"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"setPRs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"allTimePR"}},{"kind":"Field","name":{"kind":"Name","value":"oneYearPR"}},{"kind":"Field","name":{"kind":"Name","value":"threeMonthPR"}}]}},{"kind":"Field","name":{"kind":"Name","value":"exerciseInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"aliases"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"isHidden"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"tags"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"sets"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"meta"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}}]}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<UserJournalEntriesQuery, UserJournalEntriesQueryVariables>;
export const CreateTodoDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateTodo"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateTodoInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createTodo"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"todo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"due"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"todoScheduleId"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]}}]} as unknown as DocumentNode<CreateTodoMutation, CreateTodoMutationVariables>;
export const CachedUserIdDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"CachedUserId"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}}]}}]}}]} as unknown as DocumentNode<CachedUserIdQuery, CachedUserIdQueryVariables>;
export const DiaryAgendaDayDayBacklogTodosDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"DiaryAgendaDayDayBacklogTodos"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"timeZone"}},{"kind":"Field","name":{"kind":"Name","value":"todos"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"due"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]}}]} as unknown as DocumentNode<DiaryAgendaDayDayBacklogTodosQuery, DiaryAgendaDayDayBacklogTodosQueryVariables>;
export const SnoozeExerciseScheduleDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SnoozeExerciseSchedule"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SnoozeExerciseScheduleInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"snoozeExerciseSchedule"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"exerciseSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"increment"}},{"kind":"Field","name":{"kind":"Name","value":"workingSets"}},{"kind":"Field","name":{"kind":"Name","value":"workingReps"}},{"kind":"Field","name":{"kind":"Name","value":"deloadFactor"}},{"kind":"Field","name":{"kind":"Name","value":"baseWeight"}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"nextSet"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"lastWorkedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueOn"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"successful"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSets"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSetInputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"exerciseSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"increment"}},{"kind":"Field","name":{"kind":"Name","value":"workingSets"}},{"kind":"Field","name":{"kind":"Name","value":"workingReps"}},{"kind":"Field","name":{"kind":"Name","value":"deloadFactor"}},{"kind":"Field","name":{"kind":"Name","value":"baseWeight"}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<SnoozeExerciseScheduleMutation, SnoozeExerciseScheduleMutationVariables>;
export const UnsnoozeExerciseScheduleDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UnsnoozeExerciseSchedule"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UnsnoozeExerciseScheduleInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unsnoozeExerciseSchedule"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"exerciseSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"increment"}},{"kind":"Field","name":{"kind":"Name","value":"workingSets"}},{"kind":"Field","name":{"kind":"Name","value":"workingReps"}},{"kind":"Field","name":{"kind":"Name","value":"deloadFactor"}},{"kind":"Field","name":{"kind":"Name","value":"baseWeight"}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"nextSet"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"lastWorkedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueOn"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"successful"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSets"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSetInputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"exerciseSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"increment"}},{"kind":"Field","name":{"kind":"Name","value":"workingSets"}},{"kind":"Field","name":{"kind":"Name","value":"workingReps"}},{"kind":"Field","name":{"kind":"Name","value":"deloadFactor"}},{"kind":"Field","name":{"kind":"Name","value":"baseWeight"}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<UnsnoozeExerciseScheduleMutation, UnsnoozeExerciseScheduleMutationVariables>;
export const SetNextSetLocationDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SetNextSetLocation"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SetNextSetLocationInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setNextSetLocation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"exerciseSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}},{"kind":"Field","name":{"kind":"Name","value":"nextSet"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}},{"kind":"Field","name":{"kind":"Name","value":"usualLocationId"}}]}}]}}]}}]}}]} as unknown as DocumentNode<SetNextSetLocationMutation, SetNextSetLocationMutationVariables>;
export const CompleteTodoScheduleDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CompleteTodoSchedule"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CompleteTodoScheduleInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"completeTodoSchedule"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"todo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"due"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"todoScheduleId"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}},{"kind":"Field","name":{"kind":"Name","value":"goalTodo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"lastDoneAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueOn"}},{"kind":"Field","name":{"kind":"Name","value":"todoSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]}}]}}]} as unknown as DocumentNode<CompleteTodoScheduleMutation, CompleteTodoScheduleMutationVariables>;
export const SetTodoScheduleLocationDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SetTodoScheduleLocation"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SetTodoScheduleLocationInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setTodoScheduleLocation"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"goalTodo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"todoSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]}}]}}]} as unknown as DocumentNode<SetTodoScheduleLocationMutation, SetTodoScheduleLocationMutationVariables>;
export const SnoozeTodoScheduleDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SnoozeTodoSchedule"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SnoozeTodoScheduleInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"snoozeTodoSchedule"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"goalTodo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"lastDoneAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueOn"}},{"kind":"Field","name":{"kind":"Name","value":"todoSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]}}]}}]} as unknown as DocumentNode<SnoozeTodoScheduleMutation, SnoozeTodoScheduleMutationVariables>;
export const DiaryWeatherDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"DiaryWeather"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"at"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Date"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"geohash"}},"type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"weather"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"at"},"value":{"kind":"Variable","name":{"kind":"Name","value":"at"}}},{"kind":"Argument","name":{"kind":"Name","value":"geohash"},"value":{"kind":"Variable","name":{"kind":"Name","value":"geohash"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"startTime"}},{"kind":"Field","name":{"kind":"Name","value":"weatherCode"}},{"kind":"Field","name":{"kind":"Name","value":"temperatureApparent"}},{"kind":"Field","name":{"kind":"Name","value":"precipitationIntensity"}},{"kind":"Field","name":{"kind":"Name","value":"precipitationProbability"}}]}}]}}]}}]} as unknown as DocumentNode<DiaryWeatherQuery, DiaryWeatherQueryVariables>;
export const OnThisDayDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"OnThisDay"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"date"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"onThisDay"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"date"},"value":{"kind":"Variable","name":{"kind":"Name","value":"date"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"years"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"date"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseIds"}},{"kind":"Field","name":{"kind":"Name","value":"events"}}]}}]}}]}}]}}]} as unknown as DocumentNode<OnThisDayQuery, OnThisDayQueryVariables>;
export const UserSleepScheduleDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"UserSleepSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"sleepSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"bedtimes"}},{"kind":"Field","name":{"kind":"Name","value":"sleepMinutes"}},{"kind":"Field","name":{"kind":"Name","value":"getReadyMinutes"}}]}}]}}]}}]} as unknown as DocumentNode<UserSleepScheduleQuery, UserSleepScheduleQueryVariables>;
export const UpdateTodoDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateTodo"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateTodoInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateTodo"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"todo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"due"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"todoScheduleId"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]}}]} as unknown as DocumentNode<UpdateTodoMutation, UpdateTodoMutationVariables>;
export const DeleteTodoDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteTodo"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteTodo"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}]}]}}]} as unknown as DocumentNode<DeleteTodoMutation, DeleteTodoMutationVariables>;
export const CreateEventDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateEvent"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateEventInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createEvent"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}]}]}}]} as unknown as DocumentNode<CreateEventMutation, CreateEventMutationVariables>;
export const UpdateEventDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateEvent"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateEventInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateEvent"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"event"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"datetype"}},{"kind":"Field","name":{"kind":"Name","value":"location"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"transparency"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"dataSourceIds"}},{"kind":"Field","name":{"kind":"Name","value":"seriesId"}},{"kind":"Field","name":{"kind":"Name","value":"guests"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"response"}},{"kind":"Field","name":{"kind":"Name","value":"isSelf"}}]}},{"kind":"Field","name":{"kind":"Name","value":"isOrganizer"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"response"}}]}}]}}]}}]} as unknown as DocumentNode<UpdateEventMutation, UpdateEventMutationVariables>;
export const DeleteEventDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"DeleteEvent"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"DeleteEventInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"deleteEvent"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}]}]}}]} as unknown as DocumentNode<DeleteEventMutation, DeleteEventMutationVariables>;
export const UserTodoSchedulesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"UserTodoSchedules"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"todoSchedules"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]}}]} as unknown as DocumentNode<UserTodoSchedulesQuery, UserTodoSchedulesQueryVariables>;
export const RespondToEventDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"RespondToEvent"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"RespondToEventInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"respondToEvent"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"event"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"datetype"}},{"kind":"Field","name":{"kind":"Name","value":"location"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"transparency"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"dataSourceIds"}},{"kind":"Field","name":{"kind":"Name","value":"seriesId"}},{"kind":"Field","name":{"kind":"Name","value":"guests"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"response"}},{"kind":"Field","name":{"kind":"Name","value":"isSelf"}}]}},{"kind":"Field","name":{"kind":"Name","value":"isOrganizer"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"response"}}]}}]}}]}}]} as unknown as DocumentNode<RespondToEventMutation, RespondToEventMutationVariables>;
export const CountdownEventsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"CountdownEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"countdownEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"countdownEmoji"}}]}}]}}]}}]} as unknown as DocumentNode<CountdownEventsQuery, CountdownEventsQueryVariables>;
export const SetEventCountdownDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"SetEventCountdown"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"SetEventCountdownInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"setEventCountdown"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"countdownEvents"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"countdownEmoji"}}]}}]}}]}}]} as unknown as DocumentNode<SetEventCountdownMutation, SetEventCountdownMutationVariables>;
export const JournalEntryDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"JournalEntry"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"type"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"timeZone"}},{"kind":"Field","name":{"kind":"Name","value":"canEditCalendars"}},{"kind":"Field","name":{"kind":"Name","value":"journalEntry"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"type"},"value":{"kind":"Variable","name":{"kind":"Name","value":"type"}}},{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"__typename"}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Todo"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"due"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Sleep"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"deviceId"}},{"kind":"Field","name":{"kind":"Name","value":"startedAt"}},{"kind":"Field","name":{"kind":"Name","value":"endedAt"}},{"kind":"Field","name":{"kind":"Name","value":"totalSleepTime"}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Achievement"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"gameName"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"icon"}},{"kind":"Field","name":{"kind":"Name","value":"gameIcon"}},{"kind":"Field","name":{"kind":"Name","value":"unlockedAt"}},{"kind":"Field","name":{"kind":"Name","value":"globalPercentage"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Trip"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"legs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"from"}},{"kind":"Field","name":{"kind":"Name","value":"to"}},{"kind":"Field","name":{"kind":"Name","value":"fromLatitude"}},{"kind":"Field","name":{"kind":"Name","value":"fromLongitude"}},{"kind":"Field","name":{"kind":"Name","value":"toLatitude"}},{"kind":"Field","name":{"kind":"Name","value":"toLongitude"}},{"kind":"Field","name":{"kind":"Name","value":"mode"}},{"kind":"Field","name":{"kind":"Name","value":"badgeColor"}},{"kind":"Field","name":{"kind":"Name","value":"badgeTextColor"}},{"kind":"Field","name":{"kind":"Name","value":"badgeText"}}]}}]}},{"kind":"InlineFragment","typeCondition":{"kind":"NamedType","name":{"kind":"Name","value":"Event"}},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"datetype"}},{"kind":"Field","name":{"kind":"Name","value":"location"}},{"kind":"Field","name":{"kind":"Name","value":"url"}},{"kind":"Field","name":{"kind":"Name","value":"transparency"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"dataSourceIds"}},{"kind":"Field","name":{"kind":"Name","value":"seriesId"}},{"kind":"Field","name":{"kind":"Name","value":"guests"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"response"}},{"kind":"Field","name":{"kind":"Name","value":"isSelf"}}]}},{"kind":"Field","name":{"kind":"Name","value":"isOrganizer"}},{"kind":"Field","name":{"kind":"Name","value":"version"}},{"kind":"Field","name":{"kind":"Name","value":"response"}}]}}]}}]}}]}}]} as unknown as DocumentNode<JournalEntryQuery, JournalEntryQueryVariables>;
export const UpdateWorkoutWorkedOutAtDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateWorkoutWorkedOutAt"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateWorkoutWorkedOutAtInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateWorkoutWorkedOutAt"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workout"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"workedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"materializedAt"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}},{"kind":"Field","name":{"kind":"Name","value":"source"}}]}}]}}]}}]} as unknown as DocumentNode<UpdateWorkoutWorkedOutAtMutation, UpdateWorkoutWorkedOutAtMutationVariables>;
export const UpdateWorkoutForWorkoutFormDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"UpdateWorkoutForWorkoutForm"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"UpdateWorkoutInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"updateWorkout"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workout"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"workedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"materializedAt"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"exercises"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"displayName"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"setPRs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"allTimePR"}},{"kind":"Field","name":{"kind":"Name","value":"oneYearPR"}},{"kind":"Field","name":{"kind":"Name","value":"threeMonthPR"}}]}},{"kind":"Field","name":{"kind":"Name","value":"exerciseInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"aliases"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"isHidden"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"tags"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"sets"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"meta"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<UpdateWorkoutForWorkoutFormMutation, UpdateWorkoutForWorkoutFormMutationVariables>;
export const CreateWorkoutForWorkoutFormDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"mutation","name":{"kind":"Name","value":"CreateWorkoutForWorkoutForm"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"input"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"CreateWorkoutInput"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"createWorkout"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"input"},"value":{"kind":"Variable","name":{"kind":"Name","value":"input"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"workout"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"workedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"materializedAt"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"exercises"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"displayName"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"setPRs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"allTimePR"}},{"kind":"Field","name":{"kind":"Name","value":"oneYearPR"}},{"kind":"Field","name":{"kind":"Name","value":"threeMonthPR"}}]}},{"kind":"Field","name":{"kind":"Name","value":"exerciseInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"aliases"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"isHidden"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"tags"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"sets"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"meta"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<CreateWorkoutForWorkoutFormMutation, CreateWorkoutForWorkoutFormMutationVariables>;
export const WorkoutFormNextSetsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"WorkoutFormNextSets"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"asOf"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Date"}}}},{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"exerciseIds"}},"type":{"kind":"ListType","type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"Int"}}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"timeZone"}},{"kind":"Field","name":{"kind":"Name","value":"nextSets"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"asOf"},"value":{"kind":"Variable","name":{"kind":"Name","value":"asOf"}}},{"kind":"Argument","name":{"kind":"Name","value":"exerciseIds"},"value":{"kind":"Variable","name":{"kind":"Name","value":"exerciseIds"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"lastWorkedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"dueOn"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"successful"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSets"}},{"kind":"Field","name":{"kind":"Name","value":"nextWorkingSetInputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"exerciseSchedule"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"aliases"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"isHidden"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"tags"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"enabled"}},{"kind":"Field","name":{"kind":"Name","value":"frequency"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"years"}},{"kind":"Field","name":{"kind":"Name","value":"months"}},{"kind":"Field","name":{"kind":"Name","value":"weeks"}},{"kind":"Field","name":{"kind":"Name","value":"days"}},{"kind":"Field","name":{"kind":"Name","value":"hours"}},{"kind":"Field","name":{"kind":"Name","value":"minutes"}},{"kind":"Field","name":{"kind":"Name","value":"seconds"}}]}},{"kind":"Field","name":{"kind":"Name","value":"increment"}},{"kind":"Field","name":{"kind":"Name","value":"workingSets"}},{"kind":"Field","name":{"kind":"Name","value":"workingReps"}},{"kind":"Field","name":{"kind":"Name","value":"deloadFactor"}},{"kind":"Field","name":{"kind":"Name","value":"baseWeight"}},{"kind":"Field","name":{"kind":"Name","value":"snoozedUntil"}}]}}]}}]}}]}}]} as unknown as DocumentNode<WorkoutFormNextSetsQuery, WorkoutFormNextSetsQueryVariables>;
export const GetWorkoutDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"GetWorkout"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"id"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"ID"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"workout"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"id"},"value":{"kind":"Variable","name":{"kind":"Name","value":"id"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"workedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"materializedAt"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"exercises"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"displayName"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseInfo"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"aliases"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"isHidden"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"type"}},{"kind":"Field","name":{"kind":"Name","value":"options"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"tags"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"type"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"sets"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"comment"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"inputs"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"unit"}},{"kind":"Field","name":{"kind":"Name","value":"value"}},{"kind":"Field","name":{"kind":"Name","value":"assistType"}}]}},{"kind":"Field","name":{"kind":"Name","value":"meta"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"key"}},{"kind":"Field","name":{"kind":"Name","value":"value"}}]}}]}}]}}]}}]}}]}}]} as unknown as DocumentNode<GetWorkoutQuery, GetWorkoutQueryVariables>;
export const GetUserLocationsDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"GetUserLocations"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"timeZone"}},{"kind":"Field","name":{"kind":"Name","value":"locations"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"userId"}},{"kind":"Field","name":{"kind":"Name","value":"knownAddresses"}},{"kind":"Field","name":{"kind":"Name","value":"latitude"}},{"kind":"Field","name":{"kind":"Name","value":"longitude"}},{"kind":"Field","name":{"kind":"Name","value":"visitCount"}},{"kind":"Field","name":{"kind":"Name","value":"mostRecentVisit"}},{"kind":"Field","name":{"kind":"Name","value":"boulderCircuits"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"holdColor"}},{"kind":"Field","name":{"kind":"Name","value":"gradeEstimate"}},{"kind":"Field","name":{"kind":"Name","value":"gradeRange"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"labelColor"}},{"kind":"Field","name":{"kind":"Name","value":"hasZones"}},{"kind":"Field","name":{"kind":"Name","value":"description"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}}]}}]}},{"kind":"Field","name":{"kind":"Name","value":"exerciseStats"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseId"}},{"kind":"Field","name":{"kind":"Name","value":"workedOutAt"}},{"kind":"Field","name":{"kind":"Name","value":"exerciseCount"}},{"kind":"Field","name":{"kind":"Name","value":"monthlyCount"}},{"kind":"Field","name":{"kind":"Name","value":"quarterlyCount"}}]}}]}}]}}]} as unknown as DocumentNode<GetUserLocationsQuery, GetUserLocationsQueryVariables>;
export const ListPageUserDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"ListPageUser"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"timeZone"}},{"kind":"Field","name":{"kind":"Name","value":"todos"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"due"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"todoScheduleId"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]}}]} as unknown as DocumentNode<ListPageUserQuery, ListPageUserQueryVariables>;
export const SearchDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"Search"},"variableDefinitions":[{"kind":"VariableDefinition","variable":{"kind":"Variable","name":{"kind":"Name","value":"text"}},"type":{"kind":"NonNullType","type":{"kind":"NamedType","name":{"kind":"Name","value":"String"}}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"search"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"text"},"value":{"kind":"Variable","name":{"kind":"Name","value":"text"}}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"text"}},{"kind":"Field","name":{"kind":"Name","value":"events"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"eventId"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"location"}},{"kind":"Field","name":{"kind":"Name","value":"start"}},{"kind":"Field","name":{"kind":"Name","value":"end"}},{"kind":"Field","name":{"kind":"Name","value":"count"}}]}},{"kind":"Field","name":{"kind":"Name","value":"todos"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"created"}},{"kind":"Field","name":{"kind":"Name","value":"due"}},{"kind":"Field","name":{"kind":"Name","value":"completed"}},{"kind":"Field","name":{"kind":"Name","value":"summary"}},{"kind":"Field","name":{"kind":"Name","value":"todoScheduleId"}},{"kind":"Field","name":{"kind":"Name","value":"locationId"}}]}}]}}]}}]}}]} as unknown as DocumentNode<SearchQuery, SearchQueryVariables>;
export const SourceWidgetDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"SourceWidget"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"dataSources"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"paused"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"updatedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastSyncedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastSuccessfulAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastSuccessfulRuntime"}},{"kind":"Field","name":{"kind":"Name","value":"lastResult"}},{"kind":"Field","name":{"kind":"Name","value":"lastFailedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastFailedRuntime"}},{"kind":"Field","name":{"kind":"Name","value":"lastAttemptedAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastError"}},{"kind":"Field","name":{"kind":"Name","value":"source"}},{"kind":"Field","name":{"kind":"Name","value":"url"}}]}}]}}]}}]} as unknown as DocumentNode<SourceWidgetQuery, SourceWidgetQueryVariables>;
export const UserSourcesDocument = {"kind":"Document","definitions":[{"kind":"OperationDefinition","operation":"query","name":{"kind":"Name","value":"UserSources"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"user"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"dataSources"},"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"paused"}},{"kind":"Field","name":{"kind":"Name","value":"createdAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastSuccessfulAt"}},{"kind":"Field","name":{"kind":"Name","value":"lastFailedAt"}}]}},{"kind":"Field","alias":{"kind":"Name","value":"weatherSources"},"name":{"kind":"Name","value":"dataSources"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"source"},"value":{"kind":"StringValue","value":"tomorrow","block":false}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"config"}}]}},{"kind":"Field","alias":{"kind":"Name","value":"calendars"},"name":{"kind":"Name","value":"dataSources"},"arguments":[{"kind":"Argument","name":{"kind":"Name","value":"source"},"value":{"kind":"StringValue","value":"googlecalendar","block":false}}],"selectionSet":{"kind":"SelectionSet","selections":[{"kind":"Field","name":{"kind":"Name","value":"id"}},{"kind":"Field","name":{"kind":"Name","value":"name"}},{"kind":"Field","name":{"kind":"Name","value":"paused"}},{"kind":"Field","name":{"kind":"Name","value":"config"}}]}}]}}]}}]} as unknown as DocumentNode<UserSourcesQuery, UserSourcesQueryVariables>;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  Date: { input: Date; output: Date; }
  JSON: { input: unknown; output: unknown; }
  JSONObject: { input: Record<string, unknown>; output: Record<string, unknown>; }
};

export type GQAchievement = GQJournalEntry & {
  __typename: 'Achievement';
  description?: Maybe<Scalars['String']['output']>;
  gameIcon: Scalars['String']['output'];
  gameName: Scalars['String']['output'];
  globalPercentage?: Maybe<Scalars['Float']['output']>;
  icon: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  unlockedAt: Scalars['Date']['output'];
  url?: Maybe<Scalars['String']['output']>;
};

export type GQBoulderCircuit = {
  __typename: 'BoulderCircuit';
  createdAt: Scalars['Date']['output'];
  deletedAt?: Maybe<Scalars['Date']['output']>;
  description?: Maybe<Scalars['String']['output']>;
  gradeEstimate?: Maybe<Scalars['Float']['output']>;
  gradeRange?: Maybe<Array<Maybe<Scalars['Float']['output']>>>;
  hasZones?: Maybe<Scalars['Boolean']['output']>;
  holdColor?: Maybe<Scalars['String']['output']>;
  holdColorSecondary?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  labelColor?: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  updatedAt: Scalars['Date']['output'];
};

export type GQCaloriesUnit = {
  __typename: 'CaloriesUnit';
  unit: Scalars['String']['output'];
  value: Scalars['Float']['output'];
};

export type GQCompleteTodoScheduleInput = {
  completedAt: Scalars['Date']['input'];
  /** The id its completed todo gets, so that sending it again doesn't make another */
  todoId: Scalars['ID']['input'];
  todoScheduleId: Scalars['ID']['input'];
};

export type GQCompleteTodoSchedulePayload = {
  __typename: 'CompleteTodoSchedulePayload';
  /** When it's next due, unless it's turned off */
  goalTodo?: Maybe<GQGoalTodo>;
  todo: GQTodo;
};

export type GQCreateEventInput = {
  data: GQEventInput;
  /** The calendar to make it in */
  dataSourceId: Scalars['ID']['input'];
  /** How it repeats, like FREQ=WEEKLY;INTERVAL=2 */
  recurrence?: InputMaybe<Scalars['String']['input']>;
};

export type GQCreateTodoInput = {
  data: GQTodoInput;
  /** The id it gets, for it to be changed before it's been created */
  id?: InputMaybe<Scalars['ID']['input']>;
};

export type GQCreateTodoPayload = {
  __typename: 'CreateTodoPayload';
  todo?: Maybe<GQTodo>;
};

export type GQCreateWorkoutDataExercisesInput = {
  comment?: InputMaybe<Scalars['String']['input']>;
  displayName?: InputMaybe<Scalars['String']['input']>;
  exerciseId: Scalars['Int']['input'];
  id: Scalars['ID']['input'];
  sets: Array<GQCreateWorkoutDataWorkoutSetInput>;
};

export type GQCreateWorkoutDataInput = {
  exercises: Array<GQCreateWorkoutDataExercisesInput>;
  locationId?: InputMaybe<Scalars['String']['input']>;
  source?: InputMaybe<Scalars['String']['input']>;
  workedOutAt: Scalars['Date']['input'];
};

export type GQCreateWorkoutDataWorkoutSetInput = {
  comment?: InputMaybe<Scalars['String']['input']>;
  createdAt?: InputMaybe<Scalars['Date']['input']>;
  id: Scalars['ID']['input'];
  inputs: Array<GQCreateWorkoutDataWorkoutSetInputInput>;
  meta?: InputMaybe<Array<GQCreateWorkoutDataWorkoutSetMetaInput>>;
  updatedAt?: InputMaybe<Scalars['Date']['input']>;
};

export type GQCreateWorkoutDataWorkoutSetInputInput = {
  assistType?: InputMaybe<Scalars['String']['input']>;
  unit?: InputMaybe<Scalars['String']['input']>;
  value?: InputMaybe<Scalars['Float']['input']>;
};

export type GQCreateWorkoutDataWorkoutSetMetaInput = {
  key: Scalars['String']['input'];
  value: Scalars['String']['input'];
};

export type GQCreateWorkoutInput = {
  data: GQCreateWorkoutDataInput;
};

export type GQDeleteEventInput = {
  id: Scalars['ID']['input'];
  isTellingGuests?: InputMaybe<Scalars['Boolean']['input']>;
  scope?: InputMaybe<GQEventScope>;
  version: Scalars['String']['input'];
};

export type GQDelivery = GQJournalEntry & {
  __typename: 'Delivery';
  from: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  status: Scalars['String']['output'];
  timestamp: Scalars['Date']['output'];
  url?: Maybe<Scalars['String']['output']>;
};

export type GQDuration = {
  __typename: 'Duration';
  days?: Maybe<Scalars['Float']['output']>;
  hours?: Maybe<Scalars['Float']['output']>;
  minutes?: Maybe<Scalars['Float']['output']>;
  months?: Maybe<Scalars['Float']['output']>;
  seconds?: Maybe<Scalars['Float']['output']>;
  weeks?: Maybe<Scalars['Float']['output']>;
  years?: Maybe<Scalars['Float']['output']>;
};

export type GQEvent = GQJournalEntry & {
  __typename: 'Event';
  /** What its chip shows when it's one of the user's countdownEvents, where alone it's known */
  countdownEmoji?: Maybe<Scalars['String']['output']>;
  created?: Maybe<Scalars['Date']['output']>;
  /** The user data sources it was scraped from, more than one when it's in several calendars */
  dataSourceIds?: Maybe<Array<Scalars['ID']['output']>>;
  datetype: Scalars['String']['output'];
  description?: Maybe<Scalars['String']['output']>;
  due?: Maybe<Scalars['Date']['output']>;
  end: Scalars['Date']['output'];
  guests?: Maybe<Array<GQEventGuest>>;
  id: Scalars['ID']['output'];
  /** Whether it's the user's own, rather than an invitation */
  isOrganizer?: Maybe<Scalars['Boolean']['output']>;
  location?: Maybe<Scalars['String']['output']>;
  /** The user's answer to the invitation it is, if it can be answered: needsAction, accepted, tentative or declined */
  response?: Maybe<Scalars['String']['output']>;
  /** The repeating event it's an occurrence of, if it is */
  seriesId?: Maybe<Scalars['ID']['output']>;
  start: Scalars['Date']['output'];
  summary?: Maybe<Scalars['String']['output']>;
  transparency?: Maybe<Scalars['String']['output']>;
  url?: Maybe<Scalars['String']['output']>;
  /** To change it with, null if the user can't */
  version?: Maybe<Scalars['String']['output']>;
};

export type GQEventGuest = {
  __typename: 'EventGuest';
  isSelf: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  /** needsAction, accepted, tentative or declined */
  response: Scalars['String']['output'];
};

/** What isn't given is left as it is */
export type GQEventInput = {
  description?: InputMaybe<Scalars['String']['input']>;
  /** The last day itself, for an all-day event */
  end?: InputMaybe<Scalars['String']['input']>;
  location?: InputMaybe<Scalars['String']['input']>;
  /** Like 2026-12-16T09:00, or 2026-12-16 for an all-day event */
  start?: InputMaybe<Scalars['String']['input']>;
  summary?: InputMaybe<Scalars['String']['input']>;
  /** That the times are in, the user's if it isn't given */
  timeZone?: InputMaybe<Scalars['String']['input']>;
  /** TRANSPARENT or OPAQUE */
  transparency?: InputMaybe<Scalars['String']['input']>;
};

/** Which occurrences of a repeating event a change is for */
export enum GQEventScope {
  All = 'ALL',
  /** It and those after it */
  Following = 'FOLLOWING',
  One = 'ONE'
}

export type GQExerciseInfo = {
  __typename: 'ExerciseInfo';
  aliases: Array<Scalars['String']['output']>;
  id: Scalars['Int']['output'];
  inputs: Array<GQExerciseInfoInput>;
  instructions?: Maybe<Array<GQExerciseInfoInstruction>>;
  isHidden: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  tags?: Maybe<Array<GQExerciseInfoTag>>;
};

export type GQExerciseInfoInput = {
  __typename: 'ExerciseInfoInput';
  options?: Maybe<Array<GQWorkoutSetInputOption>>;
  type: Scalars['String']['output'];
};

export type GQExerciseInfoInstruction = {
  __typename: 'ExerciseInfoInstruction';
  value: Scalars['String']['output'];
};

export type GQExerciseInfoTag = {
  __typename: 'ExerciseInfoTag';
  name: Scalars['String']['output'];
  type: Scalars['String']['output'];
};

export type GQExerciseSchedule = {
  __typename: 'ExerciseSchedule';
  baseWeight?: Maybe<Scalars['Float']['output']>;
  deloadFactor?: Maybe<Scalars['Float']['output']>;
  enabled: Scalars['Boolean']['output'];
  exerciseId: Scalars['Int']['output'];
  exerciseInfo: GQExerciseInfo;
  frequency: GQDuration;
  id: Scalars['ID']['output'];
  increment?: Maybe<Scalars['Float']['output']>;
  /** Where its sets are done, unless the one that's due is moved */
  locationId?: Maybe<Scalars['String']['output']>;
  nextSet?: Maybe<GQGoalSet>;
  snoozedUntil?: Maybe<Scalars['Date']['output']>;
  workingReps?: Maybe<Scalars['Int']['output']>;
  workingSets?: Maybe<Scalars['Int']['output']>;
};

export type GQExerciseStat = {
  __typename: 'ExerciseStat';
  exerciseCount: Scalars['Int']['output'];
  exerciseId: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  monthlyCount: Scalars['Int']['output'];
  quarterlyCount: Scalars['Int']['output'];
  workedOutAt: Scalars['Date']['output'];
};

export type GQFloatTimeSeriesEntry = {
  __typename: 'FloatTimeSeriesEntry';
  timestamp: Scalars['Date']['output'];
  value: Scalars['Float']['output'];
};

export type GQFood = {
  __typename: 'Food';
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  servingSizes?: Maybe<Array<GQServingSize>>;
};

export type GQFoodEntry = {
  __typename: 'FoodEntry';
  datetime: Scalars['Date']['output'];
  food: GQFood;
  id: Scalars['ID']['output'];
  mealName?: Maybe<Scalars['String']['output']>;
  nutritionalContents?: Maybe<GQNutritionalContents>;
  servingSize?: Maybe<GQServingSize>;
  servings?: Maybe<Scalars['Float']['output']>;
  type?: Maybe<Scalars['String']['output']>;
};

export type GQGoalSet = GQJournalEntry & {
  __typename: 'GoalSet';
  dueOn: Scalars['Date']['output'];
  /** How much its effort is up or down from the last attempt's */
  effortChange?: Maybe<GQWorkoutSetInput>;
  exerciseId: Scalars['Int']['output'];
  exerciseSchedule: GQExerciseSchedule;
  id: Scalars['ID']['output'];
  lastWorkedOutAt?: Maybe<Scalars['Date']['output']>;
  /** Where it's done, if anywhere in particular */
  locationId?: Maybe<Scalars['String']['output']>;
  nextWorkingSetInputs?: Maybe<Array<GQWorkoutSetInput>>;
  nextWorkingSets?: Maybe<Scalars['Int']['output']>;
  successful?: Maybe<Scalars['Boolean']['output']>;
  /** Where the exercise has been done most often lately */
  usualLocationId?: Maybe<Scalars['String']['output']>;
};

export type GQGoalTodo = GQJournalEntry & {
  __typename: 'GoalTodo';
  dueOn: Scalars['Date']['output'];
  id: Scalars['ID']['output'];
  lastDoneAt?: Maybe<Scalars['Date']['output']>;
  todoSchedule: GQTodoSchedule;
};

export type GQIntervalInput = {
  end: Scalars['Date']['input'];
  start: Scalars['Date']['input'];
};

export type GQJournalEntriesConnection = {
  __typename: 'JournalEntriesConnection';
  nodes: Array<GQJournalEntryUnion>;
  pageInfo: GQPageInfo;
};

export type GQJournalEntry = {
  id: Scalars['ID']['output'];
};

export type GQJournalEntryUnion = GQAchievement | GQDelivery | GQEvent | GQGoalSet | GQGoalTodo | GQMeal | GQSleep | GQTodo | GQTrip | GQWorkout;

export type GQLocation = {
  __typename: 'Location';
  boulderCircuits?: Maybe<Array<GQBoulderCircuit>>;
  createdAt: Scalars['Date']['output'];
  id: Scalars['ID']['output'];
  isFavorite?: Maybe<Scalars['Boolean']['output']>;
  knownAddresses?: Maybe<Array<Scalars['String']['output']>>;
  latitude?: Maybe<Scalars['Float']['output']>;
  longitude?: Maybe<Scalars['Float']['output']>;
  mostRecentVisit?: Maybe<Scalars['Date']['output']>;
  name: Scalars['String']['output'];
  /** How many nights have been slept here, as edited by hand */
  nightCount?: Maybe<Scalars['Int']['output']>;
  updatedAt: Scalars['Date']['output'];
  userId: Scalars['ID']['output'];
  visitCount?: Maybe<Scalars['Int']['output']>;
};

export type GQMeal = GQJournalEntry & {
  __typename: 'Meal';
  datetime: Scalars['Date']['output'];
  foodEntries: Array<GQFoodEntry>;
  id: Scalars['ID']['output'];
  location?: Maybe<Scalars['String']['output']>;
  mealName?: Maybe<Scalars['String']['output']>;
  type?: Maybe<Scalars['String']['output']>;
  url?: Maybe<Scalars['String']['output']>;
};

export type GQMutation = {
  __typename: 'Mutation';
  completeTodoSchedule?: Maybe<GQCompleteTodoSchedulePayload>;
  createEvent?: Maybe<Scalars['String']['output']>;
  createTodo?: Maybe<GQCreateTodoPayload>;
  createWorkout?: Maybe<GQUpdateWorkoutPayload>;
  deleteEvent?: Maybe<Scalars['String']['output']>;
  deleteTodo?: Maybe<Scalars['String']['output']>;
  respondToEvent?: Maybe<GQUpdateEventPayload>;
  /** Starts or stops counting down to an event, and answers with the user for their countdownEvents */
  setEventCountdown?: Maybe<GQUser>;
  setNextSetLocation?: Maybe<GQSetNextSetLocationPayload>;
  setTodoScheduleLocation?: Maybe<GQSetTodoScheduleLocationPayload>;
  snoozeExerciseSchedule?: Maybe<GQSnoozeExerciseSchedulePayload>;
  snoozeTodoSchedule?: Maybe<GQSnoozeTodoSchedulePayload>;
  unsnoozeExerciseSchedule?: Maybe<GQUnsnoozeExerciseSchedulePayload>;
  updateEvent?: Maybe<GQUpdateEventPayload>;
  updateTodo?: Maybe<GQUpdateTodoPayload>;
  updateWorkout?: Maybe<GQUpdateWorkoutPayload>;
  updateWorkoutWorkedOutAt?: Maybe<GQUpdateWorkoutPayload>;
};


export type GQMutationCompleteTodoScheduleArgs = {
  input: GQCompleteTodoScheduleInput;
};


export type GQMutationCreateEventArgs = {
  input: GQCreateEventInput;
};


export type GQMutationCreateTodoArgs = {
  input: GQCreateTodoInput;
};


export type GQMutationCreateWorkoutArgs = {
  input: GQCreateWorkoutInput;
};


export type GQMutationDeleteEventArgs = {
  input: GQDeleteEventInput;
};


export type GQMutationDeleteTodoArgs = {
  id: Scalars['String']['input'];
};


export type GQMutationRespondToEventArgs = {
  input: GQRespondToEventInput;
};


export type GQMutationSetEventCountdownArgs = {
  input: GQSetEventCountdownInput;
};


export type GQMutationSetNextSetLocationArgs = {
  input: GQSetNextSetLocationInput;
};


export type GQMutationSetTodoScheduleLocationArgs = {
  input: GQSetTodoScheduleLocationInput;
};


export type GQMutationSnoozeExerciseScheduleArgs = {
  input: GQSnoozeExerciseScheduleInput;
};


export type GQMutationSnoozeTodoScheduleArgs = {
  input: GQSnoozeTodoScheduleInput;
};


export type GQMutationUnsnoozeExerciseScheduleArgs = {
  input: GQUnsnoozeExerciseScheduleInput;
};


export type GQMutationUpdateEventArgs = {
  input: GQUpdateEventInput;
};


export type GQMutationUpdateTodoArgs = {
  input: GQUpdateTodoInput;
};


export type GQMutationUpdateWorkoutArgs = {
  input: GQUpdateWorkoutInput;
};


export type GQMutationUpdateWorkoutWorkedOutAtArgs = {
  input: GQUpdateWorkoutWorkedOutAtInput;
};

export type GQNutritionalContents = {
  __typename: 'NutritionalContents';
  energy: GQCaloriesUnit;
  protein?: Maybe<Scalars['Float']['output']>;
};

export type GQOnThisDay = {
  __typename: 'OnThisDay';
  /** The day it's of, as the cache only keeps the latest */
  date: Scalars['String']['output'];
  /** Those there's anything from, the latest first */
  years: Array<GQOnThisDayYear>;
};

/** What was on a day's date in a year before it */
export type GQOnThisDayYear = {
  __typename: 'OnThisDayYear';
  /** The day it was then, as YYYY-MM-DD */
  date: Scalars['String']['output'];
  /** The names of its events that don't repeat */
  events: Array<Scalars['String']['output']>;
  /** Of its workouts */
  exerciseIds: Array<Scalars['Int']['output']>;
};

export type GQPageInfo = {
  __typename: 'PageInfo';
  endCursor?: Maybe<Scalars['String']['output']>;
  hasNextPage: Scalars['Boolean']['output'];
  hasPreviousPage: Scalars['Boolean']['output'];
  startCursor?: Maybe<Scalars['String']['output']>;
};

export type GQQuery = {
  __typename: 'Query';
  hello?: Maybe<Scalars['String']['output']>;
  user?: Maybe<GQUser>;
};

export type GQRespondToEventInput = {
  id: Scalars['ID']['input'];
  isSeries?: InputMaybe<Scalars['Boolean']['input']>;
  /** accepted, tentative or declined */
  response: Scalars['String']['input'];
};

/**
 * All the events by a name. Without an id, for the cache to not keep every one
 * that's found.
 */
export type GQSearchEvent = {
  __typename: 'SearchEvent';
  /** How many there are by the name */
  count: Scalars['Int']['output'];
  end: Scalars['Date']['output'];
  /** Of the next there is, or else of the last there was, as are its times */
  eventId: Scalars['ID']['output'];
  location?: Maybe<Scalars['String']['output']>;
  start: Scalars['Date']['output'];
  summary: Scalars['String']['output'];
};

export type GQSearchResults = {
  __typename: 'SearchResults';
  /** Those to come first, the soonest at the top, then those that were, the latest at the top */
  events: Array<GQSearchEvent>;
  /** What was searched for, as the cache only keeps the latest */
  text: Scalars['String']['output'];
  /** Those still to do first, the soonest due at the top, then those done, the latest at the top */
  todos: Array<GQTodo>;
};

export type GQServingSize = {
  __typename: 'ServingSize';
  nutritionMultiplier: Scalars['Float']['output'];
  unit: Scalars['String']['output'];
  value: Scalars['Float']['output'];
};

export type GQSetEventCountdownInput = {
  /** What its chip shows, an emoji or up to four letters, null for the usual one. Left as it is when not given. */
  emoji?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
  isCountedDown: Scalars['Boolean']['input'];
};

export type GQSetNextSetLocationInput = {
  exerciseScheduleId: Scalars['ID']['input'];
  /** Where the set that's due is done instead; none, or where it'd be done anyway, undoes that */
  locationId?: InputMaybe<Scalars['String']['input']>;
};

export type GQSetNextSetLocationPayload = {
  __typename: 'SetNextSetLocationPayload';
  exerciseSchedule?: Maybe<GQExerciseSchedule>;
};

export type GQSetTodoScheduleLocationInput = {
  /** Anywhere when left out */
  locationId?: InputMaybe<Scalars['String']['input']>;
  todoScheduleId: Scalars['ID']['input'];
};

export type GQSetTodoScheduleLocationPayload = {
  __typename: 'SetTodoScheduleLocationPayload';
  /** When it's next due, unless it's turned off */
  goalTodo?: Maybe<GQGoalTodo>;
};

export type GQSleep = GQJournalEntry & {
  __typename: 'Sleep';
  /** Where a goal sleep is slept, when it's an address that isn't a location */
  address?: Maybe<Scalars['String']['output']>;
  deviceId?: Maybe<Scalars['String']['output']>;
  endedAt: Scalars['Date']['output'];
  id: Scalars['ID']['output'];
  /** A goal sleep's ideal wake-up, when it's been moved by hand */
  idealEndedAt?: Maybe<Scalars['Date']['output']>;
  /** A goal sleep's ideal bedtime, when it's been moved by hand */
  idealStartedAt?: Maybe<Scalars['Date']['output']>;
  /** Where a goal sleep is slept, when it's not at home */
  locationId?: Maybe<Scalars['String']['output']>;
  /** Why a goal sleep's bedtime is earlier than usual */
  plan?: Maybe<GQSleepPlan>;
  startedAt: Scalars['Date']['output'];
  totalSleepTime: Scalars['Float']['output'];
};

/** What has to be set off for in the morning after a goal sleep */
export type GQSleepPlan = {
  __typename: 'SleepPlan';
  /** The address it's at, when that isn't a location's */
  address?: Maybe<Scalars['String']['output']>;
  getReadySeconds: Scalars['Float']['output'];
  /** The location the way there starts from: home, or where the night's slept. None when there's no way there, or it couldn't be planned, like from somewhere not on the map, and is guessed. */
  originLocationId?: Maybe<Scalars['String']['output']>;
  /** The location it's at, when it's at one */
  placeLocationId?: Maybe<Scalars['String']['output']>;
  start: Scalars['Date']['output'];
  summary: Scalars['String']['output'];
  travelSeconds: Scalars['Float']['output'];
};

/** When to go to bed and for how long, for the goal nights */
export type GQSleepSchedule = {
  __typename: 'SleepSchedule';
  /** By the weekday of the evening, 0 being Sunday, in minutes after the evening's midnight */
  bedtimes: Array<Scalars['Int']['output']>;
  getReadyMinutes: Scalars['Int']['output'];
  sleepMinutes: Scalars['Int']['output'];
};

export type GQSnoozeExerciseScheduleInput = {
  exerciseScheduleId: Scalars['ID']['input'];
  snoozedUntil?: InputMaybe<Scalars['Date']['input']>;
};

export type GQSnoozeExerciseSchedulePayload = {
  __typename: 'SnoozeExerciseSchedulePayload';
  exerciseSchedule?: Maybe<GQExerciseSchedule>;
};

export type GQSnoozeTodoScheduleInput = {
  /** None unsnoozes it */
  snoozedUntil?: InputMaybe<Scalars['Date']['input']>;
  todoScheduleId: Scalars['ID']['input'];
  /** A done todo of it to delete, for when it's snoozed instead of done */
  undoneTodoId?: InputMaybe<Scalars['ID']['input']>;
};

export type GQSnoozeTodoSchedulePayload = {
  __typename: 'SnoozeTodoSchedulePayload';
  goalTodo?: Maybe<GQGoalTodo>;
};

export type GQTodo = GQJournalEntry & {
  __typename: 'Todo';
  completed?: Maybe<Scalars['Date']['output']>;
  created?: Maybe<Scalars['Date']['output']>;
  due?: Maybe<Scalars['Date']['output']>;
  id: Scalars['ID']['output'];
  /** Where it's done, if anywhere in particular */
  locationId?: Maybe<Scalars['String']['output']>;
  summary?: Maybe<Scalars['String']['output']>;
  /** The goal it was done for */
  todoScheduleId?: Maybe<Scalars['ID']['output']>;
};

export type GQTodoInput = {
  completed?: InputMaybe<Scalars['Date']['input']>;
  due?: InputMaybe<Scalars['Date']['input']>;
  locationId?: InputMaybe<Scalars['String']['input']>;
  summary?: InputMaybe<Scalars['String']['input']>;
};

export type GQTodoSchedule = {
  __typename: 'TodoSchedule';
  enabled: Scalars['Boolean']['output'];
  frequency: GQDuration;
  id: Scalars['ID']['output'];
  /** Where its todos are done, if anywhere in particular */
  locationId?: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  snoozedUntil?: Maybe<Scalars['Date']['output']>;
};

export type GQTrip = GQJournalEntry & {
  __typename: 'Trip';
  end: Scalars['Date']['output'];
  id: Scalars['ID']['output'];
  legs: Array<GQTripLeg>;
  start: Scalars['Date']['output'];
};

export type GQTripLeg = {
  __typename: 'TripLeg';
  badgeColor: Scalars['String']['output'];
  badgeText: Scalars['String']['output'];
  badgeTextColor: Scalars['String']['output'];
  end: Scalars['Date']['output'];
  from: Scalars['String']['output'];
  /** Where the station it starts from is */
  fromLatitude: Scalars['Float']['output'];
  fromLongitude: Scalars['Float']['output'];
  mode: Scalars['String']['output'];
  start: Scalars['Date']['output'];
  to: Scalars['String']['output'];
  /** Where the station it ends at is */
  toLatitude: Scalars['Float']['output'];
  toLongitude: Scalars['Float']['output'];
};

export type GQUnsnoozeExerciseScheduleInput = {
  exerciseScheduleId: Scalars['ID']['input'];
};

export type GQUnsnoozeExerciseSchedulePayload = {
  __typename: 'UnsnoozeExerciseSchedulePayload';
  exerciseSchedule?: Maybe<GQExerciseSchedule>;
};

export type GQUpdateEventInput = {
  data: GQEventInput;
  id: Scalars['ID']['input'];
  /** Whether to email the guests about it */
  isTellingGuests?: InputMaybe<Scalars['Boolean']['input']>;
  /** Only itself if it isn't given */
  scope?: InputMaybe<GQEventScope>;
  /** The event's, for a change made elsewhere since not to be lost */
  version: Scalars['String']['input'];
};

export type GQUpdateEventPayload = {
  __typename: 'UpdateEventPayload';
  /** None if it's declined, or its occurrences have other ids now */
  event?: Maybe<GQEvent>;
};

export type GQUpdateTodoInput = {
  data: GQTodoInput;
  id: Scalars['ID']['input'];
};

export type GQUpdateTodoPayload = {
  __typename: 'UpdateTodoPayload';
  /** None if it was a goal's and got unticked, which deletes it */
  todo?: Maybe<GQTodo>;
};

export type GQUpdateWorkoutDataExercisesInput = {
  comment?: InputMaybe<Scalars['String']['input']>;
  displayName?: InputMaybe<Scalars['String']['input']>;
  exerciseId: Scalars['Int']['input'];
  id: Scalars['ID']['input'];
  sets: Array<GQUpdateWorkoutDataWorkoutSetInput>;
};

export type GQUpdateWorkoutDataInput = {
  exercises: Array<GQUpdateWorkoutDataExercisesInput>;
  locationId?: InputMaybe<Scalars['String']['input']>;
  source?: InputMaybe<Scalars['String']['input']>;
  workedOutAt?: InputMaybe<Scalars['Date']['input']>;
};

export type GQUpdateWorkoutDataWorkoutSetInput = {
  comment?: InputMaybe<Scalars['String']['input']>;
  createdAt?: InputMaybe<Scalars['Date']['input']>;
  id: Scalars['ID']['input'];
  inputs: Array<GQUpdateWorkoutDataWorkoutSetInputInput>;
  meta?: InputMaybe<Array<GQUpdateWorkoutDataWorkoutSetMetaInput>>;
  updatedAt?: InputMaybe<Scalars['Date']['input']>;
};

export type GQUpdateWorkoutDataWorkoutSetInputInput = {
  assistType?: InputMaybe<Scalars['String']['input']>;
  unit?: InputMaybe<Scalars['String']['input']>;
  value?: InputMaybe<Scalars['Float']['input']>;
};

export type GQUpdateWorkoutDataWorkoutSetMetaInput = {
  key: Scalars['String']['input'];
  value: Scalars['String']['input'];
};

export type GQUpdateWorkoutInput = {
  data: GQUpdateWorkoutDataInput;
  id: Scalars['ID']['input'];
};

export type GQUpdateWorkoutPayload = {
  __typename: 'UpdateWorkoutPayload';
  workout?: Maybe<GQWorkout>;
};

export type GQUpdateWorkoutWorkedOutAtDataInput = {
  workedOutAt: Scalars['Date']['input'];
};

export type GQUpdateWorkoutWorkedOutAtInput = {
  data: GQUpdateWorkoutWorkedOutAtDataInput;
  id: Scalars['ID']['input'];
};

export type GQUser = {
  __typename: 'User';
  availableBalance?: Maybe<Scalars['Float']['output']>;
  /** Whether io has been allowed to change what's in their Google calendars */
  canEditCalendars?: Maybe<Scalars['Boolean']['output']>;
  /** Their events to come that they count down to, soonest first */
  countdownEvents?: Maybe<Array<GQEvent>>;
  /** All of them, or just those of one kind */
  dataSources?: Maybe<Array<GQUserDataSource>>;
  email?: Maybe<Scalars['String']['output']>;
  emailVerified?: Maybe<Scalars['Boolean']['output']>;
  events?: Maybe<Array<GQEvent>>;
  exerciseSchedules?: Maybe<Array<GQExerciseSchedule>>;
  exerciseStats?: Maybe<Array<GQExerciseStat>>;
  fatRatio?: Maybe<Scalars['Float']['output']>;
  fatRatioTimeSeries?: Maybe<Array<GQFloatTimeSeriesEntry>>;
  foodEntries?: Maybe<Array<GQFoodEntry>>;
  futureBusynessFraction?: Maybe<Scalars['Float']['output']>;
  id: Scalars['ID']['output'];
  image?: Maybe<Scalars['String']['output']>;
  inboxEmailCount?: Maybe<Scalars['Int']['output']>;
  journalEntries: GQJournalEntriesConnection;
  journalEntry?: Maybe<GQJournalEntryUnion>;
  locations?: Maybe<Array<GQLocation>>;
  name: Scalars['String']['output'];
  nextSets?: Maybe<Array<GQGoalSet>>;
  /** What they did on a day's date in the years before it, the day as YYYY-MM-DD */
  onThisDay?: Maybe<GQOnThisDay>;
  pastBusynessFraction?: Maybe<Scalars['Float']['output']>;
  /** Their events and todos with this in their name */
  search?: Maybe<GQSearchResults>;
  sleepDebt?: Maybe<Scalars['Float']['output']>;
  sleepDebtFraction?: Maybe<Scalars['Float']['output']>;
  sleepDebtFractionTimeSeries?: Maybe<Array<GQFloatTimeSeriesEntry>>;
  sleepSchedule: GQSleepSchedule;
  sleeps?: Maybe<Array<GQSleep>>;
  timeZone?: Maybe<Scalars['String']['output']>;
  /** Those without an exercise */
  todoSchedules?: Maybe<Array<GQTodoSchedule>>;
  todos?: Maybe<Array<GQTodo>>;
  trips?: Maybe<Array<GQTrip>>;
  /**
   * The weather closest in time to `at` (within a few hours), near `geohash`,
   * or the location of the user's weather data source
   */
  weather?: Maybe<GQWeather>;
  weight?: Maybe<Scalars['Float']['output']>;
  weightTimeSeries?: Maybe<Array<GQFloatTimeSeriesEntry>>;
  workout?: Maybe<GQWorkout>;
  workouts?: Maybe<Array<GQWorkout>>;
};


export type GQUserDataSourcesArgs = {
  source?: InputMaybe<Scalars['String']['input']>;
};


export type GQUserEventsArgs = {
  interval: GQIntervalInput;
};


export type GQUserFoodEntriesArgs = {
  interval: GQIntervalInput;
};


export type GQUserJournalEntriesArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  before?: InputMaybe<Scalars['String']['input']>;
  includeSpanning?: InputMaybe<Scalars['Boolean']['input']>;
  on?: InputMaybe<Scalars['String']['input']>;
  type?: InputMaybe<Scalars['String']['input']>;
  types?: InputMaybe<Array<Scalars['String']['input']>>;
};


export type GQUserJournalEntryArgs = {
  id: Scalars['ID']['input'];
  type: Scalars['String']['input'];
};


export type GQUserNextSetsArgs = {
  asOf?: InputMaybe<Scalars['Date']['input']>;
  exerciseIds?: InputMaybe<Array<Scalars['Int']['input']>>;
};


export type GQUserOnThisDayArgs = {
  date: Scalars['String']['input'];
};


export type GQUserSearchArgs = {
  text: Scalars['String']['input'];
};


export type GQUserSleepsArgs = {
  interval: GQIntervalInput;
};


export type GQUserTodosArgs = {
  interval?: InputMaybe<GQIntervalInput>;
};


export type GQUserWeatherArgs = {
  at: Scalars['Date']['input'];
  geohash?: InputMaybe<Scalars['String']['input']>;
};


export type GQUserWorkoutArgs = {
  id: Scalars['ID']['input'];
};


export type GQUserWorkoutsArgs = {
  interval: GQIntervalInput;
};

export type GQUserDataSource = {
  __typename: 'UserDataSource';
  config?: Maybe<Scalars['JSON']['output']>;
  createdAt: Scalars['Date']['output'];
  id: Scalars['ID']['output'];
  lastAttemptedAt?: Maybe<Scalars['Date']['output']>;
  lastError?: Maybe<Scalars['String']['output']>;
  lastFailedAt?: Maybe<Scalars['Date']['output']>;
  lastFailedRuntime?: Maybe<Scalars['Float']['output']>;
  lastResult?: Maybe<Scalars['String']['output']>;
  lastSuccessfulAt?: Maybe<Scalars['Date']['output']>;
  lastSuccessfulRuntime?: Maybe<Scalars['Float']['output']>;
  lastSyncedAt?: Maybe<Scalars['Date']['output']>;
  name: Scalars['String']['output'];
  paused?: Maybe<Scalars['Boolean']['output']>;
  source: Scalars['String']['output'];
  updatedAt: Scalars['Date']['output'];
  /** The user's own page at the source, or its closest when it has none */
  url?: Maybe<Scalars['String']['output']>;
};

export type GQWeather = {
  __typename: 'Weather';
  cloudCover?: Maybe<Scalars['Float']['output']>;
  humidity?: Maybe<Scalars['Float']['output']>;
  precipitationIntensity?: Maybe<Scalars['Float']['output']>;
  precipitationProbability?: Maybe<Scalars['Float']['output']>;
  precipitationType?: Maybe<Scalars['Int']['output']>;
  startTime: Scalars['Date']['output'];
  temperatureApparent?: Maybe<Scalars['Float']['output']>;
  weatherCode?: Maybe<Scalars['Int']['output']>;
  windGust?: Maybe<Scalars['Float']['output']>;
  windSpeed?: Maybe<Scalars['Float']['output']>;
};

export type GQWorkout = GQJournalEntry & {
  __typename: 'Workout';
  createdAt: Scalars['Date']['output'];
  exercises: Array<GQWorkoutExercise>;
  id: Scalars['ID']['output'];
  location?: Maybe<GQLocation>;
  locationId?: Maybe<Scalars['String']['output']>;
  materializedAt?: Maybe<Scalars['Date']['output']>;
  source?: Maybe<Scalars['String']['output']>;
  updatedAt: Scalars['Date']['output'];
  workedOutAt: Scalars['Date']['output'];
};

export type GQWorkoutExercise = {
  __typename: 'WorkoutExercise';
  comment?: Maybe<Scalars['String']['output']>;
  displayName?: Maybe<Scalars['String']['output']>;
  exerciseId: Scalars['Int']['output'];
  exerciseInfo: GQExerciseInfo;
  id: Scalars['ID']['output'];
  /** Which PRs every one of the sets was when it was done, unless it's climbing */
  setPRs?: Maybe<Array<GQWorkoutSetPRs>>;
  sets: Array<GQWorkoutSet>;
};

export type GQWorkoutSet = {
  __typename: 'WorkoutSet';
  comment?: Maybe<Scalars['String']['output']>;
  createdAt?: Maybe<Scalars['Date']['output']>;
  id: Scalars['ID']['output'];
  inputs: Array<GQWorkoutSetInput>;
  meta?: Maybe<Array<GQWorkoutSetMeta>>;
  updatedAt?: Maybe<Scalars['Date']['output']>;
};

export type GQWorkoutSetInput = {
  __typename: 'WorkoutSetInput';
  assistType?: Maybe<Scalars['String']['output']>;
  unit?: Maybe<Scalars['String']['output']>;
  value?: Maybe<Scalars['Float']['output']>;
};

export type GQWorkoutSetInputOption = {
  __typename: 'WorkoutSetInputOption';
  value?: Maybe<Scalars['String']['output']>;
};

export type GQWorkoutSetMeta = {
  __typename: 'WorkoutSetMeta';
  key: Scalars['String']['output'];
  value: Scalars['String']['output'];
};

export type GQWorkoutSetPRs = {
  __typename: 'WorkoutSetPRs';
  allTimePR: Scalars['Boolean']['output'];
  oneYearPR: Scalars['Boolean']['output'];
  threeMonthPR: Scalars['Boolean']['output'];
};



export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;



/** Mapping of union types */
export type GQResolversUnionTypes<_RefType extends Record<string, unknown>> = {
  JournalEntryUnion:
    | ( GQAchievement )
    | ( GQDelivery )
    | ( GQEvent )
    | ( GQGoalSet )
    | ( GQGoalTodo )
    | ( GQMeal )
    | ( GQSleep )
    | ( GQTodo )
    | ( GQTrip )
    | ( GQWorkout )
  ;
};

/** Mapping of interface types */
export type GQResolversInterfaceTypes<_RefType extends Record<string, unknown>> = {
  JournalEntry:
    | ( GQAchievement )
    | ( GQDelivery )
    | ( GQEvent )
    | ( GQGoalSet )
    | ( GQGoalTodo )
    | ( GQMeal )
    | ( GQSleep )
    | ( GQTodo )
    | ( GQTrip )
    | ( GQWorkout )
  ;
};

/** Mapping between all available schema types and the resolvers types */
export type GQResolversTypes = {
  Achievement: ResolverTypeWrapper<GQAchievement>;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  Float: ResolverTypeWrapper<Scalars['Float']['output']>;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  BoulderCircuit: ResolverTypeWrapper<GQBoulderCircuit>;
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  CaloriesUnit: ResolverTypeWrapper<GQCaloriesUnit>;
  CompleteTodoScheduleInput: GQCompleteTodoScheduleInput;
  CompleteTodoSchedulePayload: ResolverTypeWrapper<GQCompleteTodoSchedulePayload>;
  CreateEventInput: GQCreateEventInput;
  CreateTodoInput: GQCreateTodoInput;
  CreateTodoPayload: ResolverTypeWrapper<GQCreateTodoPayload>;
  CreateWorkoutDataExercisesInput: GQCreateWorkoutDataExercisesInput;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  CreateWorkoutDataInput: GQCreateWorkoutDataInput;
  CreateWorkoutDataWorkoutSetInput: GQCreateWorkoutDataWorkoutSetInput;
  CreateWorkoutDataWorkoutSetInputInput: GQCreateWorkoutDataWorkoutSetInputInput;
  CreateWorkoutDataWorkoutSetMetaInput: GQCreateWorkoutDataWorkoutSetMetaInput;
  CreateWorkoutInput: GQCreateWorkoutInput;
  Date: ResolverTypeWrapper<Scalars['Date']['output']>;
  DeleteEventInput: GQDeleteEventInput;
  Delivery: ResolverTypeWrapper<GQDelivery>;
  Duration: ResolverTypeWrapper<GQDuration>;
  Event: ResolverTypeWrapper<GQEvent>;
  EventGuest: ResolverTypeWrapper<GQEventGuest>;
  EventInput: GQEventInput;
  EventScope: GQEventScope;
  ExerciseInfo: ResolverTypeWrapper<GQExerciseInfo>;
  ExerciseInfoInput: ResolverTypeWrapper<GQExerciseInfoInput>;
  ExerciseInfoInstruction: ResolverTypeWrapper<GQExerciseInfoInstruction>;
  ExerciseInfoTag: ResolverTypeWrapper<GQExerciseInfoTag>;
  ExerciseSchedule: ResolverTypeWrapper<GQExerciseSchedule>;
  ExerciseStat: ResolverTypeWrapper<GQExerciseStat>;
  FloatTimeSeriesEntry: ResolverTypeWrapper<GQFloatTimeSeriesEntry>;
  Food: ResolverTypeWrapper<GQFood>;
  FoodEntry: ResolverTypeWrapper<GQFoodEntry>;
  GoalSet: ResolverTypeWrapper<GQGoalSet>;
  GoalTodo: ResolverTypeWrapper<GQGoalTodo>;
  IntervalInput: GQIntervalInput;
  JSON: ResolverTypeWrapper<Scalars['JSON']['output']>;
  JSONObject: ResolverTypeWrapper<Scalars['JSONObject']['output']>;
  JournalEntriesConnection: ResolverTypeWrapper<Omit<GQJournalEntriesConnection, 'nodes'> & { nodes: AsyncIterable<GQJournalEntryUnion> }>;
  JournalEntry: ResolverTypeWrapper<GQResolversInterfaceTypes<GQResolversTypes>['JournalEntry']>;
  JournalEntryUnion: ResolverTypeWrapper<GQResolversUnionTypes<GQResolversTypes>['JournalEntryUnion']>;
  Location: ResolverTypeWrapper<GQLocation>;
  Meal: ResolverTypeWrapper<GQMeal>;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  NutritionalContents: ResolverTypeWrapper<GQNutritionalContents>;
  OnThisDay: ResolverTypeWrapper<GQOnThisDay>;
  OnThisDayYear: ResolverTypeWrapper<GQOnThisDayYear>;
  PageInfo: ResolverTypeWrapper<GQPageInfo>;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  RespondToEventInput: GQRespondToEventInput;
  SearchEvent: ResolverTypeWrapper<GQSearchEvent>;
  SearchResults: ResolverTypeWrapper<GQSearchResults>;
  ServingSize: ResolverTypeWrapper<GQServingSize>;
  SetEventCountdownInput: GQSetEventCountdownInput;
  SetNextSetLocationInput: GQSetNextSetLocationInput;
  SetNextSetLocationPayload: ResolverTypeWrapper<GQSetNextSetLocationPayload>;
  SetTodoScheduleLocationInput: GQSetTodoScheduleLocationInput;
  SetTodoScheduleLocationPayload: ResolverTypeWrapper<GQSetTodoScheduleLocationPayload>;
  Sleep: ResolverTypeWrapper<GQSleep>;
  SleepPlan: ResolverTypeWrapper<GQSleepPlan>;
  SleepSchedule: ResolverTypeWrapper<GQSleepSchedule>;
  SnoozeExerciseScheduleInput: GQSnoozeExerciseScheduleInput;
  SnoozeExerciseSchedulePayload: ResolverTypeWrapper<GQSnoozeExerciseSchedulePayload>;
  SnoozeTodoScheduleInput: GQSnoozeTodoScheduleInput;
  SnoozeTodoSchedulePayload: ResolverTypeWrapper<GQSnoozeTodoSchedulePayload>;
  Todo: ResolverTypeWrapper<GQTodo>;
  TodoInput: GQTodoInput;
  TodoSchedule: ResolverTypeWrapper<GQTodoSchedule>;
  Trip: ResolverTypeWrapper<GQTrip>;
  TripLeg: ResolverTypeWrapper<GQTripLeg>;
  UnsnoozeExerciseScheduleInput: GQUnsnoozeExerciseScheduleInput;
  UnsnoozeExerciseSchedulePayload: ResolverTypeWrapper<GQUnsnoozeExerciseSchedulePayload>;
  UpdateEventInput: GQUpdateEventInput;
  UpdateEventPayload: ResolverTypeWrapper<GQUpdateEventPayload>;
  UpdateTodoInput: GQUpdateTodoInput;
  UpdateTodoPayload: ResolverTypeWrapper<GQUpdateTodoPayload>;
  UpdateWorkoutDataExercisesInput: GQUpdateWorkoutDataExercisesInput;
  UpdateWorkoutDataInput: GQUpdateWorkoutDataInput;
  UpdateWorkoutDataWorkoutSetInput: GQUpdateWorkoutDataWorkoutSetInput;
  UpdateWorkoutDataWorkoutSetInputInput: GQUpdateWorkoutDataWorkoutSetInputInput;
  UpdateWorkoutDataWorkoutSetMetaInput: GQUpdateWorkoutDataWorkoutSetMetaInput;
  UpdateWorkoutInput: GQUpdateWorkoutInput;
  UpdateWorkoutPayload: ResolverTypeWrapper<GQUpdateWorkoutPayload>;
  UpdateWorkoutWorkedOutAtDataInput: GQUpdateWorkoutWorkedOutAtDataInput;
  UpdateWorkoutWorkedOutAtInput: GQUpdateWorkoutWorkedOutAtInput;
  User: ResolverTypeWrapper<Omit<GQUser, 'journalEntries' | 'journalEntry'> & { journalEntries: GQResolversTypes['JournalEntriesConnection'], journalEntry?: Maybe<GQResolversTypes['JournalEntryUnion']> }>;
  UserDataSource: ResolverTypeWrapper<GQUserDataSource>;
  Weather: ResolverTypeWrapper<GQWeather>;
  Workout: ResolverTypeWrapper<GQWorkout>;
  WorkoutExercise: ResolverTypeWrapper<GQWorkoutExercise>;
  WorkoutSet: ResolverTypeWrapper<GQWorkoutSet>;
  WorkoutSetInput: ResolverTypeWrapper<GQWorkoutSetInput>;
  WorkoutSetInputOption: ResolverTypeWrapper<GQWorkoutSetInputOption>;
  WorkoutSetMeta: ResolverTypeWrapper<GQWorkoutSetMeta>;
  WorkoutSetPRs: ResolverTypeWrapper<GQWorkoutSetPRs>;
};

/** Mapping between all available schema types and the resolvers parents */
export type GQResolversParentTypes = {
  Achievement: GQAchievement;
  String: Scalars['String']['output'];
  Float: Scalars['Float']['output'];
  ID: Scalars['ID']['output'];
  BoulderCircuit: GQBoulderCircuit;
  Boolean: Scalars['Boolean']['output'];
  CaloriesUnit: GQCaloriesUnit;
  CompleteTodoScheduleInput: GQCompleteTodoScheduleInput;
  CompleteTodoSchedulePayload: GQCompleteTodoSchedulePayload;
  CreateEventInput: GQCreateEventInput;
  CreateTodoInput: GQCreateTodoInput;
  CreateTodoPayload: GQCreateTodoPayload;
  CreateWorkoutDataExercisesInput: GQCreateWorkoutDataExercisesInput;
  Int: Scalars['Int']['output'];
  CreateWorkoutDataInput: GQCreateWorkoutDataInput;
  CreateWorkoutDataWorkoutSetInput: GQCreateWorkoutDataWorkoutSetInput;
  CreateWorkoutDataWorkoutSetInputInput: GQCreateWorkoutDataWorkoutSetInputInput;
  CreateWorkoutDataWorkoutSetMetaInput: GQCreateWorkoutDataWorkoutSetMetaInput;
  CreateWorkoutInput: GQCreateWorkoutInput;
  Date: Scalars['Date']['output'];
  DeleteEventInput: GQDeleteEventInput;
  Delivery: GQDelivery;
  Duration: GQDuration;
  Event: GQEvent;
  EventGuest: GQEventGuest;
  EventInput: GQEventInput;
  ExerciseInfo: GQExerciseInfo;
  ExerciseInfoInput: GQExerciseInfoInput;
  ExerciseInfoInstruction: GQExerciseInfoInstruction;
  ExerciseInfoTag: GQExerciseInfoTag;
  ExerciseSchedule: GQExerciseSchedule;
  ExerciseStat: GQExerciseStat;
  FloatTimeSeriesEntry: GQFloatTimeSeriesEntry;
  Food: GQFood;
  FoodEntry: GQFoodEntry;
  GoalSet: GQGoalSet;
  GoalTodo: GQGoalTodo;
  IntervalInput: GQIntervalInput;
  JSON: Scalars['JSON']['output'];
  JSONObject: Scalars['JSONObject']['output'];
  JournalEntriesConnection: Omit<GQJournalEntriesConnection, 'nodes'> & { nodes: AsyncIterable<GQJournalEntryUnion> };
  JournalEntry: GQResolversInterfaceTypes<GQResolversParentTypes>['JournalEntry'];
  JournalEntryUnion: GQResolversUnionTypes<GQResolversParentTypes>['JournalEntryUnion'];
  Location: GQLocation;
  Meal: GQMeal;
  Mutation: Record<PropertyKey, never>;
  NutritionalContents: GQNutritionalContents;
  OnThisDay: GQOnThisDay;
  OnThisDayYear: GQOnThisDayYear;
  PageInfo: GQPageInfo;
  Query: Record<PropertyKey, never>;
  RespondToEventInput: GQRespondToEventInput;
  SearchEvent: GQSearchEvent;
  SearchResults: GQSearchResults;
  ServingSize: GQServingSize;
  SetEventCountdownInput: GQSetEventCountdownInput;
  SetNextSetLocationInput: GQSetNextSetLocationInput;
  SetNextSetLocationPayload: GQSetNextSetLocationPayload;
  SetTodoScheduleLocationInput: GQSetTodoScheduleLocationInput;
  SetTodoScheduleLocationPayload: GQSetTodoScheduleLocationPayload;
  Sleep: GQSleep;
  SleepPlan: GQSleepPlan;
  SleepSchedule: GQSleepSchedule;
  SnoozeExerciseScheduleInput: GQSnoozeExerciseScheduleInput;
  SnoozeExerciseSchedulePayload: GQSnoozeExerciseSchedulePayload;
  SnoozeTodoScheduleInput: GQSnoozeTodoScheduleInput;
  SnoozeTodoSchedulePayload: GQSnoozeTodoSchedulePayload;
  Todo: GQTodo;
  TodoInput: GQTodoInput;
  TodoSchedule: GQTodoSchedule;
  Trip: GQTrip;
  TripLeg: GQTripLeg;
  UnsnoozeExerciseScheduleInput: GQUnsnoozeExerciseScheduleInput;
  UnsnoozeExerciseSchedulePayload: GQUnsnoozeExerciseSchedulePayload;
  UpdateEventInput: GQUpdateEventInput;
  UpdateEventPayload: GQUpdateEventPayload;
  UpdateTodoInput: GQUpdateTodoInput;
  UpdateTodoPayload: GQUpdateTodoPayload;
  UpdateWorkoutDataExercisesInput: GQUpdateWorkoutDataExercisesInput;
  UpdateWorkoutDataInput: GQUpdateWorkoutDataInput;
  UpdateWorkoutDataWorkoutSetInput: GQUpdateWorkoutDataWorkoutSetInput;
  UpdateWorkoutDataWorkoutSetInputInput: GQUpdateWorkoutDataWorkoutSetInputInput;
  UpdateWorkoutDataWorkoutSetMetaInput: GQUpdateWorkoutDataWorkoutSetMetaInput;
  UpdateWorkoutInput: GQUpdateWorkoutInput;
  UpdateWorkoutPayload: GQUpdateWorkoutPayload;
  UpdateWorkoutWorkedOutAtDataInput: GQUpdateWorkoutWorkedOutAtDataInput;
  UpdateWorkoutWorkedOutAtInput: GQUpdateWorkoutWorkedOutAtInput;
  User: Omit<GQUser, 'journalEntries' | 'journalEntry'> & { journalEntries: GQResolversParentTypes['JournalEntriesConnection'], journalEntry?: Maybe<GQResolversParentTypes['JournalEntryUnion']> };
  UserDataSource: GQUserDataSource;
  Weather: GQWeather;
  Workout: GQWorkout;
  WorkoutExercise: GQWorkoutExercise;
  WorkoutSet: GQWorkoutSet;
  WorkoutSetInput: GQWorkoutSetInput;
  WorkoutSetInputOption: GQWorkoutSetInputOption;
  WorkoutSetMeta: GQWorkoutSetMeta;
  WorkoutSetPRs: GQWorkoutSetPRs;
};

export type GQAchievementResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Achievement'] = GQResolversParentTypes['Achievement']> = {
  description?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  gameIcon?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  gameName?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  globalPercentage?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  icon?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  unlockedAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  url?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type GQBoulderCircuitResolvers<ContextType = any, ParentType extends GQResolversParentTypes['BoulderCircuit'] = GQResolversParentTypes['BoulderCircuit']> = {
  createdAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  deletedAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  description?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  gradeEstimate?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  gradeRange?: Resolver<Maybe<Array<Maybe<GQResolversTypes['Float']>>>, ParentType, ContextType>;
  hasZones?: Resolver<Maybe<GQResolversTypes['Boolean']>, ParentType, ContextType>;
  holdColor?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  holdColorSecondary?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  labelColor?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  name?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  updatedAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
};

export type GQCaloriesUnitResolvers<ContextType = any, ParentType extends GQResolversParentTypes['CaloriesUnit'] = GQResolversParentTypes['CaloriesUnit']> = {
  unit?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
};

export type GQCompleteTodoSchedulePayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['CompleteTodoSchedulePayload'] = GQResolversParentTypes['CompleteTodoSchedulePayload']> = {
  goalTodo?: Resolver<Maybe<GQResolversTypes['GoalTodo']>, ParentType, ContextType>;
  todo?: Resolver<GQResolversTypes['Todo'], ParentType, ContextType>;
};

export type GQCreateTodoPayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['CreateTodoPayload'] = GQResolversParentTypes['CreateTodoPayload']> = {
  todo?: Resolver<Maybe<GQResolversTypes['Todo']>, ParentType, ContextType>;
};

export interface GQDateScalarConfig extends GraphQLScalarTypeConfig<GQResolversTypes['Date'], any> {
  name: 'Date';
}

export type GQDeliveryResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Delivery'] = GQResolversParentTypes['Delivery']> = {
  from?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  status?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  timestamp?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  url?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type GQDurationResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Duration'] = GQResolversParentTypes['Duration']> = {
  days?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  hours?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  minutes?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  months?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  seconds?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  weeks?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  years?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
};

export type GQEventResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Event'] = GQResolversParentTypes['Event']> = {
  countdownEmoji?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  created?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  dataSourceIds?: Resolver<Maybe<Array<GQResolversTypes['ID']>>, ParentType, ContextType>;
  datetype?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  due?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  end?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  guests?: Resolver<Maybe<Array<GQResolversTypes['EventGuest']>>, ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  isOrganizer?: Resolver<Maybe<GQResolversTypes['Boolean']>, ParentType, ContextType>;
  location?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  response?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  seriesId?: Resolver<Maybe<GQResolversTypes['ID']>, ParentType, ContextType>;
  start?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  summary?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  transparency?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  url?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  version?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type GQEventGuestResolvers<ContextType = any, ParentType extends GQResolversParentTypes['EventGuest'] = GQResolversParentTypes['EventGuest']> = {
  isSelf?: Resolver<GQResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  response?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
};

export type GQExerciseInfoResolvers<ContextType = any, ParentType extends GQResolversParentTypes['ExerciseInfo'] = GQResolversParentTypes['ExerciseInfo']> = {
  aliases?: Resolver<Array<GQResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  inputs?: Resolver<Array<GQResolversTypes['ExerciseInfoInput']>, ParentType, ContextType>;
  instructions?: Resolver<Maybe<Array<GQResolversTypes['ExerciseInfoInstruction']>>, ParentType, ContextType>;
  isHidden?: Resolver<GQResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  tags?: Resolver<Maybe<Array<GQResolversTypes['ExerciseInfoTag']>>, ParentType, ContextType>;
};

export type GQExerciseInfoInputResolvers<ContextType = any, ParentType extends GQResolversParentTypes['ExerciseInfoInput'] = GQResolversParentTypes['ExerciseInfoInput']> = {
  options?: Resolver<Maybe<Array<GQResolversTypes['WorkoutSetInputOption']>>, ParentType, ContextType>;
  type?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
};

export type GQExerciseInfoInstructionResolvers<ContextType = any, ParentType extends GQResolversParentTypes['ExerciseInfoInstruction'] = GQResolversParentTypes['ExerciseInfoInstruction']> = {
  value?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
};

export type GQExerciseInfoTagResolvers<ContextType = any, ParentType extends GQResolversParentTypes['ExerciseInfoTag'] = GQResolversParentTypes['ExerciseInfoTag']> = {
  name?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  type?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
};

export type GQExerciseScheduleResolvers<ContextType = any, ParentType extends GQResolversParentTypes['ExerciseSchedule'] = GQResolversParentTypes['ExerciseSchedule']> = {
  baseWeight?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  deloadFactor?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  enabled?: Resolver<GQResolversTypes['Boolean'], ParentType, ContextType>;
  exerciseId?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  exerciseInfo?: Resolver<GQResolversTypes['ExerciseInfo'], ParentType, ContextType>;
  frequency?: Resolver<GQResolversTypes['Duration'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  increment?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  locationId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  nextSet?: Resolver<Maybe<GQResolversTypes['GoalSet']>, ParentType, ContextType>;
  snoozedUntil?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  workingReps?: Resolver<Maybe<GQResolversTypes['Int']>, ParentType, ContextType>;
  workingSets?: Resolver<Maybe<GQResolversTypes['Int']>, ParentType, ContextType>;
};

export type GQExerciseStatResolvers<ContextType = any, ParentType extends GQResolversParentTypes['ExerciseStat'] = GQResolversParentTypes['ExerciseStat']> = {
  exerciseCount?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  exerciseId?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  monthlyCount?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  quarterlyCount?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  workedOutAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
};

export type GQFloatTimeSeriesEntryResolvers<ContextType = any, ParentType extends GQResolversParentTypes['FloatTimeSeriesEntry'] = GQResolversParentTypes['FloatTimeSeriesEntry']> = {
  timestamp?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  value?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
};

export type GQFoodResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Food'] = GQResolversParentTypes['Food']> = {
  description?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  servingSizes?: Resolver<Maybe<Array<GQResolversTypes['ServingSize']>>, ParentType, ContextType>;
};

export type GQFoodEntryResolvers<ContextType = any, ParentType extends GQResolversParentTypes['FoodEntry'] = GQResolversParentTypes['FoodEntry']> = {
  datetime?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  food?: Resolver<GQResolversTypes['Food'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  mealName?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  nutritionalContents?: Resolver<Maybe<GQResolversTypes['NutritionalContents']>, ParentType, ContextType>;
  servingSize?: Resolver<Maybe<GQResolversTypes['ServingSize']>, ParentType, ContextType>;
  servings?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  type?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
};

export type GQGoalSetResolvers<ContextType = any, ParentType extends GQResolversParentTypes['GoalSet'] = GQResolversParentTypes['GoalSet']> = {
  dueOn?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  effortChange?: Resolver<Maybe<GQResolversTypes['WorkoutSetInput']>, ParentType, ContextType>;
  exerciseId?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  exerciseSchedule?: Resolver<GQResolversTypes['ExerciseSchedule'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  lastWorkedOutAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  locationId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  nextWorkingSetInputs?: Resolver<Maybe<Array<GQResolversTypes['WorkoutSetInput']>>, ParentType, ContextType>;
  nextWorkingSets?: Resolver<Maybe<GQResolversTypes['Int']>, ParentType, ContextType>;
  successful?: Resolver<Maybe<GQResolversTypes['Boolean']>, ParentType, ContextType>;
  usualLocationId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type GQGoalTodoResolvers<ContextType = any, ParentType extends GQResolversParentTypes['GoalTodo'] = GQResolversParentTypes['GoalTodo']> = {
  dueOn?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  lastDoneAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  todoSchedule?: Resolver<GQResolversTypes['TodoSchedule'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export interface GQJsonScalarConfig extends GraphQLScalarTypeConfig<GQResolversTypes['JSON'], any> {
  name: 'JSON';
}

export interface GQJsonObjectScalarConfig extends GraphQLScalarTypeConfig<GQResolversTypes['JSONObject'], any> {
  name: 'JSONObject';
}

export type GQJournalEntriesConnectionResolvers<ContextType = any, ParentType extends GQResolversParentTypes['JournalEntriesConnection'] = GQResolversParentTypes['JournalEntriesConnection']> = {
  nodes?: Resolver<Array<GQResolversTypes['JournalEntryUnion']>, ParentType, ContextType>;
  pageInfo?: Resolver<GQResolversTypes['PageInfo'], ParentType, ContextType>;
};

export type GQJournalEntryResolvers<ContextType = any, ParentType extends GQResolversParentTypes['JournalEntry'] = GQResolversParentTypes['JournalEntry']> = {
  __resolveType: TypeResolveFn<'Achievement' | 'Delivery' | 'Event' | 'GoalSet' | 'GoalTodo' | 'Meal' | 'Sleep' | 'Todo' | 'Trip' | 'Workout', ParentType, ContextType>;
};

export type GQJournalEntryUnionResolvers<ContextType = any, ParentType extends GQResolversParentTypes['JournalEntryUnion'] = GQResolversParentTypes['JournalEntryUnion']> = {
  __resolveType: TypeResolveFn<'Achievement' | 'Delivery' | 'Event' | 'GoalSet' | 'GoalTodo' | 'Meal' | 'Sleep' | 'Todo' | 'Trip' | 'Workout', ParentType, ContextType>;
};

export type GQLocationResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Location'] = GQResolversParentTypes['Location']> = {
  boulderCircuits?: Resolver<Maybe<Array<GQResolversTypes['BoulderCircuit']>>, ParentType, ContextType>;
  createdAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  isFavorite?: Resolver<Maybe<GQResolversTypes['Boolean']>, ParentType, ContextType>;
  knownAddresses?: Resolver<Maybe<Array<GQResolversTypes['String']>>, ParentType, ContextType>;
  latitude?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  longitude?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  mostRecentVisit?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  name?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  nightCount?: Resolver<Maybe<GQResolversTypes['Int']>, ParentType, ContextType>;
  updatedAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  userId?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  visitCount?: Resolver<Maybe<GQResolversTypes['Int']>, ParentType, ContextType>;
};

export type GQMealResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Meal'] = GQResolversParentTypes['Meal']> = {
  datetime?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  foodEntries?: Resolver<Array<GQResolversTypes['FoodEntry']>, ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  location?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  mealName?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  type?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  url?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type GQMutationResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Mutation'] = GQResolversParentTypes['Mutation']> = {
  completeTodoSchedule?: Resolver<Maybe<GQResolversTypes['CompleteTodoSchedulePayload']>, ParentType, ContextType, RequireFields<GQMutationCompleteTodoScheduleArgs, 'input'>>;
  createEvent?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType, RequireFields<GQMutationCreateEventArgs, 'input'>>;
  createTodo?: Resolver<Maybe<GQResolversTypes['CreateTodoPayload']>, ParentType, ContextType, RequireFields<GQMutationCreateTodoArgs, 'input'>>;
  createWorkout?: Resolver<Maybe<GQResolversTypes['UpdateWorkoutPayload']>, ParentType, ContextType, RequireFields<GQMutationCreateWorkoutArgs, 'input'>>;
  deleteEvent?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType, RequireFields<GQMutationDeleteEventArgs, 'input'>>;
  deleteTodo?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType, RequireFields<GQMutationDeleteTodoArgs, 'id'>>;
  respondToEvent?: Resolver<Maybe<GQResolversTypes['UpdateEventPayload']>, ParentType, ContextType, RequireFields<GQMutationRespondToEventArgs, 'input'>>;
  setEventCountdown?: Resolver<Maybe<GQResolversTypes['User']>, ParentType, ContextType, RequireFields<GQMutationSetEventCountdownArgs, 'input'>>;
  setNextSetLocation?: Resolver<Maybe<GQResolversTypes['SetNextSetLocationPayload']>, ParentType, ContextType, RequireFields<GQMutationSetNextSetLocationArgs, 'input'>>;
  setTodoScheduleLocation?: Resolver<Maybe<GQResolversTypes['SetTodoScheduleLocationPayload']>, ParentType, ContextType, RequireFields<GQMutationSetTodoScheduleLocationArgs, 'input'>>;
  snoozeExerciseSchedule?: Resolver<Maybe<GQResolversTypes['SnoozeExerciseSchedulePayload']>, ParentType, ContextType, RequireFields<GQMutationSnoozeExerciseScheduleArgs, 'input'>>;
  snoozeTodoSchedule?: Resolver<Maybe<GQResolversTypes['SnoozeTodoSchedulePayload']>, ParentType, ContextType, RequireFields<GQMutationSnoozeTodoScheduleArgs, 'input'>>;
  unsnoozeExerciseSchedule?: Resolver<Maybe<GQResolversTypes['UnsnoozeExerciseSchedulePayload']>, ParentType, ContextType, RequireFields<GQMutationUnsnoozeExerciseScheduleArgs, 'input'>>;
  updateEvent?: Resolver<Maybe<GQResolversTypes['UpdateEventPayload']>, ParentType, ContextType, RequireFields<GQMutationUpdateEventArgs, 'input'>>;
  updateTodo?: Resolver<Maybe<GQResolversTypes['UpdateTodoPayload']>, ParentType, ContextType, RequireFields<GQMutationUpdateTodoArgs, 'input'>>;
  updateWorkout?: Resolver<Maybe<GQResolversTypes['UpdateWorkoutPayload']>, ParentType, ContextType, RequireFields<GQMutationUpdateWorkoutArgs, 'input'>>;
  updateWorkoutWorkedOutAt?: Resolver<Maybe<GQResolversTypes['UpdateWorkoutPayload']>, ParentType, ContextType, RequireFields<GQMutationUpdateWorkoutWorkedOutAtArgs, 'input'>>;
};

export type GQNutritionalContentsResolvers<ContextType = any, ParentType extends GQResolversParentTypes['NutritionalContents'] = GQResolversParentTypes['NutritionalContents']> = {
  energy?: Resolver<GQResolversTypes['CaloriesUnit'], ParentType, ContextType>;
  protein?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
};

export type GQOnThisDayResolvers<ContextType = any, ParentType extends GQResolversParentTypes['OnThisDay'] = GQResolversParentTypes['OnThisDay']> = {
  date?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  years?: Resolver<Array<GQResolversTypes['OnThisDayYear']>, ParentType, ContextType>;
};

export type GQOnThisDayYearResolvers<ContextType = any, ParentType extends GQResolversParentTypes['OnThisDayYear'] = GQResolversParentTypes['OnThisDayYear']> = {
  date?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  events?: Resolver<Array<GQResolversTypes['String']>, ParentType, ContextType>;
  exerciseIds?: Resolver<Array<GQResolversTypes['Int']>, ParentType, ContextType>;
};

export type GQPageInfoResolvers<ContextType = any, ParentType extends GQResolversParentTypes['PageInfo'] = GQResolversParentTypes['PageInfo']> = {
  endCursor?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  hasNextPage?: Resolver<GQResolversTypes['Boolean'], ParentType, ContextType>;
  hasPreviousPage?: Resolver<GQResolversTypes['Boolean'], ParentType, ContextType>;
  startCursor?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
};

export type GQQueryResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Query'] = GQResolversParentTypes['Query']> = {
  hello?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  user?: Resolver<Maybe<GQResolversTypes['User']>, ParentType, ContextType>;
};

export type GQSearchEventResolvers<ContextType = any, ParentType extends GQResolversParentTypes['SearchEvent'] = GQResolversParentTypes['SearchEvent']> = {
  count?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  end?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  eventId?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  location?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  start?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  summary?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
};

export type GQSearchResultsResolvers<ContextType = any, ParentType extends GQResolversParentTypes['SearchResults'] = GQResolversParentTypes['SearchResults']> = {
  events?: Resolver<Array<GQResolversTypes['SearchEvent']>, ParentType, ContextType>;
  text?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  todos?: Resolver<Array<GQResolversTypes['Todo']>, ParentType, ContextType>;
};

export type GQServingSizeResolvers<ContextType = any, ParentType extends GQResolversParentTypes['ServingSize'] = GQResolversParentTypes['ServingSize']> = {
  nutritionMultiplier?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
  unit?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
};

export type GQSetNextSetLocationPayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['SetNextSetLocationPayload'] = GQResolversParentTypes['SetNextSetLocationPayload']> = {
  exerciseSchedule?: Resolver<Maybe<GQResolversTypes['ExerciseSchedule']>, ParentType, ContextType>;
};

export type GQSetTodoScheduleLocationPayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['SetTodoScheduleLocationPayload'] = GQResolversParentTypes['SetTodoScheduleLocationPayload']> = {
  goalTodo?: Resolver<Maybe<GQResolversTypes['GoalTodo']>, ParentType, ContextType>;
};

export type GQSleepResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Sleep'] = GQResolversParentTypes['Sleep']> = {
  address?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  deviceId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  endedAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  idealEndedAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  idealStartedAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  locationId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  plan?: Resolver<Maybe<GQResolversTypes['SleepPlan']>, ParentType, ContextType>;
  startedAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  totalSleepTime?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type GQSleepPlanResolvers<ContextType = any, ParentType extends GQResolversParentTypes['SleepPlan'] = GQResolversParentTypes['SleepPlan']> = {
  address?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  getReadySeconds?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
  originLocationId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  placeLocationId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  start?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  summary?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  travelSeconds?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
};

export type GQSleepScheduleResolvers<ContextType = any, ParentType extends GQResolversParentTypes['SleepSchedule'] = GQResolversParentTypes['SleepSchedule']> = {
  bedtimes?: Resolver<Array<GQResolversTypes['Int']>, ParentType, ContextType>;
  getReadyMinutes?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  sleepMinutes?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
};

export type GQSnoozeExerciseSchedulePayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['SnoozeExerciseSchedulePayload'] = GQResolversParentTypes['SnoozeExerciseSchedulePayload']> = {
  exerciseSchedule?: Resolver<Maybe<GQResolversTypes['ExerciseSchedule']>, ParentType, ContextType>;
};

export type GQSnoozeTodoSchedulePayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['SnoozeTodoSchedulePayload'] = GQResolversParentTypes['SnoozeTodoSchedulePayload']> = {
  goalTodo?: Resolver<Maybe<GQResolversTypes['GoalTodo']>, ParentType, ContextType>;
};

export type GQTodoResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Todo'] = GQResolversParentTypes['Todo']> = {
  completed?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  created?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  due?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  locationId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  summary?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  todoScheduleId?: Resolver<Maybe<GQResolversTypes['ID']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type GQTodoScheduleResolvers<ContextType = any, ParentType extends GQResolversParentTypes['TodoSchedule'] = GQResolversParentTypes['TodoSchedule']> = {
  enabled?: Resolver<GQResolversTypes['Boolean'], ParentType, ContextType>;
  frequency?: Resolver<GQResolversTypes['Duration'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  locationId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  name?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  snoozedUntil?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
};

export type GQTripResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Trip'] = GQResolversParentTypes['Trip']> = {
  end?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  legs?: Resolver<Array<GQResolversTypes['TripLeg']>, ParentType, ContextType>;
  start?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type GQTripLegResolvers<ContextType = any, ParentType extends GQResolversParentTypes['TripLeg'] = GQResolversParentTypes['TripLeg']> = {
  badgeColor?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  badgeText?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  badgeTextColor?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  end?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  from?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  fromLatitude?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
  fromLongitude?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
  mode?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  start?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  to?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  toLatitude?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
  toLongitude?: Resolver<GQResolversTypes['Float'], ParentType, ContextType>;
};

export type GQUnsnoozeExerciseSchedulePayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['UnsnoozeExerciseSchedulePayload'] = GQResolversParentTypes['UnsnoozeExerciseSchedulePayload']> = {
  exerciseSchedule?: Resolver<Maybe<GQResolversTypes['ExerciseSchedule']>, ParentType, ContextType>;
};

export type GQUpdateEventPayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['UpdateEventPayload'] = GQResolversParentTypes['UpdateEventPayload']> = {
  event?: Resolver<Maybe<GQResolversTypes['Event']>, ParentType, ContextType>;
};

export type GQUpdateTodoPayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['UpdateTodoPayload'] = GQResolversParentTypes['UpdateTodoPayload']> = {
  todo?: Resolver<Maybe<GQResolversTypes['Todo']>, ParentType, ContextType>;
};

export type GQUpdateWorkoutPayloadResolvers<ContextType = any, ParentType extends GQResolversParentTypes['UpdateWorkoutPayload'] = GQResolversParentTypes['UpdateWorkoutPayload']> = {
  workout?: Resolver<Maybe<GQResolversTypes['Workout']>, ParentType, ContextType>;
};

export type GQUserResolvers<ContextType = any, ParentType extends GQResolversParentTypes['User'] = GQResolversParentTypes['User']> = {
  availableBalance?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  canEditCalendars?: Resolver<Maybe<GQResolversTypes['Boolean']>, ParentType, ContextType>;
  countdownEvents?: Resolver<Maybe<Array<GQResolversTypes['Event']>>, ParentType, ContextType>;
  dataSources?: Resolver<Maybe<Array<GQResolversTypes['UserDataSource']>>, ParentType, ContextType, Partial<GQUserDataSourcesArgs>>;
  email?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  emailVerified?: Resolver<Maybe<GQResolversTypes['Boolean']>, ParentType, ContextType>;
  events?: Resolver<Maybe<Array<GQResolversTypes['Event']>>, ParentType, ContextType, RequireFields<GQUserEventsArgs, 'interval'>>;
  exerciseSchedules?: Resolver<Maybe<Array<GQResolversTypes['ExerciseSchedule']>>, ParentType, ContextType>;
  exerciseStats?: Resolver<Maybe<Array<GQResolversTypes['ExerciseStat']>>, ParentType, ContextType>;
  fatRatio?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  fatRatioTimeSeries?: Resolver<Maybe<Array<GQResolversTypes['FloatTimeSeriesEntry']>>, ParentType, ContextType>;
  foodEntries?: Resolver<Maybe<Array<GQResolversTypes['FoodEntry']>>, ParentType, ContextType, RequireFields<GQUserFoodEntriesArgs, 'interval'>>;
  futureBusynessFraction?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  image?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  inboxEmailCount?: Resolver<Maybe<GQResolversTypes['Int']>, ParentType, ContextType>;
  journalEntries?: Resolver<GQResolversTypes['JournalEntriesConnection'], ParentType, ContextType, RequireFields<GQUserJournalEntriesArgs, 'includeSpanning'>>;
  journalEntry?: Resolver<Maybe<GQResolversTypes['JournalEntryUnion']>, ParentType, ContextType, RequireFields<GQUserJournalEntryArgs, 'id' | 'type'>>;
  locations?: Resolver<Maybe<Array<GQResolversTypes['Location']>>, ParentType, ContextType>;
  name?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  nextSets?: Resolver<Maybe<Array<GQResolversTypes['GoalSet']>>, ParentType, ContextType, Partial<GQUserNextSetsArgs>>;
  onThisDay?: Resolver<Maybe<GQResolversTypes['OnThisDay']>, ParentType, ContextType, RequireFields<GQUserOnThisDayArgs, 'date'>>;
  pastBusynessFraction?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  search?: Resolver<Maybe<GQResolversTypes['SearchResults']>, ParentType, ContextType, RequireFields<GQUserSearchArgs, 'text'>>;
  sleepDebt?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  sleepDebtFraction?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  sleepDebtFractionTimeSeries?: Resolver<Maybe<Array<GQResolversTypes['FloatTimeSeriesEntry']>>, ParentType, ContextType>;
  sleepSchedule?: Resolver<GQResolversTypes['SleepSchedule'], ParentType, ContextType>;
  sleeps?: Resolver<Maybe<Array<GQResolversTypes['Sleep']>>, ParentType, ContextType, RequireFields<GQUserSleepsArgs, 'interval'>>;
  timeZone?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  todoSchedules?: Resolver<Maybe<Array<GQResolversTypes['TodoSchedule']>>, ParentType, ContextType>;
  todos?: Resolver<Maybe<Array<GQResolversTypes['Todo']>>, ParentType, ContextType, Partial<GQUserTodosArgs>>;
  trips?: Resolver<Maybe<Array<GQResolversTypes['Trip']>>, ParentType, ContextType>;
  weather?: Resolver<Maybe<GQResolversTypes['Weather']>, ParentType, ContextType, RequireFields<GQUserWeatherArgs, 'at'>>;
  weight?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  weightTimeSeries?: Resolver<Maybe<Array<GQResolversTypes['FloatTimeSeriesEntry']>>, ParentType, ContextType>;
  workout?: Resolver<Maybe<GQResolversTypes['Workout']>, ParentType, ContextType, RequireFields<GQUserWorkoutArgs, 'id'>>;
  workouts?: Resolver<Maybe<Array<GQResolversTypes['Workout']>>, ParentType, ContextType, RequireFields<GQUserWorkoutsArgs, 'interval'>>;
};

export type GQUserDataSourceResolvers<ContextType = any, ParentType extends GQResolversParentTypes['UserDataSource'] = GQResolversParentTypes['UserDataSource']> = {
  config?: Resolver<Maybe<GQResolversTypes['JSON']>, ParentType, ContextType>;
  createdAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  lastAttemptedAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  lastError?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  lastFailedAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  lastFailedRuntime?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  lastResult?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  lastSuccessfulAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  lastSuccessfulRuntime?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  lastSyncedAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  name?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  paused?: Resolver<Maybe<GQResolversTypes['Boolean']>, ParentType, ContextType>;
  source?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  updatedAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  url?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
};

export type GQWeatherResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Weather'] = GQResolversParentTypes['Weather']> = {
  cloudCover?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  humidity?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  precipitationIntensity?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  precipitationProbability?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  precipitationType?: Resolver<Maybe<GQResolversTypes['Int']>, ParentType, ContextType>;
  startTime?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  temperatureApparent?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  weatherCode?: Resolver<Maybe<GQResolversTypes['Int']>, ParentType, ContextType>;
  windGust?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
  windSpeed?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
};

export type GQWorkoutResolvers<ContextType = any, ParentType extends GQResolversParentTypes['Workout'] = GQResolversParentTypes['Workout']> = {
  createdAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  exercises?: Resolver<Array<GQResolversTypes['WorkoutExercise']>, ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  location?: Resolver<Maybe<GQResolversTypes['Location']>, ParentType, ContextType>;
  locationId?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  materializedAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  source?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  updatedAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  workedOutAt?: Resolver<GQResolversTypes['Date'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type GQWorkoutExerciseResolvers<ContextType = any, ParentType extends GQResolversParentTypes['WorkoutExercise'] = GQResolversParentTypes['WorkoutExercise']> = {
  comment?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  displayName?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  exerciseId?: Resolver<GQResolversTypes['Int'], ParentType, ContextType>;
  exerciseInfo?: Resolver<GQResolversTypes['ExerciseInfo'], ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  setPRs?: Resolver<Maybe<Array<GQResolversTypes['WorkoutSetPRs']>>, ParentType, ContextType>;
  sets?: Resolver<Array<GQResolversTypes['WorkoutSet']>, ParentType, ContextType>;
};

export type GQWorkoutSetResolvers<ContextType = any, ParentType extends GQResolversParentTypes['WorkoutSet'] = GQResolversParentTypes['WorkoutSet']> = {
  comment?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  createdAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
  id?: Resolver<GQResolversTypes['ID'], ParentType, ContextType>;
  inputs?: Resolver<Array<GQResolversTypes['WorkoutSetInput']>, ParentType, ContextType>;
  meta?: Resolver<Maybe<Array<GQResolversTypes['WorkoutSetMeta']>>, ParentType, ContextType>;
  updatedAt?: Resolver<Maybe<GQResolversTypes['Date']>, ParentType, ContextType>;
};

export type GQWorkoutSetInputResolvers<ContextType = any, ParentType extends GQResolversParentTypes['WorkoutSetInput'] = GQResolversParentTypes['WorkoutSetInput']> = {
  assistType?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  unit?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
  value?: Resolver<Maybe<GQResolversTypes['Float']>, ParentType, ContextType>;
};

export type GQWorkoutSetInputOptionResolvers<ContextType = any, ParentType extends GQResolversParentTypes['WorkoutSetInputOption'] = GQResolversParentTypes['WorkoutSetInputOption']> = {
  value?: Resolver<Maybe<GQResolversTypes['String']>, ParentType, ContextType>;
};

export type GQWorkoutSetMetaResolvers<ContextType = any, ParentType extends GQResolversParentTypes['WorkoutSetMeta'] = GQResolversParentTypes['WorkoutSetMeta']> = {
  key?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<GQResolversTypes['String'], ParentType, ContextType>;
};

export type GQWorkoutSetPRsResolvers<ContextType = any, ParentType extends GQResolversParentTypes['WorkoutSetPRs'] = GQResolversParentTypes['WorkoutSetPRs']> = {
  allTimePR?: Resolver<GQResolversTypes['Boolean'], ParentType, ContextType>;
  oneYearPR?: Resolver<GQResolversTypes['Boolean'], ParentType, ContextType>;
  threeMonthPR?: Resolver<GQResolversTypes['Boolean'], ParentType, ContextType>;
};

export type GQResolvers<ContextType = any> = {
  Achievement?: GQAchievementResolvers<ContextType>;
  BoulderCircuit?: GQBoulderCircuitResolvers<ContextType>;
  CaloriesUnit?: GQCaloriesUnitResolvers<ContextType>;
  CompleteTodoSchedulePayload?: GQCompleteTodoSchedulePayloadResolvers<ContextType>;
  CreateTodoPayload?: GQCreateTodoPayloadResolvers<ContextType>;
  Date?: GraphQLScalarType;
  Delivery?: GQDeliveryResolvers<ContextType>;
  Duration?: GQDurationResolvers<ContextType>;
  Event?: GQEventResolvers<ContextType>;
  EventGuest?: GQEventGuestResolvers<ContextType>;
  ExerciseInfo?: GQExerciseInfoResolvers<ContextType>;
  ExerciseInfoInput?: GQExerciseInfoInputResolvers<ContextType>;
  ExerciseInfoInstruction?: GQExerciseInfoInstructionResolvers<ContextType>;
  ExerciseInfoTag?: GQExerciseInfoTagResolvers<ContextType>;
  ExerciseSchedule?: GQExerciseScheduleResolvers<ContextType>;
  ExerciseStat?: GQExerciseStatResolvers<ContextType>;
  FloatTimeSeriesEntry?: GQFloatTimeSeriesEntryResolvers<ContextType>;
  Food?: GQFoodResolvers<ContextType>;
  FoodEntry?: GQFoodEntryResolvers<ContextType>;
  GoalSet?: GQGoalSetResolvers<ContextType>;
  GoalTodo?: GQGoalTodoResolvers<ContextType>;
  JSON?: GraphQLScalarType;
  JSONObject?: GraphQLScalarType;
  JournalEntriesConnection?: GQJournalEntriesConnectionResolvers<ContextType>;
  JournalEntry?: GQJournalEntryResolvers<ContextType>;
  JournalEntryUnion?: GQJournalEntryUnionResolvers<ContextType>;
  Location?: GQLocationResolvers<ContextType>;
  Meal?: GQMealResolvers<ContextType>;
  Mutation?: GQMutationResolvers<ContextType>;
  NutritionalContents?: GQNutritionalContentsResolvers<ContextType>;
  OnThisDay?: GQOnThisDayResolvers<ContextType>;
  OnThisDayYear?: GQOnThisDayYearResolvers<ContextType>;
  PageInfo?: GQPageInfoResolvers<ContextType>;
  Query?: GQQueryResolvers<ContextType>;
  SearchEvent?: GQSearchEventResolvers<ContextType>;
  SearchResults?: GQSearchResultsResolvers<ContextType>;
  ServingSize?: GQServingSizeResolvers<ContextType>;
  SetNextSetLocationPayload?: GQSetNextSetLocationPayloadResolvers<ContextType>;
  SetTodoScheduleLocationPayload?: GQSetTodoScheduleLocationPayloadResolvers<ContextType>;
  Sleep?: GQSleepResolvers<ContextType>;
  SleepPlan?: GQSleepPlanResolvers<ContextType>;
  SleepSchedule?: GQSleepScheduleResolvers<ContextType>;
  SnoozeExerciseSchedulePayload?: GQSnoozeExerciseSchedulePayloadResolvers<ContextType>;
  SnoozeTodoSchedulePayload?: GQSnoozeTodoSchedulePayloadResolvers<ContextType>;
  Todo?: GQTodoResolvers<ContextType>;
  TodoSchedule?: GQTodoScheduleResolvers<ContextType>;
  Trip?: GQTripResolvers<ContextType>;
  TripLeg?: GQTripLegResolvers<ContextType>;
  UnsnoozeExerciseSchedulePayload?: GQUnsnoozeExerciseSchedulePayloadResolvers<ContextType>;
  UpdateEventPayload?: GQUpdateEventPayloadResolvers<ContextType>;
  UpdateTodoPayload?: GQUpdateTodoPayloadResolvers<ContextType>;
  UpdateWorkoutPayload?: GQUpdateWorkoutPayloadResolvers<ContextType>;
  User?: GQUserResolvers<ContextType>;
  UserDataSource?: GQUserDataSourceResolvers<ContextType>;
  Weather?: GQWeatherResolvers<ContextType>;
  Workout?: GQWorkoutResolvers<ContextType>;
  WorkoutExercise?: GQWorkoutExerciseResolvers<ContextType>;
  WorkoutSet?: GQWorkoutSetResolvers<ContextType>;
  WorkoutSetInput?: GQWorkoutSetInputResolvers<ContextType>;
  WorkoutSetInputOption?: GQWorkoutSetInputOptionResolvers<ContextType>;
  WorkoutSetMeta?: GQWorkoutSetMetaResolvers<ContextType>;
  WorkoutSetPRs?: GQWorkoutSetPRsResolvers<ContextType>;
};

