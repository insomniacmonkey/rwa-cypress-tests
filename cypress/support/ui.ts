import { apiUrl } from "./api/environment";

/**
 * UI helper commands. Same rules as the API helpers: they SET UP state and never
 * assert business results; specs make the checks.
 */

/**
 * Sign in once per user and reuse it (cy.session).
 *
 * This app keeps its signed-in state in BOTH a session cookie and
 * localStorage["authState"]. A cookie-only API login still lands on /signin, so the
 * setup drives the app's own login (cy.loginByXstate). cy.session caches cookies AND
 * localStorage, and `validate` re-runs the sign-in if the server no longer accepts
 * the cookie (e.g. the server restarted or the session was logged out).
 */
Cypress.Commands.add("loginSession", (user: { username: string; password: string }) => {
  return cy.session(
    ["user", user.username],
    () => {
      cy.loginByXstate(user.username, user.password);
    },
    {
      validate() {
        cy.request({ url: apiUrl("/checkAuth"), log: false })
          .its("status")
          .should("eq", 200);
      },
    }
  );
});

/**
 * Alias every POST /graphql by its operation name, e.g. @gqlListBankAccountQuery,
 * @gqlCreateBankAccountMutation, @gqlDeleteBankAccountMutation.
 */
export const gqlAlias = (operationName: string, query = "") =>
  `gql${operationName}${/^\s*mutation\b/.test(query) ? "Mutation" : "Query"}`;

Cypress.Commands.add("aliasGraphQL", () => {
  cy.intercept("POST", apiUrl("/graphql"), (req) => {
    const { operationName, query } = req.body ?? {};
    if (operationName) req.alias = gqlAlias(operationName, query);
  });
});

/** Role-based locator (the other allowed locator besides data-test). */
Cypress.Commands.add(
  "getByRole",
  (role: string, options?: Partial<Cypress.Loggable & Cypress.Timeoutable>) => {
    return cy.get(`[role="${role}"]`, options);
  }
);
