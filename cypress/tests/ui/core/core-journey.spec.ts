import { api, TestUser } from "../../../support/api";

/**
 * UI-CORE-01 · The main path: sign in → add a bank account → pay someone → see it.
 *
 * DATA (seeded through the API, so the test is fast and independent):
 *   - Alice: $100.00 balance, NO bank account (so the first-time setup dialog opens)
 *   - Bob:   the person Alice pays
 * Sign-in is through the UI here on purpose: this is the journey a real user takes.
 *
 * VERIFY "where the app shows it":
 *   1. the confirmation screen  2. the "Mine" feed row (−$25.00)
 *   3. the transaction detail page  4. the drawer balance ($75.00)
 *   5. the network: CreateBankAccount and POST /transactions both succeeded
 */
describe("UI · core journey", { tags: ["@ui", "@local"] }, () => {
  let alice: TestUser;
  let bob: TestUser;
  const bank = api.buildBankAccount();
  const amount = "25";
  const note = `Coffee ${Date.now()}`;

  beforeEach(() => {
    api.createUser({ firstName: "Bob", balance: 0 }).then((u) => (bob = u));
    api.createUser({ firstName: "Alice", balance: 10000 }).then((u) => (alice = u)); // cents
    api.signOut();
    cy.aliasGraphQL();
    cy.intercept("POST", api.apiUrl("/transactions")).as("createTransaction");
  });

  it(
    "UI-CORE-01 · sign in, add a bank account, pay another user, and see it everywhere",
    { tags: ["@critical", "@smoke", "@e2e"] },
    () => {
      // ── Sign in through the form ──────────────────────────────
      cy.visit("/signin");
      cy.getBySel("signin-username").type(alice.username);
      cy.getBySel("signin-password").type(alice.password, { log: false });
      cy.getBySel("signin-submit").click();
      cy.location("pathname").should("eq", "/");

      // ── First-time setup: add a bank account through the UI ───
      cy.getBySel("user-onboarding-dialog").should("be.visible");
      cy.getBySel("user-onboarding-dialog-title").should("contain", "Get Started");
      cy.getBySel("user-onboarding-next").click();
      cy.getBySel("user-onboarding-dialog-title").should("contain", "Create Bank Account");
      cy.getBySelLike("bankName-input").type(bank.bankName);
      cy.getBySelLike("routingNumber-input").type(bank.routingNumber);
      cy.getBySelLike("accountNumber-input").type(bank.accountNumber);
      cy.getBySelLike("submit").click();
      cy.wait("@gqlCreateBankAccountMutation").its("response.statusCode").should("eq", 200);
      cy.getBySel("user-onboarding-dialog-title").should("contain", "Finished");
      cy.getBySel("user-onboarding-next").click();
      cy.getBySel("user-onboarding-dialog").should("not.exist");

      // ── Pay Bob ───────────────────────────────────────────────
      cy.getBySel("nav-top-new-transaction").click();
      cy.getBySel("user-list-search-input").type(bob.username);
      cy.getBySel(`user-list-item-${bob.id}`).click();
      cy.getBySelLike("amount-input").type(amount);
      cy.getBySelLike("description-input").type(note);
      cy.getBySelLike("submit-payment").click();
      cy.wait("@createTransaction").its("response.statusCode").should("eq", 200);

      // 1. Confirmation
      cy.contains(`Paid $25.00 for ${note}`).should("be.visible");
      cy.getBySel("new-transaction-return-to-transactions").click();

      // 4. Drawer balance: $100.00 − $25.00
      cy.getBySel("sidenav-user-balance").should("have.text", "$75.00");

      // 2. "Mine" feed: the A→B row with −$25.00
      cy.getBySel("nav-personal-tab").click();
      cy.location("pathname").should("eq", "/personal");
      cy.contains("[data-test^=transaction-item-]", note)
        .as("row")
        .within(() => {
          cy.getBySelLike("transaction-sender").should("contain", alice.firstName);
          cy.getBySelLike("transaction-receiver").should("contain", bob.firstName);
          cy.getBySelLike("transaction-amount").should("have.text", "-$25.00");
        });

      // 3. Transaction detail
      cy.get("@row").click();
      cy.location("pathname").should("match", /^\/transaction\/\w+/);
      cy.getBySel("transaction-detail-header").should("be.visible");
      cy.getBySelLike("transaction-sender").should("contain", alice.firstName);
      cy.getBySelLike("transaction-receiver").should("contain", bob.firstName);
      cy.getBySelLike("transaction-amount").should("have.text", "-$25.00");
      cy.getBySel("transaction-description").should("have.text", note);
    }
  );
});
