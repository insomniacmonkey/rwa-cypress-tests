import { api, assertions } from "../../../support/api";

/**
 * API-SEC-01 · Password hashes never leave the server
 *
 * EXPECTED: no API response contains a `password` field, for any user, including the
 * caller. A bcrypt hash is still a secret: it can be cracked offline.
 * (OWASP API3:2023, Broken Object Property Level Authorization: return only the
 * properties the client needs.)
 *
 * ACTUAL (2026-12-04, live): sign-up, login, checkAuth, GET /users/:id, the users list
 * and user search all return `password` (a bcrypt hash). The list and search return it
 * for EVERY user. DEF-02.
 *
 * The test checks every endpoint before failing, so the failure lists each one that
 * leaks, and it keeps passing endpoints honest (e.g. /users/profile/:username).
 * Note: GET /testData/users also returns hashes; that route is test-only (API-SEC-10).
 */
describe(
  "Security · sensitive data in responses",
  { tags: ["@api", "@security", "@rest", "@local"] },
  () => {
    it(
      "API-SEC-01 · no response includes a password hash",
      { tags: ["@critical", "@known-defect"] },
      () => {
        const leaks: string[] = [];
        const check = (label: string) => (resp: Cypress.Response<unknown>) => {
          expect(resp.status, `${label} succeeded`).to.be.within(200, 299);
          const paths = assertions.findKeyPaths(resp.body, "password");
          if (paths.length) leaks.push(`${label}: ${paths.length} (e.g. ${paths[0]})`);
        };

        // Someone else to find in the list and search.
        api.createUser().then((other) => {
          const me = api.buildUser();

          api.signUp(me).then((resp) => {
            check("POST /users (sign-up)")(resp);
            const myId = resp.body.user.id;

            api.signInAs(me).then(check("POST /login"));
            api.rest("GET", "/checkAuth").then(check("GET /checkAuth"));
            api.rest("GET", `/users/${myId}`).then(check("GET /users/:ownId"));
            api.rest("GET", "/users").then(check("GET /users"));
            api
              .rest("GET", "/users/search", { qs: { q: other.username } })
              .then(check("GET /users/search"));
            api
              .rest("GET", `/users/profile/${other.username}`)
              .then(check("GET /users/profile/:username"));
          });
        });

        cy.then(() => {
          expect(leaks, `endpoints returning password hashes:\n${leaks.join("\n")}`).to.deep.equal(
            []
          );
        });
      }
    );
  }
);
