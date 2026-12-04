import { api, assertions } from "../../../support/api";
import { LIST_BANK_ACCOUNT } from "../../../support/graphql/operations";

/**
 * API-SEC-11 · Errors don't leak stack traces or internal messages.
 *
 * EXPECTED: every error a caller can trigger comes back as a short, generic message,
 * with no JavaScript error names, stack frames, file paths or HTML error pages.
 * (OWASP: error details help attackers map the system; log them server-side instead.)
 *
 * Split into three tests so the passing cases block regressions while the two
 * known defects are tracked separately.
 */
describe("Security · error responses", { tags: ["@api", "@security", "@local"] }, () => {
  const expectNoInternals = (label: string, body: unknown) => {
    const found = assertions.internalDetailsIn(body);
    expect(found, `${label} exposes no internals`).to.deep.equal([]);
  };

  // EXPECTED and ACTUAL match: graphql-js validation and auth errors are clean.
  it(
    "API-SEC-11a · validation and sign-in errors contain no internal details",
    { tags: ["@regression", "@graphql", "@rest"] },
    () => {
      api.createSignedInUser();
      api.gql({ query: "query Bad { listBankAccount { nope } }" }).then(({ body }) => {
        expectNoInternals("GraphQL validation error", body);
      });
      api.gql({ query: "query Broken { listBankAccount {" }).then(({ body }) => {
        expectNoInternals("GraphQL syntax error", body);
      });
      api.rest("GET", "/testData/notATable").then(({ body }) => {
        expectNoInternals("REST validation error", body);
      });
      api.signOut();
      api
        .rest("POST", "/login", { body: { username: "nobody", password: "wrong" } })
        .then(({ status, body }) => {
          expect(status, "wrong sign-in is 401").to.eq(401);
          expectNoInternals("failed sign-in", body);
        });
      api
        .rest("GET", "/checkAuth")
        .then(({ body }) => expectNoInternals("no session (REST)", body));
    }
  );

  // EXPECTED: a resolver that hits a problem returns a generic error.
  // ACTUAL (2026-12-04): with no session, listBankAccount returns
  // "TypeError: Cannot read properties of undefined (reading 'id')". DEF-07.
  it(
    "API-SEC-11b · a GraphQL error during execution contains no internal details",
    { tags: ["@graphql", "@known-defect"] },
    () => {
      api.signOut();
      api.gql({ query: LIST_BANK_ACCOUNT }).then(({ body }) => {
        expectNoInternals("GraphQL execution error", body);
      });
    }
  );

  // EXPECTED: a body that isn't valid JSON gets a 400 with a short JSON error.
  // ACTUAL (2026-12-04): 400 with Express's HTML error page containing the full
  // SyntaxError stack trace and absolute server file paths (node_modules/body-parser…),
  // on both REST and GraphQL. The app has no error handler, and Express prints stacks
  // whenever NODE_ENV isn't "production" (the app runs as development or test). DEF-15.
  it(
    "API-SEC-11c · a malformed JSON body gets a clean 400, not a stack trace",
    { tags: ["@rest", "@graphql", "@known-defect"] },
    () => {
      const sendBadJson = (path: string) =>
        api.rest("POST", path, {
          body: "{ this is not json",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
        });

      ["/login", "/graphql"].forEach((path) => {
        sendBadJson(path).then(({ status, headers, body }) => {
          expect(status, `${path} status`).to.eq(400);
          expectNoInternals(`${path} malformed JSON`, body);
          expect(headers["content-type"], `${path} answers in JSON`).to.include("json");
        });
      });
    }
  );
});
