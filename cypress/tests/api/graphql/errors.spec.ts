import { api, assertions } from "../../../support/api";
import {
  CREATE_BANK_ACCOUNT,
  LIST_BANK_ACCOUNT,
  OPERATION,
} from "../../../support/graphql/operations";

/**
 * Edge and error conditions for POST /graphql.
 *
 * Each case states what the API SHOULD return and why. Where the app falls short,
 * the test asserts the correct behavior and is tagged @known-defect (left out of
 * blocking runs) with the defect ID from docs/defects/defects-and-concerns.md.
 *
 * Reference for status codes: GraphQL over HTTP spec. With Accept: application/json
 * (what the app sends) a request that fails validation may return 200 with only an
 * `errors` key; with Accept: application/graphql-response+json it must be 4xx.
 */
describe(
  "GraphQL · edge and error conditions",
  { tags: ["@api", "@graphql", "@edge", "@local"] },
  () => {
    const expectNothingCreated = () =>
      api.listBankAccounts().then(({ body }) => {
        expect(body.data.listBankAccount, "no bank account was created").to.deep.equal([]);
      });

    context("no session", () => {
      beforeEach(() => api.signOut());

      // EXPECTED: no bank account data and no side effects for an anonymous caller.
      it(
        "API-GQL-07a · without a session, no data is returned and nothing is created",
        { tags: ["@security", "@regression", "@critical"] },
        () => {
          api.listBankAccounts().then(({ body }) => {
            expect(body.errors, "an error is returned").to.be.an("array").and.not.be.empty;
            expect(body.data?.listBankAccount ?? null, "no bank accounts returned").to.equal(null);
          });

          api
            .gql({
              query: CREATE_BANK_ACCOUNT,
              operationName: OPERATION.createBankAccount,
              variables: api.buildBankAccount(),
            })
            .then(({ body }) => {
              expect(body.errors, "create is refused").to.be.an("array").and.not.be.empty;
              expect(body.data?.createBankAccount ?? null, "nothing created").to.equal(null);
            });
        }
      );

      // EXPECTED: rejected BEFORE execution with a clear authentication error
      // (HTTP 401, or an error with extensions.code UNAUTHENTICATED) and no internal
      // details. WHY: graphql.org puts authentication before execution; OWASP says
      // errors must not leak internals.
      // ACTUAL (2026-12-04): 200, data.listBankAccount null, message
      // "TypeError: Cannot read properties of undefined (reading 'id')". Mismatch: DEF-07.
      it(
        "API-GQL-07b · without a session, the error is a clear auth error with no internal details",
        { tags: ["@security", "@known-defect"] },
        () => {
          api.listBankAccounts().then(({ status, body }) => {
            const messages = assertions.errorMessages(body);
            expect(messages.join(" | "), "no internal error text").not.to.match(
              /TypeError|Cannot read propert|undefined/i
            );
            const code = body.errors?.[0]?.extensions?.code;
            expect(
              status === 401 || code === "UNAUTHENTICATED",
              `401 or UNAUTHENTICATED (got status ${status}, code ${code}, messages "${messages}")`
            ).to.equal(true);
          });
        }
      );
    });

    context("signed in", () => {
      beforeEach(() => api.createSignedInUser());

      // EXPECTED: validation error naming the field; the request never executes, so
      // there is no `data` key. 200 for application/json, 400 for graphql-response+json.
      // ACTUAL: matches.
      it(
        "API-GQL-08 / API-GQL-14 · an invalid field is rejected before execution, with the right status per Accept header",
        { tags: ["@regression"] },
        () => {
          const query = "query BadField { listBankAccount { id notARealField } }";

          api.gql({ query }, { accept: "application/json" }).then(({ status, body }) => {
            expect(status, "legacy application/json").to.eq(200);
            assertions.expectRequestErrorOnly(body);
            expect(assertions.errorMessages(body)[0]).to.eq(
              'Cannot query field "notARealField" on type "BankAccount".'
            );
          });

          api
            .gql({ query }, { accept: "application/graphql-response+json" })
            .then(({ status, headers, body }) => {
              expect(status, "application/graphql-response+json").to.eq(400);
              expect(headers["content-type"]).to.include("application/graphql-response+json");
              assertions.expectRequestErrorOnly(body);
            });
        }
      );

      // EXPECTED: one validation error per missing required (String!) argument, no
      // execution, nothing created. ACTUAL: matches.
      it(
        "API-GQL-09 · missing required arguments are each reported and nothing is created",
        { tags: ["@regression"] },
        () => {
          api
            .gql({
              query: 'mutation MissingArgs { createBankAccount(bankName: "QA Bank") { id } }',
            })
            .then(({ status, body }) => {
              expect(status).to.eq(200);
              assertions.expectRequestErrorOnly(body);
              const messages = assertions.errorMessages(body);
              expect(messages).to.have.length(2);
              expect(messages[0]).to.include(
                'argument "accountNumber" of type "String!" is required'
              );
              expect(messages[1]).to.include(
                'argument "routingNumber" of type "String!" is required'
              );
            });
          expectNothingCreated();
        }
      );

      // EXPECTED: a variable of the wrong type is rejected before execution.
      // ACTUAL: matches ("String cannot represent a non string value").
      it(
        "API-GQL-10a · a wrongly typed variable is rejected and nothing is created",
        { tags: ["@regression"] },
        () => {
          api
            .gql({
              query: CREATE_BANK_ACCOUNT,
              operationName: OPERATION.createBankAccount,
              variables: { ...api.buildBankAccount(), bankName: 12345 },
            })
            .then(({ status, body }) => {
              expect(status).to.eq(200);
              assertions.expectRequestErrorOnly(body);
              expect(assertions.errorMessages(body)[0]).to.include(
                "String cannot represent a non string value"
              );
            });
          expectNothingCreated();
        }
      );

      // EXPECTED: values that break the business rules are rejected by the server.
      // The UI requires: bank name 5+ chars, routing number exactly 9 digits, account
      // number 9-12 digits. The server must enforce its own rules; API callers skip the UI.
      // ACTUAL (from code): the server only checks the values are strings. DEF-08.
      it(
        "API-GQL-10b · bank account values in an invalid format are rejected",
        { tags: ["@security", "@known-defect"] },
        () => {
          api
            .gql({
              query: CREATE_BANK_ACCOUNT,
              operationName: OPERATION.createBankAccount,
              variables: { bankName: "", accountNumber: "x", routingNumber: "1" },
            })
            .then(({ body }) => {
              expect(body.errors, "invalid values are refused").to.be.an("array").and.not.be.empty;
            });
          expectNothingCreated();
        }
      );

      // EXPECTED: malformed requests are rejected with 400 and nothing executes.
      it(
        "API-GQL-11 · malformed requests are rejected with a 4xx",
        { tags: ["@regression"] },
        () => {
          const send = (body: Cypress.RequestBody, contentType = "application/json") =>
            cy.request({
              method: "POST",
              url: api.apiUrl("/graphql"),
              body,
              headers: { "Content-Type": contentType, Accept: "application/json" },
              failOnStatusCode: false,
            });

          send("{ this is not json", "application/json").its("status").should("eq", 400);
          send({}).its("status").should("be.within", 400, 499); // no query at all
          send({ query: LIST_BANK_ACCOUNT }, "text/plain") // not a GraphQL content type
            .its("status")
            .should("be.within", 400, 499);
        }
      );

      // EXPECTED: an operationName that isn't in the document is a request error and
      // nothing executes. ACTUAL: matches, though the message is generic
      // ("Unable to detect operation AST") rather than naming the missing operation.
      it(
        "API-GQL-15 · an operationName that doesn't match the document is rejected",
        { tags: ["@regression"] },
        () => {
          api
            .gql({ query: LIST_BANK_ACCOUNT, operationName: "NoSuchOperation" })
            .then(({ status, body }) => {
              expect(status).to.be.oneOf([200, 400]);
              assertions.expectRequestErrorOnly(body);
              cy.log(`message: ${assertions.errorMessages(body)[0]}`);
            });
        }
      );

      // EXPECTED: deleting an ID that doesn't exist reports it (error or false).
      // ACTUAL (from code): always returns true. DEF-11.
      it(
        "API-GQL-13 · deleting a bank account that doesn't exist is not reported as success",
        { tags: ["@known-defect"] },
        () => {
          api.deleteBankAccount("doesNotExist123").then(({ body }) => {
            const reportedProblem =
              Boolean(body.errors?.length) || body.data?.deleteBankAccount === false;
            expect(reportedProblem, `error or false (got ${JSON.stringify(body)})`).to.equal(true);
          });
        }
      );
    });
  }
);
