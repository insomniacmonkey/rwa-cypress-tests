/// <reference types="cypress" />

// Types for the UI helper commands in cypress/support/ui.ts.
declare namespace Cypress {
  interface Chainable {
    /** Sign in through the app once per user and reuse the session (cookie + localStorage). */
    loginSession(user: { username: string; password: string }): Chainable<null>;

    /** Alias POST /graphql requests by operation name, e.g. @gqlCreateBankAccountMutation. */
    aliasGraphQL(): Chainable<null>;

    /** Role-based locator: [role="<role>"]. */
    getByRole(
      role: string,
      options?: Partial<Loggable & Timeoutable>
    ): Chainable<JQuery<HTMLElement>>;
  }
}
