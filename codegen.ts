import { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
  overwrite: true,
  schema: "./graphql.ts",
  documents: [
    "app/**/*.{ts,tsx,gql,graphql}",
    "components/**/*.{ts,tsx,gql,graphql}",
    "!app/api/toplogger_scrape/queries.ts",
    "!app/api/toplogger_scrape/fragments.ts",
  ],
  // Don't exit with non-zero status when there are no documents
  ignoreNoDocuments: true,
  generates: {
    "./graphql.generated/": {
      preset: "client",
      plugins: [
        { typescript: { typesPrefix: "GQ" } },
        {
          "typescript-resolvers": {
            typesPrefix: "GQ",
            mappers: {
              JournalEntriesConnection:
                "Omit<GQJournalEntriesConnection, 'nodes'> & { nodes: AsyncIterable<GQJournalEntryUnion> }",
            },
            // Lists can be generators too
            customResolverFn: `(
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) =>
  | Promise<TResult>
  | TResult
  | (NonNullable<TResult> extends readonly (infer TItem)[]
      ? AsyncIterable<TItem>
      : never)`,
          },
        },
//        { "typescript-operations": { typesPrefix: "GQ" } },
      ], // Generate both schema types and operation types
      config: {
        useTypeImports: true,
        typesPrefix: "GQ",
        arrayInputCoercion: false,
        avoidOptionals: { field: false, inputValue: false },
        defaultScalarType: "unknown",
        // Apollo Client always includes `__typename` fields
        nonOptionalTypename: true,
        // Apollo Client doesn't add the `__typename` field to root types so
        // don't generate a type for the `__typename` for root operation types.
        skipTypeNameForRoot: true,
        strictScalars: true,
        scalars: {
          Date: "Date",
          JSON: "unknown",
          JSONObject: "Record<string, unknown>",
        },
      },
    },
    "./graphql.generated/dateFields.ts": {
      plugins: ["./codegen.dateFields.mjs"],
    },
  },
};
export default config;
