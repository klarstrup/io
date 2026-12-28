"use client";
import type { ApolloCache, Reference } from "@apollo/client";
import { useMutation } from "@apollo/client/react";
import { addSeconds, isPast, max } from "date-fns";
import gql from "graphql-tag";
import { useRef, useState } from "react";
import { showCouldntSave } from "../../components/CouldntSave";
import { TextAreaThatGrows } from "../../components/TextAreaThatGrows";
import { graphql } from "../../graphql.generated/gql";
import {
  CreateTodoDocument,
  type CreateTodoMutation,
  type GQTodoInput,
  ListPageUserDocument,
} from "../../graphql.generated/graphql";
import { useClickOutside, useEvent } from "../../hooks";
import { ObjectId } from "../../vendor/objectid";
import { TodoLocationHereButton } from "./TodoLocation";

// eslint-disable-next-line @typescript-eslint/no-unused-expressions
gql`
  mutation CreateTodo($input: CreateTodoInput!) {
    createTodo(input: $input) {
      todo {
        id
        created
        summary
        due
        completed
        todoScheduleId
        locationId
      }
    }
  }
`;

const CachedUserIdQuery = graphql(`
  query CachedUserId {
    user {
      id
    }
  }
`);

export type CachedTodo = NonNullable<
  NonNullable<CreateTodoMutation["createTodo"]>["todo"]
>;

/**
 * Adds an entry to the cached diary entries, unless it's already there. The diary
 * places entries by their dates, so it goes in every range of entries, and shows
 * in whichever day it falls on.
 */
export function addEntryToDiaryCache(
  cache: ApolloCache,
  entry: { __typename: string; id: string },
) {
  const userId = cache.readQuery({ query: CachedUserIdQuery })?.user?.id;
  if (!userId) return;
  cache.modify({
    id: cache.identify({ __typename: "User", id: userId }),
    fields: {
      journalEntries(existing: { nodes: Reference[] }, { toReference }) {
        const ref = toReference(entry);
        if (!ref || existing.nodes.some((n) => n.__ref === ref.__ref))
          return existing;
        return { ...existing, nodes: [...existing.nodes, ref] };
      },
    },
  });
}

/**
 * Adds a created or updated todo to the cached todos and diary entries, unless
 * it's already there, like it isn't when it was in the backlog.
 */
export function addTodoToCache(cache: ApolloCache, todo: CachedTodo) {
  cache.updateQuery({ query: ListPageUserDocument }, (existing) => {
    if (!existing?.user?.todos) return;
    if (existing.user.todos.some(({ id }) => id === todo.id)) return;
    return {
      ...existing,
      user: { ...existing.user, todos: [...existing.user.todos, todo] },
    };
  });

  if (todo.due || todo.completed) addEntryToDiaryCache(cache, todo);
}

export const removeTodoFromCache = (cache: ApolloCache, id: string) =>
  // Not evict(), which does nothing until the server answers
  cache.modify({
    id: cache.identify({ __typename: "Todo", id }),
    fields: (_value, { DELETE }) => DELETE as never,
  });

/**
 * Creates a todo and puts it straight into the cache instead of refetching
 * every list it could be in. It shows at once, with the id that it's saved
 * with, so it can be changed right away too.
 */
export function useCreateTodo() {
  const [createTodo] = useMutation(CreateTodoDocument, {
    update(cache, { data }) {
      const todo = data?.createTodo?.todo;
      if (todo) addTodoToCache(cache, todo);
    },
  });

  return useEvent((data: GQTodoInput, onError?: () => void) => {
    const id = new ObjectId().toString();
    void createTodo({
      variables: { input: { id, data } },
      optimisticResponse: {
        createTodo: {
          __typename: "CreateTodoPayload",
          todo: {
            __typename: "Todo",
            id,
            created: new Date(),
            summary: data.summary ?? null,
            due: data.due ?? null,
            completed: data.completed ?? null,
            todoScheduleId: null,
            locationId: data.locationId ?? null,
          },
        },
      },
      onError: (error) => {
        showCouldntSave(error);
        onError?.();
      },
    });
  });
}

/**
 * What a todo for something shared to the app says: its link by name, and any
 * words that came with it. Android has the link in the text, ChromeOS by itself.
 */
export function getSharedTodoSummary({
  title,
  text,
  url,
}: Record<"title" | "text" | "url", string | null>) {
  const link =
    url || /https?:\/\/\S+/.exec(`${text ?? ""} ${title ?? ""}`)?.[0];
  if (!link) return [title, text].filter(Boolean).join("\n");

  const name = title?.replace(link, "").trim();
  return [
    name
      ? // Neither of which a bracket may end early
        `[${name.replace(/[[\]]/g, "\\$&")}](${/[()]/.test(link) ? `<${link}>` : link})`
      : link,
    text?.replace(link, "").trim(),
  ]
    .filter(Boolean)
    .join("\n");
}

export function DiaryAgendaDayCreateTodo({
  date,
  locationId,
  draft,
}: {
  date?: Date;
  /** Where it's done, instead of offering where the user is */
  locationId?: string;
  /**
   * What one starts out saying, open without being pressed, as the page's
   * address asks for. That's rid of its request once it's dealt with.
   */
  draft?: string | null;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isActive = isOpen || draft != null;
  const setIsActive = (isActive: boolean) => {
    setIsOpen(isActive);
    if (draft != null) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };
  const ref = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // What couldn't be saved, put back to try again
  const [unsavedSummary, setUnsavedSummary] = useState("");
  const createTodo = useCreateTodo();
  // Of the last one since it was opened, for the next one to go right after
  const previousDateRef = useRef<Date>(undefined);

  const handleFormSubmit = useEvent(
    (formElement: HTMLFormElement, goAgain?: boolean) => {
      const formData = new FormData(formElement);
      const summary = formData.get("summary");
      if (typeof summary === "string" && summary.trim().length > 0) {
        const due =
          date && previousDateRef.current
            ? max([date, addSeconds(previousDateRef.current, 1)])
            : date;
        previousDateRef.current = due;
        const data = {
          summary: summary
            .trim()
            .split("\n")
            .map((line) =>
              line.startsWith("▢") ? line.replace(/^(▢)/, "- [ ]") : line,
            )
            .join("\n"),
          due,
          completed: due && isPast(due) ? due : undefined,
          locationId:
            locationId ?? (formData.get("locationId") as string | null),
        };
        createTodo(data, () => {
          // Along with what's been typed since
          const typed =
            formRef.current && new FormData(formRef.current).get("summary");
          setUnsavedSummary(
            [summary.trim(), typeof typed === "string" ? typed : ""]
              .filter(Boolean)
              .join("\n"),
          );
          // Not setIsActive: another page's address can be the current by now
          setIsOpen(true);
        });
        setUnsavedSummary("");
        formElement.reset();
        setIsActive(Boolean(goAgain));
      }
    },
  );

  const onClickOutside = () => {
    const formData = formRef.current && new FormData(formRef.current);
    const summary = formData?.get("summary");
    if (summary && typeof summary === "string" && summary.trim().length > 0) {
      if (formRef.current) handleFormSubmit(formRef.current);
    } else {
      setIsActive(false);
    }
  };
  useClickOutside(ref, onClickOutside, isActive);

  return (
    <div
      ref={ref}
      className={
        "relative flex flex-col items-center " +
        (isActive ? "rounded-b-none" : "cursor-pointer")
      }
    >
      <button
        type="button"
        className={
          "cursor-pointer rounded-md bg-[#ff0] px-1 py-0.5 pr-1.5 text-sm font-semibold shadow-md shadow-black/30"
        }
        onClick={() => {
          if (!isActive) {
            previousDateRef.current = undefined;
            setIsActive(true);
          } else if (isActive && formRef.current) {
            formRef.current.requestSubmit();
          }
        }}
      >
        <span className="text-xs">➕</span> Todo
      </button>
      {isActive && (
        // In the middle of it, it'd go off the screen beside NOW
        <div className="absolute top-full right-0 left-0 z-10 flex flex-wrap items-center justify-center gap-1 in-[.now-divider]:justify-start">
          <form
            ref={formRef}
            onSubmit={(e) => {
              e.preventDefault();
              if (formRef.current) handleFormSubmit(formRef.current);
            }}
          >
            <div className="flex min-w-50 flex-col items-stretch rounded-b-md border border-t-0 border-black/5 bg-white p-1">
              <TextAreaThatGrows
                key={unsavedSummary || draft}
                autoFocus
                required
                placeholder="Todo summary"
                name="summary"
                defaultValue={unsavedSummary || draft || ""}
                className="-mt-px -mb-px w-full p-0.5 font-mono text-sm"
                ref={(el) => {
                  if (!el) return;
                  const length = el.value.length;
                  el.setSelectionRange(length, length);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();

                    if (formRef.current)
                      handleFormSubmit(formRef.current, true);
                  }
                }}
              />
              {locationId ? null : <TodoLocationHereButton />}
              <button type="submit" className="hidden" />
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
