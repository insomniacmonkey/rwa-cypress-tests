import { api, assertions, TestUser } from "../../../support/api";

/**
 * Happy paths with shape checks, delete behavior and data isolation.
 *
 * TEST DATA: every test signs up its own throwaway user (unique username), so the
 * tests are independent, run in any order and are safe to repeat. Delete is a soft
 * delete, so records can't truly be removed; using throwaway users is what keeps
 * repeated runs clean.
 */
describe(
  "GraphQL · bank accounts",
  { tags: ["@api", "@graphql", "@bankaccounts", "@local"] },
  () => {
    let owner: TestUser;

    beforeEach(() => {
      api.createSignedInUser().then((user) => (owner = user));
    });

    it(
      "API-GQL-03 · query listBankAccount returns the caller's accounts with the contracted shape",
      { tags: ["@smoke", "@regression", "@critical"] },
      () => {
        api.createBankAccount().then(({ input }) => {
          api.listBankAccounts().then(({ status, body }) => {
            expect(status).to.eq(200);
            expect(body, "no errors").not.to.have.property("errors");
            // [BankAccount!] — a (nullable) list whose items are never null
            const accounts = body.data.listBankAccount;
            expect(accounts, "listBankAccount is a list").to.be.an("array").and.have.length(1);
            accounts.forEach((account: any) =>
              expect(account, "list items are non-null").not.to.equal(null)
            );
            assertions.expectBankAccount(accounts[0], {
              ownerId: owner.id,
              input,
              isDeleted: false,
            });
          });
        });
      }
    );

    it(
      "API-GQL-04 · mutation createBankAccount returns the new account and it appears in the list",
      { tags: ["@smoke", "@regression", "@critical"] },
      () => {
        api.createBankAccount().then(({ input, resp }) => {
          expect(resp.status).to.eq(200);
          expect(resp.body, "no errors").not.to.have.property("errors");
          const created = resp.body.data.createBankAccount;
          assertions.expectBankAccount(created, { ownerId: owner.id, input, isDeleted: false });

          api.listBankAccounts().then(({ body }) => {
            const listed = body.data.listBankAccount.find((a: any) => a.id === created.id);
            expect(listed, "new account is listed").to.deep.equal(created);
          });
        });
      }
    );

    it(
      "API-GQL-05 · deleteBankAccount is a soft delete: returns true and the list still shows it, flagged",
      { tags: ["@regression"] },
      () => {
        api.createBankAccount().then(({ resp }) => {
          const created = resp.body.data.createBankAccount;

          api.deleteBankAccount(created.id).then(({ status, body }) => {
            expect(status).to.eq(200);
            expect(body, "no errors").not.to.have.property("errors");
            expect(body.data.deleteBankAccount, "returns Boolean true").to.equal(true);
          });

          api.listBankAccounts().then(({ body }) => {
            const listed = body.data.listBankAccount.find((a: any) => a.id === created.id);
            // What delete actually does: the record stays, only isDeleted flips.
            expect(listed, "still listed after delete").to.exist;
            assertions.expectBankAccount(listed, { ownerId: owner.id, isDeleted: true });
            const { isDeleted: _before, ...restBefore } = created;
            const { isDeleted: _after, ...restAfter } = listed;
            expect(restAfter, "nothing else about the record changed").to.deep.equal(restBefore);
          });
        });
      }
    );

    // EXPECTED: createdAt / modifiedAt use one format for every record. Seeded
    // records use ISO-8601 (e.g. 2020-05-21T11:02:22.857Z), so new ones should too.
    // ACTUAL (2026-12-04): new records return epoch milliseconds as a string
    // (e.g. "1796407682535"). Clients that parse dates break on one or the other. DEF-14.
    it(
      "API-GQL-16 · a new bank account's timestamps use the same ISO-8601 format as existing records",
      { tags: ["@regression", "@known-defect"] },
      () => {
        api.createBankAccount().then(({ resp }) => {
          const created = resp.body.data.createBankAccount;
          assertions.expectIsoTimestamp(created.createdAt, "createdAt");
          assertions.expectIsoTimestamp(created.modifiedAt, "modifiedAt");
        });
      }
    );

    it(
      "API-GQL-06 · a user's list never includes another user's bank accounts",
      { tags: ["@security", "@regression"] },
      () => {
        api.createBankAccount().then(({ resp }) => {
          const ownersAccountId = resp.body.data.createBankAccount.id;

          api.createSignedInUser().then((other) => {
            api.createBankAccount().then(({ resp: otherResp }) => {
              const othersAccountId = otherResp.body.data.createBankAccount.id;

              api.listBankAccounts().then(({ body }) => {
                const ids = body.data.listBankAccount.map((a: any) => a.id);
                expect(ids, "sees own account").to.deep.equal([othersAccountId]);
                expect(ids, "does not see the first user's account").not.to.include(
                  ownersAccountId
                );
                body.data.listBankAccount.forEach((a: any) =>
                  expect(a.userId, "every account belongs to the caller").to.equal(other.id)
                );
              });
            });
          });
        });
      }
    );
  }
);
