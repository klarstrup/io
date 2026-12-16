import { expect, test } from "bun:test";
import { mergeGenerators } from "../utils";

async function* after<T>(promise: Promise<unknown>, ...values: T[]) {
  await promise;
  yield* values;
}

test("doesn't keep what's ready waiting for what isn't", async () => {
  const slow = Promise.withResolvers<null>();
  const merged = mergeGenerators([
    after(slow.promise, "slow"),
    after(Promise.resolve(), "a", "b"),
    after<string>(Promise.resolve()),
  ]);

  expect((await merged.next()).value).toBe("a");
  expect((await merged.next()).value).toBe("b");
  slow.resolve(null);
  expect(await Array.fromAsync(merged)).toEqual(["slow"]);
});

test("fails when any of them does, also when another fails later", async () => {
  const late = Promise.withResolvers<null>();
  const merged = mergeGenerators([
    after(late.promise, "late"),
    after(Promise.reject(new Error("broke")), "never"),
  ]);

  const error = await Array.fromAsync(merged).catch((error: unknown) => error);
  expect(error).toEqual(new Error("broke"));
  // Which would be an unhandled rejection if it wasn't taken care of
  late.reject(new Error("broke too"));
  await Bun.sleep(1);
});
