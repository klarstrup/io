"use client";
import { useApolloClient } from "@apollo/client/react";
import { faTimes } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "./FontAwesomeIcon";
import { useRouter } from "next/navigation";
import { ComponentType, useEffect, useId, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import Select, {
  components,
  GroupBase,
  InputProps,
  OnChangeValue,
} from "react-select";
import { getDefaultsForSchema } from "zod-defaults";
import {
  createUserDataSource,
  updateUserDataSource,
} from "../app/diary/actions";
import { useNow } from "../hooks";
import { useSession } from "../lib/auth-client";
import {
  type DataSourceSchedule,
  isDataSourceBroken,
  MIN_SCRAPE_INTERVAL_MS,
  SCRAPE_HISTORY_MS,
  SCRAPES_PER_CHANGE,
} from "../sources/scrapeSchedule";
import {
  DataSource,
  dataSources,
  UserDataSourceMeta,
  type UserDataSource,
} from "../sources/utils";
import { DistanceToNowStrict } from "./DistanceToNowStrict";
import { FieldSetY } from "./FieldSet";
import { SourceIcon } from "./SourceIcon";

const DataSourceInput: ComponentType<
  InputProps<
    { label: DataSource; value: DataSource },
    false,
    GroupBase<{ label: DataSource; value: DataSource }>
  >
> = (props) => (
  <components.Input {...props} aria-activedescendant={undefined} />
);

const HISTORY_DAYS = Math.round(SCRAPE_HISTORY_MS / (24 * 60 * 60 * 1000));

const formatInterval = (ms: number) => {
  const minutes = Math.round(ms / (60 * 1000));
  if (minutes < 60) return `${minutes}m`;
  const hours = ms / (60 * 60 * 1000);
  if (hours < 24) return `${Number(hours.toFixed(1))}h`;
  return `${Number((hours / 24).toFixed(1))}d`;
};

/** How often the source is scraped automatically, and the numbers that decide it */
function ScrapeSchedule({
  schedule: {
    interval,
    nextScrapeAt,
    scrapes,
    updates,
    forced,
    failuresInARow,
    minInterval,
  },
  now,
}: {
  schedule: DataSourceSchedule;
  now: Date;
}) {
  return (
    <small className="block leading-tight text-gray-600">
      <span
        title={
          `Scraped automatically about ${SCRAPES_PER_CHANGE} times for each time it's expected to change, judging by the last ${HISTORY_DAYS} days` +
          (minInterval > MIN_SCRAPE_INTERVAL_MS
            ? `, but no more often than every ${formatInterval(minInterval)}, as being up to date matters less for it`
            : "")
        }
      >
        🗓️ every {formatInterval(interval)}
      </span>
      {nextScrapeAt ? (
        <>
          ,{" "}
          {nextScrapeAt > now ? (
            <>
              next <DistanceToNowStrict date={nextScrapeAt} />
            </>
          ) : (
            "due"
          )}
        </>
      ) : null}
      <br />
      <span
        title={`${updates} of its ${scrapes} scrapes in the last ${HISTORY_DAYS} days found new data`}
      >
        🆕 {updates}/{scrapes}
      </span>
      {forced ? (
        <>
          {" · "}
          <span
            title={`Scraped by hand ${forced} times in the last ${HISTORY_DAYS} days, which counts as wanting new data more often`}
          >
            👆 {forced}
          </span>
        </>
      ) : null}
      {failuresInARow ? (
        <>
          {" · "}
          <span
            title={`Failed the last ${failuresInARow} times, so it's scraped up to ${2 ** failuresInARow}× less often until it works again`}
          >
            ❌ {failuresInARow} in a row
          </span>
        </>
      ) : null}
    </small>
  );
}

function UserStuffSourceForm({
  sourceOptions,
  userDataSource,
  schedule,
}: {
  sourceOptions: DataSource[];
  userDataSource: UserDataSource;
  schedule?: DataSourceSchedule;
}) {
  // The React Compiler would only make the form elements again when watch
  // itself changes, which it never does, so what was chosen wouldn't show
  "use no memo";

  const [isEditing, setIsEditing] = useState(false);
  const { data: sessionData, refetch } = useSession();
  const user = sessionData?.user;
  const router = useRouter();
  const client = useApolloClient();
  const now = useNow();

  const defaultValues = useMemo(() => userDataSource, [userDataSource]);
  const {
    handleSubmit,
    register,
    reset,
    setError,
    setValue,
    watch,
    formState: { dirtyFields, errors, isDirty, isSubmitting },
  } = useForm<UserDataSource>({ defaultValues });

  // The session is fetched again when the window regains focus and every hour,
  // which shouldn't throw away what's being edited
  useEffect(() => {
    reset(defaultValues, { keepDirtyValues: true });
  }, [defaultValues, reset]);

  if (!sourceOptions.includes(userDataSource.source)) return null;

  if (!isEditing) {
    const wasFetchedRecently = Boolean(
      userDataSource.lastAttemptedAt &&
      new Date(userDataSource.lastAttemptedAt) >
        new Date(now.getTime() - 1000 * 60 * 5),
    );

    if (!sourceOptions.includes(userDataSource.source)) {
      return null;
    }

    return (
      <div
        key={userDataSource.id}
        className="flex items-start justify-between gap-1 rounded-md border border-gray-300 bg-white/75 p-1"
      >
        <div className="flex items-stretch">
          <div className="flex gap-2">
            <div
              className={
                "flex h-full flex-col items-center justify-between gap-0.5 rounded-md text-sm"
              }
            >
              <SourceIcon
                source={userDataSource.source}
                userDataSource={userDataSource}
              />
              <button
                type="button"
                className="cursor-pointer text-2xl leading-none"
                onClick={() => setIsEditing(true)}
              >
                ✍️
              </button>
              <button
                type="button"
                disabled={
                  Boolean(
                    userDataSource.lastAttemptedAt &&
                    (!userDataSource.lastSuccessfulAt ||
                      new Date(userDataSource.lastAttemptedAt) >
                        new Date(userDataSource.lastSuccessfulAt)) &&
                    (!userDataSource.lastFailedAt ||
                      new Date(userDataSource.lastAttemptedAt) >
                        new Date(userDataSource.lastFailedAt)),
                  ) ||
                  wasFetchedRecently ||
                  userDataSource.paused === true ||
                  userDataSource.source === DataSource.Fitocracy
                }
                className="cursor-pointer text-2xl disabled:cursor-not-allowed disabled:opacity-50"
                onClick={async () => {
                  // The response streams until the scrape is done, while
                  // fetch resolves as soon as it starts
                  const scrape = fetch(
                    `/api/${userDataSource.source}_scrape?userDataSourceId=${userDataSource.id}&force=true`,
                  )
                    .then((response) => response.text())
                    .catch(() => {});
                  // The sources' statuses come from the session, which
                  // refreshing the page doesn't fetch again
                  await new Promise((resolve) => setTimeout(resolve, 1000));
                  router.refresh();
                  void refetch();
                  await scrape;
                  router.refresh();
                  void client.refetchQueries({ include: "all" });
                  void refetch();
                }}
              >
                🔄
              </button>
            </div>
            <div className="flex flex-1 flex-col justify-between leading-snug">
              <div className="wrap-anywhere">
                {userDataSource.name !== userDataSource.source ? (
                  <small className="block">{userDataSource.source}</small>
                ) : null}
                <div className="text-sm font-semibold">
                  {userDataSource.name}
                </div>
              </div>
              <div>
                {userDataSource.paused === true ||
                userDataSource.source === DataSource.Fitocracy ? (
                  <>
                    <small>Paused</small>{" "}
                    <span title="This data source is paused and will not be automatically fetched.">
                      ⏸️
                    </span>
                  </>
                ) : userDataSource.lastAttemptedAt &&
                  (!userDataSource.lastSuccessfulAt ||
                    new Date(userDataSource.lastAttemptedAt) >
                      new Date(userDataSource.lastSuccessfulAt)) &&
                  (!userDataSource.lastFailedAt ||
                    new Date(userDataSource.lastAttemptedAt) >
                      new Date(userDataSource.lastFailedAt)) ? (
                  <>
                    <small>
                      <DistanceToNowStrict
                        date={new Date(userDataSource.lastAttemptedAt)}
                      />
                    </small>{" "}
                    <div className="inline-block animate-spin text-lg leading-0">
                      ↻
                    </div>
                  </>
                ) : userDataSource.lastSuccessfulAt &&
                  (!userDataSource.lastFailedAt ||
                    new Date(userDataSource.lastSuccessfulAt) >
                      new Date(userDataSource.lastFailedAt)) ? (
                  <>
                    ✅{" "}
                    <small>
                      <DistanceToNowStrict
                        date={new Date(userDataSource.lastSuccessfulAt)}
                      />
                    </small>
                  </>
                ) : userDataSource.lastFailedAt ? (
                  <>
                    <span title={userDataSource.lastError || "Unknown error"}>
                      ⚠️
                    </span>{" "}
                    <small>
                      <DistanceToNowStrict
                        date={new Date(userDataSource.lastFailedAt)}
                      />
                    </small>
                  </>
                ) : (
                  "☑️"
                )}
                {isDataSourceBroken(userDataSource) ? (
                  <small
                    title={userDataSource.lastError || "Unknown error"}
                    className="block leading-tight text-red-700"
                  >
                    {userDataSource.lastSuccessfulAt ? (
                      <>
                        Last worked{" "}
                        <DistanceToNowStrict
                          date={new Date(userDataSource.lastSuccessfulAt)}
                        />
                      </>
                    ) : (
                      "Has never worked"
                    )}
                    <span className="line-clamp-3 wrap-anywhere">
                      {userDataSource.lastError?.split("\n", 1)[0] ||
                        "Unknown error"}
                    </span>
                  </small>
                ) : null}
                {userDataSource.lastMaterializedAt ? (
                  <>
                    <br />
                    🚰🏋️‍♀️{" "}
                    <small>
                      <DistanceToNowStrict
                        date={new Date(userDataSource.lastMaterializedAt)}
                      />
                    </small>{" "}
                  </>
                ) : null}
              </div>
              {schedule &&
              userDataSource.paused !== true &&
              userDataSource.source !== DataSource.Fitocracy ? (
                <ScrapeSchedule schedule={schedule} now={now} />
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        if (!user) return;

        // Only what was edited: the rest is the source as the page last loaded
        // it, and a scrape may have refreshed its tokens since
        const config = values.config as Record<string, unknown>;
        const updatedSource = await updateUserDataSource(
          user.id,
          userDataSource.id,
          {
            name: dirtyFields.name ? values.name : undefined,
            paused: dirtyFields.paused ? values.paused : undefined,
            config: Object.fromEntries(
              Object.keys(dirtyFields.config ?? {}).map((key) => [
                key,
                config[key],
              ]),
            ),
          },
        ).catch(console.error);
        if (!updatedSource) {
          setError("root", { message: "Couldn’t save, try again" });
          return;
        }

        reset(updatedSource);
        setIsEditing(false);
        router.refresh();
        void client.refetchQueries({ include: "all" });
        void refetch();
      })}
      className="flex w-full max-w-full flex-col items-stretch gap-1"
    >
      <FieldSetY
        legend={
          <div className="flex items-center gap-1 text-sm">
            <button
              type="button"
              className="cursor-pointer text-sm"
              onClick={() => {
                reset(defaultValues);
                setIsEditing(false);
              }}
            >
              <FontAwesomeIcon icon={faTimes} />
            </button>
            <SourceIcon source={userDataSource.source} size={20} />
            {userDataSource.source}
          </div>
        }
        className="flex w-full max-w-full flex-col items-stretch gap-1 overflow-hidden px-2"
      >
        <label>
          <input
            type="text"
            {...register("name")}
            placeholder="Display Name"
            className="w-full"
          />
        </label>
        <label>
          <input type="checkbox" {...register("paused")} /> Paused
        </label>
        {dataSources[userDataSource.source].getFormElements({
          register,
          watch,
          setValue,
        })}
        {errors.root ? (
          <div role="alert" className="text-xs text-red-600">
            {errors.root.message}
          </div>
        ) : null}
        <button
          type="submit"
          disabled={isSubmitting}
          className={
            "rounded-md px-4 py-2 text-sm font-semibold " +
            (isDirty ? "bg-blue-600 text-white" : "bg-gray-300 text-gray-600") +
            " hover:bg-blue-700 hover:text-white" +
            (isSubmitting ? " cursor-not-allowed" : "") +
            (isDirty ? " cursor-pointer" : "") +
            (isSubmitting ? " opacity-50" : "")
          }
        >
          💾
        </button>
      </FieldSetY>
    </form>
  );
}

export default function UserStuffSourcesForm({
  sourceOptions,
  scheduleByDataSourceId,
}: {
  sourceOptions: DataSource[];
  scheduleByDataSourceId?: Record<string, DataSourceSchedule>;
}) {
  const { data: sessionData } = useSession();
  const user = sessionData?.user;

  return (
    <div className="flex flex-col items-stretch gap-2">
      <h1 className="text-lg font-bold">Data Sources</h1>
      {user?.dataSources && user.dataSources.length > 0 ? (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-1">
            {user.dataSources
              .filter(
                (source) =>
                  sourceOptions.includes(source.source) &&
                  source.paused !== true,
              )
              .sort(
                (a, b) =>
                  +isDataSourceBroken(b) - +isDataSourceBroken(a) ||
                  a.source.localeCompare(b.source),
              )
              .map((userDataSource) => (
                <UserStuffSourceForm
                  key={userDataSource.id}
                  sourceOptions={sourceOptions}
                  userDataSource={userDataSource}
                  schedule={scheduleByDataSourceId?.[userDataSource.id]}
                />
              ))}
            <div />
            <div />
            <div />
          </div>
          {[...user.dataSources]
            .sort((a, b) => a.source.localeCompare(b.source))
            .filter((source) => sourceOptions.includes(source.source))
            .filter((source) => source.paused === true).length ? (
            <hr className={"my-2 border-gray-300"} />
          ) : null}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-1">
            {[...user.dataSources]
              .sort((a, b) => a.source.localeCompare(b.source))
              .filter((source) => sourceOptions.includes(source.source))
              .filter((source) => source.paused === true)
              .map((userDataSource) => (
                <UserStuffSourceForm
                  key={userDataSource.id}
                  sourceOptions={sourceOptions}
                  userDataSource={userDataSource}
                  schedule={scheduleByDataSourceId?.[userDataSource.id]}
                />
              ))}
            <div />
            <div />
            <div />
          </div>
        </>
      ) : null}
      <UserStuffSourceCreateForm sourceOptions={sourceOptions} />
    </div>
  );
}

function UserStuffSourceCreateForm({
  sourceOptions,
}: {
  sourceOptions: DataSource[];
}) {
  const instanceId = useId();
  const { data: sessionData } = useSession();
  const user = sessionData?.user;
  const router = useRouter();
  const client = useApolloClient();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [value, setValue] = useState<null | {
    label: DataSource;
    value: DataSource;
  }>(null);

  return (
    <Select
      value={value}
      components={{
        Input: DataSourceInput,
      }}
      instanceId={instanceId}
      isDisabled={isSubmitting}
      placeholder="Add data source..."
      options={sourceOptions.map((source) => ({
        label: source,
        value: source,
      }))}
      formatOptionLabel={({ label, value }) => (
        <div className="flex items-center gap-2">
          <SourceIcon source={value} size={24} />
          {label}
        </div>
      )}
      onChange={(
        selected: OnChangeValue<
          { label: DataSource; value: DataSource },
          false
        >,
      ) => {
        if (!selected) return;

        const source = selected.value;
        const initialSourceMeta: Pick<UserDataSourceMeta, "name"> = {
          name: source,
        };

        if (!user) return;
        setIsSubmitting(true);
        createUserDataSource(user.id, source, {
          ...initialSourceMeta,
          source,
          config: getDefaultsForSchema(dataSources[source].configSchema),
        })
          .then(() => {
            setValue(null);
            setIsSubmitting(false);
            router.refresh();
            void client.refetchQueries({ include: "all" });
            location.reload();
          })
          .catch((err: unknown) => {
            setValue(null);
            setIsSubmitting(false);
            location.reload();

            alert(
              String(
                typeof err === "object" && err !== null && "message" in err
                  ? err.message
                  : err,
              ),
            );
          });
      }}
    />
  );
}
