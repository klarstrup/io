import { getNamedType, isObjectType } from "graphql";

/**
 * Codegen plugin: the names of every type's date fields, for their type policies
 *
 * @param {import("graphql").GraphQLSchema} schema
 */
export const plugin = (schema) => {
  const dateFields = Object.values(schema.getTypeMap())
    .filter(isObjectType)
    .map((type) => [
      type.name,
      Object.values(type.getFields())
        .filter((field) => getNamedType(field.type).name === "Date")
        .map((field) => field.name),
    ])
    .filter(([, fieldNames]) => fieldNames.length);

  return `export const dateFields: Record<string, string[]> = ${JSON.stringify(Object.fromEntries(dateFields), null, 2)};\n`;
};
