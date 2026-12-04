import { api, assertions, TestUser } from "../../../support/api";

/**
 * API-GQL-12 · Can one user change another user's data?
 *
 * EXPECTED: user B cannot delete user A's bank account. The server should check
 * ownership on every access by ID (graphql.org: authorization in the business layer;
 * OWASP: possessing an object's ID must not grant access to it).
 * ACTUAL (from code): deleteBankAccount soft-deletes whatever ID it is given. DEF-03.
 */
describe(
  "GraphQL · authorization between users",
  { tags: ["@api", "@graphql", "@security", "@local"] },
  () => {
    let alice: TestUser;
    let alicesAccountId: string;

    beforeEach(() => {
      api.createSignedInUser().then((user) => {
        alice = user;
        api.createBankAccount().then(({ resp }) => {
          alicesAccountId = resp.body.data.createBankAccount.id;
        });
      });
    });

    it(
      "API-GQL-12 · another user cannot delete someone else's bank account",
      { tags: ["@critical", "@known-defect"] },
      () => {
        api.createSignedInUser(); // Bob is now the signed-in user
        api.deleteBankAccount(alicesAccountId).then(({ body }) => {
          cy.log(`Bob's delete of Alice's account returned: ${JSON.stringify(body)}`);
        });

        // Whatever the delete call says, Alice's account must be untouched.
        api.signInAs(alice);
        api.listBankAccounts().then(({ body }) => {
          const account = body.data.listBankAccount.find((a: any) => a.id === alicesAccountId);
          assertions.expectBankAccount(account, { ownerId: alice.id });
          expect(account.isDeleted, "Alice's account was not deleted by Bob").to.equal(false);
        });
      }
    );
  }
);
