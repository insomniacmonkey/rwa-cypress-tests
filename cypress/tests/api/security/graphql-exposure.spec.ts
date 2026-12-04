import { api, assertions } from "../../../support/api";
import { LIST_BANK_ACCOUNT } from "../../../support/graphql/operations";

/**
 * GraphQL hardening: what the endpoint gives away, and how much one request can ask for.
 * References: graphql.org/learn/security and the OWASP GraphQL Cheat Sheet.
 */
describe(
  "Security · GraphQL exposure and limits",
  { tags: ["@api", "@security", "@graphql", "@local"] },
  () => {
    /**
     * API-SEC-08 · Introspection, field suggestions and the Playground follow the environment.
     *
     * EXPECTED: all three are a deliberate per-environment choice. Each environment file
     * says whether `graphqlIntrospection` is allowed. Locally it is (developer tooling);
     * dev/test/uat/prod files say it isn't, so there the API must refuse introspection,
     * give no "Did you mean…?" hints, and not serve the Playground.
     * ACTUAL (local, 2026-12-04): all three are on, even with no session. That's what
     * local.json allows, so this passes here; the same test protects the other
     * environments once they exist. CON-01.
     */
    context("API-SEC-08 · schema exposure matches the environment", () => {
      const exposureAllowed = () => api.hasCapability("graphqlIntrospection");

      beforeEach(() => api.signOut()); // what an anonymous caller can see

      it("API-SEC-08a · introspection is on only where the environment allows it", () => {
        api.gql({ query: "query Probe { __schema { queryType { name } } }" }).then(({ body }) => {
          const answered = body.data?.__schema?.queryType?.name === "Query";
          cy.log(`introspection answered with no session: ${answered}`);
          expect(answered, `introspection answered (allowed here: ${exposureAllowed()})`).to.equal(
            exposureAllowed()
          );
        });
      });

      it("API-SEC-08b · 'Did you mean…?' field suggestions only where the environment allows it", () => {
        api.gql({ query: "query Typo { listBankAcount { id } }" }).then(({ body }) => {
          const message = assertions.errorMessages(body).join(" ");
          expect(message, "the typo is still rejected").to.include("listBankAcount");
          const suggests = /Did you mean/i.test(message);
          expect(suggests, `suggestions given (allowed here: ${exposureAllowed()})`).to.equal(
            exposureAllowed()
          );
        });
      });

      it("API-SEC-08c · the GraphQL Playground is served only where the environment allows it", () => {
        api
          .rest("GET", "/graphql", { headers: { Accept: "text/html" } })
          .then(({ status, body }) => {
            const servesPlayground =
              status === 200 && typeof body === "string" && /playground/i.test(body);
            expect(
              servesPlayground,
              `Playground served (allowed here: ${exposureAllowed()})`
            ).to.equal(exposureAllowed());
          });
      });
    });

    /**
     * API-SEC-09 · Query limits.
     *
     * Depth: this schema has no nested types (BankAccount has only scalar fields), so the
     * only deep queries possible are introspection queries, covered by API-SEC-08.
     */
    context("API-SEC-09 · one request can't ask for unlimited work", () => {
      beforeEach(() => api.createSignedInUser());

      // EXPECTED: batching (a JSON array of operations) is either refused or capped.
      // ACTUAL: refused with 400 "Missing query" (graphql-http doesn't batch). Matches.
      it(
        "API-SEC-09a · batched operations in one request are refused",
        { tags: ["@regression"] },
        () => {
          const batch = Array.from({ length: 10 }, () => ({ query: LIST_BANK_ACCOUNT }));
          api
            .rest("POST", "/graphql", { body: batch, headers: { Accept: "application/json" } })
            .then(({ status }) => expect(status, "batch refused").to.be.within(400, 499));
        }
      );

      // EXPECTED: a request with an excessive number of aliased fields is rejected before
      // execution (an alias or cost limit). 100 is far above anything the app sends (1).
      // ACTUAL (2026-12-04): 50 and 500 aliased copies accepted with HTTP 200. CON-02.
      it(
        "API-SEC-09b · a request with 100 aliased copies of a query is rejected",
        { tags: ["@known-defect"] },
        () => {
          const fields = Array.from({ length: 100 }, (_, i) => `a${i}: listBankAccount { id }`);
          api
            .gql({ query: `query AliasFlood { ${fields.join(" ")} }` })
            .then(({ status, body }) => {
              cy.log(`status ${status}; data returned: ${Boolean(body.data)}`);
              expect(body, "rejected before execution: no data").not.to.have.property("data");
              expect(body.errors, "a limit error").to.be.an("array").and.not.be.empty;
            });
        }
      );
    });
  }
);
