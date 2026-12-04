import { api } from "../../../support/api";

/**
 * API-GQL-01 / API-GQL-02 · Schema contract
 *
 * HOW WE GET THE SCHEMA
 *   1. Live: the standard introspection query, sent with cy.request to POST /graphql.
 *   2. Source: backend/graphql/schema.graphql in this repo.
 *   The approved contract is cypress/fixtures/graphql/schema.approved.graphql.
 *
 * WHAT IT CATCHES (graphql-js findBreakingChanges)
 *   removed/renamed queries, mutations, types or fields; a field whose type changed;
 *   a nullable argument becoming required or a new required argument; an output field
 *   becoming nullable when clients rely on it; removed enum values.
 *   "Dangerous" changes (e.g. a new optional argument) are reported but don't fail.
 *
 * WHAT IT DOES NOT CATCH
 *   behavior (e.g. delete starting to hard-delete), authorization, or data formats
 *   inside a String field. The behavior specs cover those.
 */
describe("GraphQL schema contract", { tags: ["@api", "@graphql", "@contract", "@local"] }, () => {
  const introspect = () =>
    cy
      .task<string>("graphql:introspectionQuery")
      .then((query) => api.gql({ query, operationName: "IntrospectionQuery" }))
      .then((resp) => {
        expect(resp.status, "introspection status").to.eq(200);
        expect(resp.body, "introspection has no errors").not.to.have.property("errors");
        return resp.body.data;
      });

  it(
    "API-GQL-01 · live schema has no breaking changes against the approved contract",
    { tags: ["@smoke", "@regression", "@critical"] },
    () => {
      const compare = api.hasCapability("graphqlIntrospection")
        ? introspect().then((data) => cy.task("graphql:compareLiveToApproved", data))
        : cy.task("graphql:compareSourceToApproved"); // introspection off (e.g. prod)

      compare.then((result: any) => {
        result.dangerous.forEach((change: string) => cy.log(`⚠️ dangerous change: ${change}`));
        expect(result.breaking, "breaking changes vs schema.approved.graphql").to.deep.equal([]);
      });
    }
  );

  it(
    "API-GQL-02 · the running server serves exactly the schema in the repo",
    { tags: ["@regression"] },
    () => {
      if (!api.hasCapability("graphqlIntrospection")) {
        cy.log("Introspection is off in this environment; nothing to compare.");
        return;
      }
      introspect()
        .then((data) => cy.task("graphql:compareLiveToSource", data))
        .then(({ live, source }: any) => {
          expect(live, "live schema == backend/graphql/schema.graphql").to.equal(source);
        });
    }
  );
});
