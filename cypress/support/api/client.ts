import { apiUrl, requireCapability } from "./environment";
import { buildBankAccount, buildUser, NewBankAccount, NewUser } from "./factories";
import {
  CREATE_BANK_ACCOUNT,
  DELETE_BANK_ACCOUNT,
  LIST_BANK_ACCOUNT,
  OPERATION,
} from "../graphql/operations";

/**
 * Thin API client for tests. Helpers SET UP state and return the response;
 * specs make the assertions. "Who am I" is the session cookie, so calling
 * signInAs(user) switches every following request to that user.
 */

export type GqlBody = {
  query: string;
  variables?: Record<string, unknown>;
  operationName?: string;
};

export type GqlOptions = {
  /** Accept header; the app itself sends application/json. */
  accept?: string;
  headers?: Record<string, string>;
};

export type TestUser = NewUser & { id: string };

/** POST /graphql as whoever is signed in. Never fails on status, so specs can assert errors. */
export const gql = (body: GqlBody, options: GqlOptions = {}) =>
  cy.request({
    method: "POST",
    url: apiUrl("/graphql"),
    body,
    headers: { Accept: options.accept ?? "application/json", ...options.headers },
    failOnStatusCode: false,
  });

/** Drop the current session so the next request is anonymous. */
export const signOut = () => cy.clearCookies();

export const signInAs = (user: Pick<NewUser, "username" | "password">) =>
  signOut().then(() =>
    cy.request({
      method: "POST",
      url: apiUrl("/login"),
      body: { username: user.username, password: user.password },
      log: false, // keep credentials out of the command log
    })
  );

/** Any REST call as whoever is signed in. Never fails on status, so specs can assert errors. */
export const rest = (
  method: Cypress.HttpMethod,
  path: string,
  options: Partial<Cypress.RequestOptions> = {}
) => cy.request({ method, url: apiUrl(path), failOnStatusCode: false, ...options });

/** POST /users (sign-up) and yield the raw response, for specs that check what sign-up returns. */
export const signUp = (user: NewUser) => {
  requireCapability("allowWrites", "create a user");
  requireCapability("selfServeTestUsers", "sign up a throwaway user");
  return cy.request({ method: "POST", url: apiUrl("/users"), body: user, log: false });
};

/** Sign up a fresh throwaway user. Does not sign in. */
export const createUser = (overrides: Partial<NewUser> = {}) => {
  const user = buildUser(overrides);
  return signUp(user).then((resp) => ({ ...user, id: resp.body.user.id }) as TestUser);
};

/** Create a fresh user and leave them signed in. */
export const createSignedInUser = (overrides: Partial<NewUser> = {}) =>
  createUser(overrides).then((user) => signInAs(user).then(() => user));

export const listBankAccounts = () =>
  gql({ query: LIST_BANK_ACCOUNT, operationName: OPERATION.listBankAccount });

export const createBankAccount = (overrides: Partial<NewBankAccount> = {}) => {
  requireCapability("allowWrites", "create a bank account");
  const input = buildBankAccount(overrides);
  return gql({
    query: CREATE_BANK_ACCOUNT,
    operationName: OPERATION.createBankAccount,
    variables: input,
  }).then((resp) => ({ input, resp }));
};

export const deleteBankAccount = (id: string) => {
  requireCapability("allowWrites", "delete a bank account");
  return gql({
    query: DELETE_BANK_ACCOUNT,
    operationName: OPERATION.deleteBankAccount,
    variables: { id },
  });
};
