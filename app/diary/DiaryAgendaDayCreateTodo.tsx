"use client";
import type { ApolloCache, Reference } from "@apollo/client";
import { useMutation } from "@apollo/client/react";
import { isPast } from "date-fns";
import gql from "graphql-tag";
import { useRef, useState } from "react";
import { TextAreaThatGrows } from "../../components/TextAreaThatGrows";
import { graphql } from "../../graphql.generated/gql";
import {
  CreateTodoDocument,
  type CreateTodoMutation,
  ListPageUserDocument,
} from "../../graphql.generated/graphql";
import { useClickOutside, useEvent } from "../../hooks";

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
 * every list it could be in. With an optimistic response it shows at once.
 */
export function useCreateTodo() {
  return useMutation(CreateTodoDocument, {
    update(cache, { data }) {
      const todo = data?.createTodo?.todo;
      if (todo) addTodoToCache(cache, todo);
    },
  });
}

const createTempTodoId = () =>
  "temp-id-" + Math.random().toString(36).substring(2, 15);

export function DiaryAgendaDayCreateTodo({ date }: { date?: Date }) {
  const [isActive, setIsActive] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [createTodo, { loading }] = useCreateTodo();

  const handleFormSubmit = useEvent(
    async (formElement: HTMLFormElement, goAgain?: boolean) => {
      const formData = new FormData(formElement);
      const summary = formData.get("summary");
      if (typeof summary === "string" && summary.trim().length > 0) {
        const data = {
          summary: summary
            .trim()
            .split("\n")
            .map((line) =>
              line.startsWith("▢") ? line.replace(/^(▢)/, "- [ ]") : line,
            )
            .join("\n"),
          due: date,
          completed: date && isPast(date) ? date : undefined,
        };
        await createTodo({
          variables: { input: { data } },
          optimisticResponse: {
            createTodo: {
              __typename: "CreateTodoPayload",
              todo: {
                __typename: "Todo",
                id: createTempTodoId(),
                created: new Date(),
                summary: data.summary,
                due: data.due ?? null,
                completed: data.completed ?? null,
                todoScheduleId: null,
              },
            },
          },
        });
        if (goAgain) {
          setIsActive(true);
          formElement.reset();
          const summaryInput = formElement.elements.namedItem("summary");
          if (summaryInput instanceof HTMLTextAreaElement) {
            summaryInput.value = "";
            summaryInput.setSelectionRange(0, 0);
            summaryInput.disabled = false;
            summaryInput.focus();
          }
        } else {
          setIsActive(false);
        }
      }
    },
  );

  const onClickOutside = () => {
    const formData = formRef.current && new FormData(formRef.current);
    const summary = formData?.get("summary");
    if (summary && typeof summary === "string" && summary.trim().length > 0) {
      if (formRef.current) void handleFormSubmit(formRef.current);
    } else {
      setIsActive(false);
    }
  };
  useClickOutside(ref, onClickOutside);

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
            setIsActive(true);
          } else if (isActive && formRef.current) {
            formRef.current.requestSubmit();
          }
        }}
      >
        <span className="text-xs">➕</span> Todo
      </button>
      {isActive && (
        <div className="absolute top-full right-0 left-0 z-10 flex flex-wrap items-center justify-center gap-1">
          <form
            ref={formRef}
            onSubmit={(e) => {
              e.preventDefault();
              if (formRef.current) void handleFormSubmit(formRef.current);
            }}
          >
            <div className="flex min-w-50 flex-col items-stretch rounded-b-md border border-t-0 border-black/5 bg-white p-1">
              <TextAreaThatGrows
                autoFocus
                required
                placeholder="Todo summary"
                name="summary"
                defaultValue=""
                className="-mt-px -mb-px w-full p-0.5 font-mono text-sm"
                disabled={loading}
                ref={(el) => {
                  if (!el) return;
                  const length = el.value.length;
                  el.setSelectionRange(length, length);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();

                    if (formRef.current)
                      void handleFormSubmit(formRef.current, true);
                  }
                }}
              />
              <button type="submit" className="hidden" />
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
