import { api } from "../../../support/api";

/**
 * API-SEC-10 · The test-data endpoint exists only where it should.
 *
 * `/testData/:entity` returns every record of a table (users include password hashes)
 * and `POST /testData/seed` wipes and reseeds the whole database, both with no sign-in.
 * The backend mounts them only when NODE_ENV is development or test.
 *
 * EXPECTED: reachable only in environments whose settings allow data resets
 * (`canResetData`: local today). Everywhere else, 404.
 * ACTUAL (local, 2026-12-04): reachable with no session, which local.json allows. CON-04.
 *
 * SAFETY: this test only READS. It never calls POST /testData/seed.
 */
describe(
  "Security · test-data endpoint",
  { tags: ["@api", "@security", "@rest", "@local"] },
  () => {
    it(
      "API-SEC-10 · /testData is reachable only where the environment allows data resets",
      { tags: ["@smoke"] },
      () => {
        const allowed = api.hasCapability("canResetData");
        api.signOut();
        api.rest("GET", "/testData/users").then(({ status }) => {
          if (allowed) {
            cy.log(
              "Reachable with no session. Allowed here; must be 404 in shared environments (CON-04)."
            );
            expect(status, "reachable where allowed").to.eq(200);
          } else {
            expect(status, "not deployed in this environment").to.eq(404);
          }
        });
      }
    );
  }
);
