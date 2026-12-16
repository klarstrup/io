import { addDays, subDays } from "date-fns";
import {
  Abortable,
  AggregateOptions,
  Collection,
  Document,
  Filter,
  FindOptions,
  WithId,
} from "mongodb";
import { getDB } from "./dbConnect";

/** A part of a timeline, open at either end if that's left out */
export interface DateRange {
  from?: Date;
  to?: Date;
}

/**
 * Matches what's going on at some point in the range, or within a day of it as
 * some events are shown at other hours than the ones stored. Anything without
 * an end is over as it starts.
 */
export const overlapsRange = (
  startKey: string,
  endKey: string,
  { from, to }: DateRange,
) => ({
  ...(to && { [startKey]: { $lte: addDays(to, 1) } }),
  ...(from && {
    $or: [
      { [endKey]: { $gte: subDays(from, 1) } },
      { [endKey]: null, [startKey]: { $gte: subDays(from, 1) } },
    ],
  }),
});

/**
 * 1 keeps a field and 0 leaves it out, like `_id: 0` does the id. An
 * aggregation expression, like a $filter of an array, makes the field anew,
 * and is taken to be of the field's own type.
 */
type FindProjection<K extends string> = Partial<
  Record<K | "_id", 0 | 1 | Document>
>;
/**
 * The documents a projection makes: the fields it keeps, or when it only
 * leaves some out, all but those
 */
type Projected<TDoc, P> = [
  Exclude<{ [F in keyof P]: P[F] extends 0 ? never : F }[keyof P], "_id">,
] extends [never]
  ? Omit<TDoc, keyof P>
  : Pick<
      TDoc,
      Extract<
        { [F in keyof P]: P[F] extends 0 ? never : F }[keyof P],
        keyof TDoc
      >
    >;

export type ProxyCollection<TSchema extends Document> = Pick<
  Collection<TSchema>,
  | "distinct"
  | "findOne"
  | "findOneAndUpdate"
  | "updateOne"
  | "insertOne"
  | "countDocuments"
  | "updateMany"
  | "deleteMany"
  | "insertMany"
  | "bulkWrite"
  | "createIndexes"
  | "aggregate"
> & {
  find<TDoc extends TSchema = TSchema>(): ReturnType<Collection<TDoc>["find"]>;
  find<TDoc extends TSchema = TSchema>(
    filter: Filter<TSchema>,
  ): {
    [Symbol.asyncIterator](): AsyncIterableIterator<WithId<TDoc>>;
    toArray(): Promise<WithId<TDoc>[]>;
  };
  find<
    TDoc extends TSchema = TSchema,
    Options extends
      | (Omit<Parameters<Collection<TSchema>["find"]>[1], "projection"> & {
          projection: Projection;
        })
      | undefined = undefined,
    K extends Extract<keyof TSchema, string> = Extract<keyof TSchema, string>,
    Projection extends FindProjection<K> = Options extends {
      projection: infer P;
    }
      ? P extends FindProjection<K>
        ? P
        : never
      : never,
    ProjDoc = Projected<TDoc, Projection>,
    Result = Projection extends { _id: 0 } ? ProjDoc : WithId<ProjDoc>,
  >(
    filter: Filter<TSchema>,
    options: Options,
  ): {
    [Symbol.asyncIterator](): AsyncIterableIterator<Result>;
    toArray(): Promise<Result[]>;
  };
  find<TDoc extends TSchema = TSchema>(
    filter: Filter<TSchema>,
    // eslint-disable-next-line @typescript-eslint/unified-signatures
    options: Omit<FindOptions & Abortable, "projection">,
  ): {
    [Symbol.asyncIterator](): AsyncIterableIterator<WithId<TDoc>>;
    toArray(): Promise<WithId<TDoc>[]>;
  };
};

export function proxyCollection<TSchema extends Document>(name: string) {
  return new Proxy({} as ProxyCollection<TSchema>, {
    get<K extends keyof ProxyCollection<TSchema>>(
      _target: unknown,
      property: K,
    ) {
      if (property === "find") {
        return function (
          ...[filter, options]: Parameters<Collection<TSchema>["find"]>
        ) {
          // Everything in one batch, rather than the first 101 and then the
          // rest, as it's the trips to the database that take the time
          const optionsWithBatchSize = { batchSize: 10_000, ...options };
          return {
            async *[Symbol.asyncIterator]() {
              const DB = await getDB();

              yield* DB.collection(name).find(filter, optionsWithBatchSize);
            },
            async toArray() {
              const DB = await getDB();

              return DB.collection(name)
                .find(filter, optionsWithBatchSize)
                .toArray();
            },
          };
        };
      }

      if (property === "aggregate") {
        return function (pipeline?: Document[], options?: AggregateOptions) {
          return {
            async *[Symbol.asyncIterator]() {
              const DB = await getDB();

              for await (const document of DB.collection(name).aggregate(
                pipeline,
                options,
              )) {
                yield document;
              }
            },
            async toArray() {
              const DB = await getDB();

              return DB.collection(name).aggregate(pipeline, options).toArray();
            },
          };
        };
      }

      return async function (...args: Parameters<ProxyCollection<TSchema>[K]>) {
        const DB = await getDB();

        // @ts-expect-error - we know this is a valid property, but TypeScript can't verify it
        // eslint-disable-next-line @typescript-eslint/no-unsafe-return
        return DB.collection(name)[property](...args);
      };
    },
  });
}
