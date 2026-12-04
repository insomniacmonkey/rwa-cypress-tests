import { api, TestUser } from "../../../support/api";

/**
 * Sign-in through the UI: the one place the tests use the sign-in form.
 * Every other UI test signs in with cy.loginSession (cy.session).
 */
describe("UI · sign in", { tags: ["@ui", "@auth", "@local"] }, () => {
  let user: TestUser;

  beforeEach(() => {
    api.createUser().then((u) => (user = u));
    api.signOut();
  });

  // EXPECTED: a clear error, still on /signin, and no session on the server.
  it(
    "UI-AUTH-01 · a wrong password shows an error and does not sign in",
    { tags: ["@smoke", "@edge"] },
    () => {
      cy.intercept("POST", api.apiUrl("/login")).as("login");
      cy.visit("/signin");
      cy.getBySel("signin-username").type(user.username);
      cy.getBySel("signin-password").type("Wrong-password-1", { log: false });
      cy.getBySel("signin-submit").click();

      cy.wait("@login").its("response.statusCode").should("eq", 401);
      cy.getBySel("signin-error")
        .should("be.visible")
        .and("have.text", "Username or password is invalid");
      cy.location("pathname").should("eq", "/signin");

      // No session was created: the server still says "not signed in".
      api.rest("GET", "/checkAuth").its("status").should("eq", 401);
    }
  );

  /**
   * UI-AUTH-02 · cy.session signs in once and reuses the session.
   *
   * EXPECTED:
   *   1. The first loginSession signs in through the app (one POST /login).
   *   2. A second loginSession for the same user RESTORES the cached session: no new
   *      POST /login, and the user is still signed in.
   *   3. If the server no longer accepts the session (here: logged out on the server),
   *      `validate` fails and cy.session signs in again (a second POST /login).
   */
  it("UI-AUTH-02 · cy.session reuses a sign-in and re-creates it when it goes stale", () => {
    cy.intercept("POST", api.apiUrl("/login")).as("login");

    // 1. Created
    cy.loginSession(user);
    cy.get("@login.all").should("have.length", 1);

    // 2. Restored: cy.session clears the page, cookies and storage, then puts the cache back.
    cy.loginSession(user);
    cy.visit("/");
    cy.getBySel("sidenav-username").should("contain", user.username);
    cy.get("@login.all").should("have.length", 1);

    // 3. Stale: end the session on the server, so validate() gets a 401 and signs in again.
    api.rest("POST", "/logout", { followRedirect: false });
    cy.loginSession(user);
    cy.get("@login.all").should("have.length", 2);
    cy.visit("/");
    cy.getBySel("sidenav-username").should("contain", user.username);
  });
});
