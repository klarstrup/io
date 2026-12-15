import {
  ApolloClient,
  ApolloLink,
  gql,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { describe, expect, test } from "bun:test";
import { createInOrderLink } from "../inOrderLink";

const create = gql`
  mutation CreateTodo($input: JSON!) {
    createTodo(input: $input)
  }
`;
const update = gql`
  mutation UpdateTodo($input: JSON!) {
    updateTodo(input: $input)
  }
`;
const complete = gql`
  mutation CompleteTodoSchedule($input: JSON!) {
    completeTodoSchedule(input: $input)
  }
`;
const remove = gql`
  mutation DeleteTodo($id: String!) {
    deleteTodo(id: $id)
  }
`;

/** A client whose requests are answered by hand */
const setUp = () => {
  const sent: { name: string; answer: (error?: Error) => void }[] = [];
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: createInOrderLink().concat(
      new ApolloLink(
        ({ operationName }) =>
          new Observable((observer) => {
            sent.push({
              name: operationName!,
              answer: (error) => {
                if (error) {
                  observer.error(error);
                  return;
                }
                observer.next({ data: {} });
                observer.complete();
              },
            });
          }),
      ),
    ),
  });
  return { client, sent, names: () => sent.map(({ name }) => name) };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("changes to the same todo", () => {
  test("wait for it to be created", async () => {
    const { client, sent, names } = setUp();
    void client.mutate({ mutation: create, variables: { input: { id: "a" } } });
    void client.mutate({ mutation: update, variables: { input: { id: "a" } } });
    void client.mutate({ mutation: remove, variables: { id: "a" } });
    await settle();
    expect(names()).toEqual(["CreateTodo"]);

    sent[0]!.answer();
    await settle();
    expect(names()).toEqual(["CreateTodo", "UpdateTodo"]);

    sent[1]!.answer();
    await settle();
    expect(names()).toEqual(["CreateTodo", "UpdateTodo", "DeleteTodo"]);
  });

  test("wait for its goal to be ticked off", async () => {
    const { client, sent, names } = setUp();
    void client.mutate({
      mutation: complete,
      variables: { input: { todoScheduleId: "goal", todoId: "a" } },
    });
    void client.mutate({ mutation: update, variables: { input: { id: "a" } } });
    await settle();
    expect(names()).toEqual(["CompleteTodoSchedule"]);

    sent[0]!.answer();
    await settle();
    expect(names()).toEqual(["CompleteTodoSchedule", "UpdateTodo"]);
  });

  test("are still sent when the one before fails", async () => {
    const { client, sent, names } = setUp();
    const created = client
      .mutate({ mutation: create, variables: { input: { id: "a" } } })
      .catch((error: unknown) => (error as Error).message);
    void client.mutate({ mutation: update, variables: { input: { id: "a" } } });
    await settle();

    sent[0]!.answer(new Error("offline"));
    await settle();
    expect(await created).toBe("offline");
    expect(names()).toEqual(["CreateTodo", "UpdateTodo"]);
  });
});

test("changes to other todos don't wait", async () => {
  const { client, names } = setUp();
  void client.mutate({ mutation: create, variables: { input: { id: "a" } } });
  void client.mutate({ mutation: update, variables: { input: { id: "b" } } });
  await settle();
  expect(names()).toEqual(["CreateTodo", "UpdateTodo"]);
});
