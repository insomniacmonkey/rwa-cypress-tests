import { api, TestUser } from "../../../support/api";

/**
 * Accessibility.
 *
 * UI-A11Y-01 · automated axe scan (cypress-axe + axe-core, free) on key pages.
 *   Fails on "serious" and "critical" issues; logs every issue found.
 *   ACTUAL (2026-12-04): all three pages have serious or critical issues. DEF-16.
 *   Each run prints the full list in the terminal, e.g. for the home feed:
 *     [critical] image-alt (20) · [critical] aria-required-children (2)
 *     [serious] color-contrast (3) · link-name (2) · list (2) · listitem (10)
 *
 * UI-A11Y-02 · keyboard-only paths through core flows. Focus moves with real Tab
 *   presses (cy.press), text is typed into the focused field, and each step checks
 *   that the next control can be reached with Tab.
 *   ACTIVATING a control: buttons get a real Space press. Cypress's Electron browser
 *   doesn't turn cy.press(Enter) into a click (tested 2026-12-04, Cypress 16.1.1), so
 *   for links we fire the click that Enter produces in a real browser. Reaching the
 *   control by Tab is the part that tests accessibility.
 */

const { TAB, SPACE } = Cypress.Keyboard.Keys;

type Violation = { id: string; impact?: string | null; help: string; nodes: unknown[] };

/** Write each issue to the command log and to the terminal running Cypress. */
const logViolations = (violations: Violation[]) => {
  const lines = violations.map(
    (v) =>
      `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} element${v.nodes.length === 1 ? "" : "s"})`
  );
  lines.forEach((message, i) =>
    Cypress.log({ name: "a11y", message, consoleProps: () => violations[i] })
  );
  cy.task("log", `axe · ${violations.length} issue(s)\n  ${lines.join("\n  ")}`, { log: false });
};

/** Log every issue, then fail only on serious and critical ones. */
const scanPage = (page: string) => {
  cy.injectAxe();
  cy.log(`axe scan: ${page}`);
  cy.checkA11y(undefined, undefined, logViolations, true); // report everything
  cy.checkA11y(undefined, { includedImpacts: ["serious", "critical"] }, logViolations);
};

/** Press Tab until the focused element is inside `selector`; fail if it's never reached. */
const tabTo = (selector: string, maxPresses = 40) => {
  const step = (n: number): Cypress.Chainable<JQuery<Element>> =>
    cy.press(TAB).then(() =>
      cy.document({ log: false }).then((doc) => {
        const el = doc.activeElement;
        if (el && el.closest(selector)) return cy.wrap(Cypress.$(el), { log: false });
        if (n >= maxPresses) {
          throw new Error(`${selector} is not reachable with Tab within ${maxPresses} presses`);
        }
        return step(n + 1);
      })
    );
  return step(1);
};

/** Activate the focused control the way a keyboard user would (see the note above). */
const activateFocused = () =>
  cy.focused().then(($el) => {
    if ($el.is("button")) cy.press(SPACE);
    else cy.wrap($el).click(); // a link: the click Enter would fire
  });

describe("UI · accessibility", { tags: ["@ui", "@a11y", "@local"] }, () => {
  let user: TestUser;

  beforeEach(() => {
    // A user with $50.00 and a bank account, and someone to pay.
    api.createSignedInUser({ balance: 5000 }).then((u) => {
      user = u;
      api.createBankAccount();
    });
    api.signOut();
  });

  context("UI-A11Y-01 · automated axe scan", () => {
    it(
      "UI-A11Y-01a · sign-in page has no serious or critical issues",
      { tags: ["@known-defect"] },
      () => {
        cy.visit("/signin");
        cy.getBySel("signin-submit").should("be.visible");
        scanPage("/signin");
      }
    );

    it(
      "UI-A11Y-01b · home feed has no serious or critical issues",
      { tags: ["@known-defect"] },
      () => {
        cy.loginSession(user);
        cy.visit("/");
        cy.getBySel("list-skeleton").should("not.exist");
        scanPage("/ (home feed)");
      }
    );

    it(
      "UI-A11Y-01c · new transaction page has no serious or critical issues",
      { tags: ["@known-defect"] },
      () => {
        cy.loginSession(user);
        cy.visit("/transaction/new");
        cy.getBySel("users-list").should("be.visible");
        scanPage("/transaction/new");
      }
    );
  });

  context("UI-A11Y-02 · keyboard-only paths", () => {
    // EXPECTED: sign in with the keyboard only. ACTUAL: works.
    it("UI-A11Y-02a · sign in using only the keyboard", { tags: ["@auth"] }, () => {
      cy.visit("/signin");
      tabTo("[data-test=signin-username]").type(user.username);
      tabTo("[data-test=signin-password]").type(user.password, { log: false });
      tabTo("[data-test=signin-submit]");
      activateFocused();
      cy.location("pathname").should("eq", "/");
      cy.getBySel("sidenav-username").should("contain", user.username);
    });

    // EXPECTED: from the home page, start a payment, pick the receiver, enter the
    // amount and note, and pay, all with the keyboard.
    // ACTUAL (2026-12-04): the people in the list can't be reached with Tab. Each one
    // is a plain <li> with a click handler (UserListItem.tsx), not a button or link,
    // so a keyboard user can't choose who to pay. DEF-17.
    it(
      "UI-A11Y-02b · make a payment using only the keyboard",
      { tags: ["@payments", "@known-defect"] },
      () => {
        const note = `Keyboard ${Date.now()}`;
        api.createUser().then((receiver) => {
          cy.loginSession(user);
          cy.visit("/");
          cy.getBySel("list-skeleton").should("not.exist");

          tabTo("[data-test=nav-top-new-transaction]");
          activateFocused();
          cy.location("pathname").should("eq", "/transaction/new");

          tabTo("[data-test=user-list-search-input]").type(receiver.username);
          tabTo(`[data-test=user-list-item-${receiver.id}]`);
          activateFocused();

          tabTo("[data-test=transaction-create-amount-input]").type("5");
          tabTo("[data-test=transaction-create-description-input]").type(note);
          tabTo("[data-test=transaction-create-submit-payment]");
          activateFocused();
          cy.contains(`Paid $5.00 for ${note}`).should("be.visible");
        });
      }
    );
  });
});
