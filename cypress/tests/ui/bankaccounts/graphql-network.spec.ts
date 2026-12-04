import { api, TestUser } from "../../../support/api";
import { gqlAlias } from "../../../support/ui";
import { OPERATION } from "../../../support/graphql/operations";

/**
 * GraphQL network control with cy.intercept on POST /graphql.
 *
 * cy.aliasGraphQL() names each request by its operationName:
 *   @gqlListBankAccountQuery · @gqlCreateBankAccountMutation · @gqlDeleteBankAccountMutation
 *
 * DATA: a fresh user with one bank account (created through the API), signed in
 * with cy.loginSession. The bank account means the first-time setup dialog must NOT open.
 */
describe(
  "UI · bank accounts · GraphQL network control",
  { tags: ["@ui", "@graphql", "@bankaccounts", "@local"] },
  () => {
    let user: TestUser;

    beforeEach(() => {
      api.createSignedInUser().then((u) => {
        user = u;
        api.createBankAccount();
        cy.loginSession(user);
      });
      cy.aliasGraphQL();
    });

    /**
     * UI-GQL-01 · Alias by operation name and check exactly what the UI sent.
     * EXPECTED: CreateBankAccount carries the right operationName, the mutation
     * document and the typed values as variables; the list then refetches and shows
     * the new account. ACTUAL: matches, plus an undeclared `userId` variable (CON-10).
     */
    it(
      "UI-GQL-01 · adding a bank account sends the right GraphQL request",
      { tags: ["@regression"] },
      () => {
        const bank = api.buildBankAccount();
        cy.visit("/bankaccounts");
        cy.wait("@gqlListBankAccountQuery");
        cy.getBySel("bankaccount-new").click();
        cy.location("pathname").should("eq", "/bankaccounts/new");

        cy.getBySelLike("bankName-input").type(bank.bankName);
        cy.getBySelLike("routingNumber-input").type(bank.routingNumber);
        cy.getBySelLike("accountNumber-input").type(bank.accountNumber);
        cy.getBySelLike("submit").click();

        cy.wait("@gqlCreateBankAccountMutation").then(({ request, response }) => {
          expect(request.body.operationName).to.eq(OPERATION.createBankAccount);
          expect(request.body.query).to.match(/^\s*mutation CreateBankAccount\(/);
          // The UI also sends `userId`, which the mutation doesn't declare; the server
          // ignores it and uses the session's user instead (CON-10).
          expect(request.body.variables, "variables: the typed values plus userId").to.deep.equal({
            ...bank,
            userId: user.id,
          });
          expect(response?.statusCode).to.eq(200);
          expect(response?.body.data.createBankAccount.bankName).to.eq(bank.bankName);
        });

        // The list refetches and shows the new account.
        cy.wait("@gqlListBankAccountQuery");
        cy.location("pathname").should("eq", "/bankaccounts");
        cy.getBySel("bankaccount-list").should("contain", bank.bankName);
      }
    );

    /**
     * UI-GQL-02 · Forced GraphQL error: HTTP 200 with an `errors` array and `data: null`.
     * This is how GraphQL reports most failures, so the UI must check `errors`, not
     * just the HTTP status.
     */
    context("UI-GQL-02 · forced GraphQL error (HTTP 200 + errors)", () => {
      const graphqlError = {
        errors: [{ message: "Something went wrong (forced by test)" }],
        data: null,
      };

      const forceErrorOn = (operationName: string) =>
        cy.intercept("POST", api.apiUrl("/graphql"), (req) => {
          if (req.body?.operationName === operationName) {
            req.alias = `${gqlAlias(operationName, req.body.query)}Error`;
            req.reply({ statusCode: 200, body: graphqlError });
          }
        });

      // EXPECTED: a visible error ("couldn't load bank accounts") with a way to retry,
      // and NOT the first-time setup dialog (the user does have a bank account).
      // ACTUAL (2026-12-04): no error; the page says "No Bank Accounts" although the
      // user has one (the error is treated as an empty success). DEF-10.
      // Screenshot: "UI-GQL-02a actual".
      it(
        "UI-GQL-02a · a failed bank account list shows an error, not the setup dialog",
        { tags: ["@edge", "@known-defect"] },
        () => {
          forceErrorOn(OPERATION.listBankAccount);
          cy.visit("/bankaccounts");
          cy.wait("@gqlListBankAccountQueryError");
          cy.screenshot("UI-GQL-02a actual");

          cy.getBySel("user-onboarding-dialog").should("not.exist");
          cy.contains("No Bank Accounts").should("not.exist"); // the user does have one
          cy.getByRole("alert").should("be.visible").and("not.be.empty");
        }
      );

      // EXPECTED: an error message; the form stays open with the typed values; no
      // "saved" state. ACTUAL (2026-12-04): no error; the UI goes back to /bankaccounts
      // as if it saved, and the typed values are lost. DEF-10.
      // Screenshot: "UI-GQL-02b actual".
      it(
        "UI-GQL-02b · a failed save shows an error and keeps the form",
        { tags: ["@edge", "@known-defect"] },
        () => {
          const bank = api.buildBankAccount();
          forceErrorOn(OPERATION.createBankAccount);
          cy.visit("/bankaccounts/new");
          cy.getBySelLike("bankName-input").type(bank.bankName);
          cy.getBySelLike("routingNumber-input").type(bank.routingNumber);
          cy.getBySelLike("accountNumber-input").type(bank.accountNumber);
          cy.getBySelLike("submit").click();
          cy.wait("@gqlCreateBankAccountMutationError");
          cy.screenshot("UI-GQL-02b actual");

          cy.getByRole("alert").should("be.visible").and("not.be.empty");
          cy.location("pathname").should("eq", "/bankaccounts/new");
          cy.getBySel("bankaccount-bankName-input")
            .find("input")
            .should("have.value", bank.bankName);
        }
      );
    });

    /**
     * UI-GQL-03 · Forced network failure on ListBankAccount.
     * EXPECTED: a visible "can't reach the server" message with a retry; the rest of the
     * page still works. ACTUAL (2026-12-04): the page still works, but there's no
     * error; it says "No Bank Accounts" although the user has one. DEF-10.
     * Screenshot: "UI-GQL-03 actual".
     */
    it(
      "UI-GQL-03 · a network failure shows an error and the page still works",
      { tags: ["@edge", "@known-defect"] },
      () => {
        cy.intercept("POST", api.apiUrl("/graphql"), (req) => {
          if (req.body?.operationName === OPERATION.listBankAccount) {
            req.alias = "listBankAccountNetworkError";
            req.reply({ forceNetworkError: true });
          }
        });
        cy.visit("/bankaccounts");
        cy.wait("@listBankAccountNetworkError");
        cy.screenshot("UI-GQL-03 actual");

        cy.getBySel("bankaccount-new").should("be.visible"); // the page didn't break
        cy.getBySel("sidenav-user-full-name").should("be.visible");
        cy.contains("No Bank Accounts").should("not.exist"); // the user does have one
        cy.getByRole("alert").should("be.visible").and("not.be.empty");
      }
    );
  }
);
