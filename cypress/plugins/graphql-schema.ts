import fs from "fs";
import path from "path";
import {
  buildClientSchema,
  buildSchema,
  findBreakingChanges,
  findDangerousChanges,
  getIntrospectionQuery,
  IntrospectionQuery,
  lexicographicSortSchema,
  printSchema,
  GraphQLSchema,
} from "graphql";

/**
 * Node-side GraphQL helpers, exposed to specs as cy.task(...).
 * Uses the `graphql` package the app already depends on, so no extra tooling.
 */

const repoRoot = path.join(__dirname, "..", "..");
export const APPROVED_SCHEMA_PATH = path.join(
  repoRoot,
  "cypress",
  "fixtures",
  "graphql",
  "schema.approved.graphql"
);
export const SOURCE_SCHEMA_PATH = path.join(repoRoot, "backend", "graphql", "schema.graphql");

const print = (schema: GraphQLSchema) => printSchema(lexicographicSortSchema(schema)).trim();
const fromSdlFile = (file: string) => buildSchema(fs.readFileSync(file, "utf8"));

const describeChanges = (oldSchema: GraphQLSchema, newSchema: GraphQLSchema) => ({
  breaking: findBreakingChanges(oldSchema, newSchema).map((c) => `${c.type}: ${c.description}`),
  dangerous: findDangerousChanges(oldSchema, newSchema).map((c) => `${c.type}: ${c.description}`),
});

export const graphqlSchemaTasks = {
  "graphql:introspectionQuery"() {
    return getIntrospectionQuery({ descriptions: true });
  },

  /** Compare a live introspection result against the approved snapshot. */
  "graphql:compareLiveToApproved"(introspection: IntrospectionQuery) {
    const live = buildClientSchema(introspection);
    const approved = fromSdlFile(APPROVED_SCHEMA_PATH);
    return { ...describeChanges(approved, live), liveSdl: print(live) };
  },

  /** Fallback when introspection is disabled: compare the repo's schema file to the snapshot. */
  "graphql:compareSourceToApproved"() {
    const source = fromSdlFile(SOURCE_SCHEMA_PATH);
    const approved = fromSdlFile(APPROVED_SCHEMA_PATH);
    return { ...describeChanges(approved, source), liveSdl: print(source) };
  },

  /** The deployed schema and the source file should be identical (both normalized). */
  "graphql:compareLiveToSource"(introspection: IntrospectionQuery) {
    return {
      live: print(buildClientSchema(introspection)),
      source: print(fromSdlFile(SOURCE_SCHEMA_PATH)),
    };
  },
};
