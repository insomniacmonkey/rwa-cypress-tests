import { api, assertions, TestUser } from "../../../support/api";

/**
 * Cross-layer checks: an action in one layer must be visible in the other.
 * The API calls reuse the UI's session cookie (cy.request shares the browser's
 * cookies), so they see exactly what the signed-in user sees.
 */
describe("UI · cross-layer checks", { tags: ["@ui", "@crosslayer", "@local"] }, () => {
  let user: TestUser;

  beforeEach(() => {
    api.createSignedInUser().then((u) => {
      user = u;
      api.createBankAccount(); // so the first-time setup dialog stays closed
      cy.loginSession(user);
    });
    cy.aliasGraphQL();
  });

  // UI → GraphQL: add a bank account in the UI, then find it through the API.
  it(
    "UI-XL-01 · a bank account added in the UI is returned by GraphQL",
    { tags: ["@api", "@regression"] },
    () => {
      const bank = api.buildBankAccount();
      cy.visit("/bankaccounts/new");
      cy.getBySelLike("bankName-input").type(bank.bankName);
      cy.getBySelLike("routingNumber-input").type(bank.routingNumber);
      cy.getBySelLike("accountNumber-input").type(bank.accountNumber);
      cy.getBySelLike("submit").click();
      cy.wait("@gqlCreateBankAccountMutation");
      cy.getBySel("bankaccount-list").should("contain", bank.bankName);

      api.listBankAccounts().then(({ body }) => {
        const saved = body.data.listBankAccount.find((a: any) => a.bankName === bank.bankName);
        expect(saved, "found through GraphQL").to.exist;
        assertions.expectBankAccount(saved, { ownerId: user.id, input: bank, isDeleted: false });
      });
    }
  );

  // GraphQL → UI: create through the API, then see it on the page.
  it(
    "UI-XL-02 · a bank account created through GraphQL is listed in the UI",
    { tags: ["@regression"] },
    () => {
      api.createBankAccount().then(({ input, resp }) => {
        const id = resp.body.data.createBankAccount.id;
        cy.visit("/bankaccounts");
        cy.getBySel(`bankaccount-list-item-${id}`)
          .should("contain", input.bankName)
          .and("not.contain", "(Deleted)");
        cy.getBySel(`bankaccount-list-item-${id}`)
          .find("[data-test=bankaccount-delete]")
          .should("be.visible");
      });
    }
  );

  // GraphQL delete → UI shows it as deleted, with no delete button.
  it(
    "UI-XL-03 · a bank account deleted through GraphQL shows as (Deleted) in the UI",
    { tags: ["@regression"] },
    () => {
      api.createBankAccount().then(({ input, resp }) => {
        const id = resp.body.data.createBankAccount.id;
        api.deleteBankAccount(id);
        cy.visit("/bankaccounts");
        cy.getBySel(`bankaccount-list-item-${id}`).should("contain", `${input.bankName} (Deleted)`);
        cy.getBySel(`bankaccount-list-item-${id}`)
          .find("[data-test=bankaccount-delete]")
          .should("not.exist");
      });
    }
  );

  // UI payment → REST: the transaction and the new balance are in the API.
  it(
    "UI-XL-04 · a payment made in the UI is in the API with the new balance",
    { tags: ["@api", "@payments"] },
    () => {
      const note = `XL-04 ${Date.now()}`;
      let receiver: TestUser;

      // A payer with $50.00 and a bank account (so the setup dialog stays closed).
      api.createUser().then((r) => (receiver = r));
      api.createSignedInUser({ balance: 5000 }).then((payer) => {
        api.createBankAccount();
        cy.loginSession(payer);
        cy.intercept("POST", api.apiUrl("/transactions")).as("createTransaction");

        cy.visit("/transaction/new");
        cy.then(() => {
          cy.getBySel("user-list-search-input").type(receiver.username);
          cy.getBySel(`user-list-item-${receiver.id}`).click();
        });
        cy.getBySelLike("amount-input").type("12");
        cy.getBySelLike("description-input").type(note);
        cy.getBySelLike("submit-payment").click();
        cy.wait("@createTransaction").its("response.statusCode").should("eq", 200);
        cy.contains(`Paid $12.00 for ${note}`).should("be.visible");

        api.rest("GET", "/transactions").then(({ body }) => {
          const tx = body.results.find((t: any) => t.description === note);
          expect(tx, "the payment is in GET /transactions").to.exist;
          expect(tx).to.include({
            senderId: payer.id,
            receiverId: receiver.id,
            amount: 1200, // cents
            status: "complete",
          });
          expect(tx.requestStatus, "a payment, not a request").to.be.undefined;
        });
        api.rest("GET", "/checkAuth").its("body.user.balance").should("eq", 3800);
      });
    }
  );
});
