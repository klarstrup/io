import { ApolloLink, Observable } from "@apollo/client";

/** The todo that a mutation's for, also when it's the one that creates it */
const getTodoId = (variables: {
  id?: string;
  input?: { id?: string; todoId?: string; undoneTodoId?: string };
}) =>
  variables.id ??
  variables.input?.id ??
  variables.input?.todoId ??
  variables.input?.undoneTodoId;

/**
 * Sends each change to a todo, like creating or ticking it, once the one before
 * it has been answered, as they could otherwise get to the server in another
 * order. They show at once either way, by their optimistic responses.
 */
export const createInOrderLink = () => {
  const lastById = new Map<string, Promise<void>>();

  return new ApolloLink((operation, forward) => {
    const id =
      operation.operationType === "mutation" && getTodoId(operation.variables);
    if (!id) return forward(operation);

    return new Observable((observer) => {
      const previous = lastById.get(id);
      let resolve: () => void;
      const promise = new Promise<void>((r) => {
        resolve = r;
      });
      lastById.set(id, promise);

      const send = () =>
        forward(operation)
          .subscribe(observer)
          .add(() => {
            if (lastById.get(id) === promise) lastById.delete(id);
            resolve();
          });
      if (previous) void previous.then(send);
      else send();
    });
  });
};
