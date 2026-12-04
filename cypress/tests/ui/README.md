# UI Tests

Cypress tests that drive the Real World App in a browser. They use the same runner, config, tags and environment settings as the [API tests](../api/README.md), and they build their test data through the API.

**Built so far:** every **mandatory** UI test (Part 3 of the [mandatory baseline](../../../docs/automation-plan/01-mandatory-baseline.md)), bonus items included. The rest of the [UI plan](../../../docs/automation-plan/03-ui-plan.md) follows (sign-up, feeds and filters, requests, likes and comments, profile, navigation).

---

## 1. Running them

**Before you start:** the app must be running (`yarn dev`: the web app is on `http://localhost:3000`, the API on `:3001`).

| What                                   | Command                                           |
| -------------------------------------- | ------------------------------------------------- |
| Every UI test that should pass         | `yarn test:ui`                                    |
| One set, by tag                        | `TAGS=@crosslayer yarn test:ui`                   |
| Include the tests that prove open bugs | `INCLUDE_KNOWN_DEFECTS=true yarn test:ui`         |
| Watch them run                         | `yarn cypress:open`, then pick a spec under `ui/` |
| Everything, API and UI                 | `yarn cypress:run`                                |

Tags work exactly as in the [API README](../api/README.md#1-running-them). The environment tag (`@local`) is added for you, and `@known-defect` tests are left out unless you ask for them.

**What a normal run looks like:** every test passes, and the known-defect tests show as _pending_. With `INCLUDE_KNOWN_DEFECTS=true`, those tests **fail**, which shows each bug is still there.

**Timing (local, 2026-12-04, one machine):** 16 tests. A normal run is 9 passing and 7 pending, in about 1 minute of test time (about 1.5 minutes including Cypress start-up).

---

## 2. Where things are

| Path                                   | Tests                                                                                                                                         |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/core-journey.spec.ts`            | **UI-CORE-01**: sign in → add a bank account → pay someone → check the Mine feed, transaction detail and drawer balance                       |
| `auth/sign-in.spec.ts`                 | **UI-AUTH-01** (wrong password) and **UI-AUTH-02** (`cy.session` reuse and re-creation)                                                       |
| `bankaccounts/graphql-network.spec.ts` | **UI-GQL-01** (alias by operation name, check what was sent), **UI-GQL-02a/b** (forced GraphQL error), **UI-GQL-03** (forced network failure) |
| `crosslayer/cross-layer.spec.ts`       | **UI-XL-01** (UI → GraphQL), **UI-XL-02** (GraphQL → UI), **UI-XL-03** (GraphQL delete → UI), **UI-XL-04** (UI payment → REST)                |
| `a11y/accessibility.spec.ts`           | **UI-A11Y-01a–c** (axe scans) and **UI-A11Y-02a/b** (keyboard-only sign-in and payment)                                                       |
| `../../support/ui.ts`                  | UI commands: `cy.loginSession`, `cy.aliasGraphQL`, `cy.getByRole`                                                                             |
| `../../support/commands.ts`            | The app's existing commands, including `cy.getBySel` / `cy.getBySelLike`                                                                      |
| `../../support/api/`                   | The API client and data builders, shared with the API tests                                                                                   |

---

## 3. How the tests are kept stable

| Rule                                                                                                                                                  | How it's enforced                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Locators** are `data-test` attributes (`cy.getBySel`) or roles (`cy.getByRole`). `cy.contains` is used only when the text itself is what's checked. | Lint: `cypress/require-data-selectors` (fails on CSS classes or tag names)                                         |
| **No fixed waits.** Tests wait on network aliases (`cy.wait("@gqlCreateBankAccountMutation")`) and on retrying assertions.                            | Lint: `cypress/no-unnecessary-waiting` (fails on `cy.wait(500)`)                                                   |
| **No focused tests** committed                                                                                                                        | Lint: `it.only`, `describe.only` and `context.only` are errors                                                     |
| **Sign-in through the form only in the sign-in tests.** Everywhere else, `cy.loginSession(user)` uses `cy.session`.                                   | Code review                                                                                                        |
| **Each test makes its own data** and runs on its own, in any order                                                                                    | §4 below. Checked by running each test alone (2026-12-04). A shuffled-order run is planned for the nightly CI job. |

Run the lint with `yarn lint` (or `npx eslint cypress/tests`).

**Scrolling:** `cypress.config.ts` sets `scrollBehavior: "center"`. The app has a fixed top bar, and Cypress's default (scroll to the top) hides elements under it.

---

## 4. Test data: how it's controlled and reset

- **Every test seeds its own state through the API before it opens a page.** This is the baseline's bonus "seed state through the API" item, and it's what keeps the UI tests fast.
  - Fresh throwaway users (`qa_<runId>_<n>`) come from `POST /users`.
  - Bank accounts come from the GraphQL `createBankAccount` mutation.
  - Balances are set at sign-up (in cents: `balance: 10000` is $100.00).
- **A test sets up exactly what its screen needs.** For example:
  - The core journey's user has **no** bank account, so the first-time setup dialog opens.
  - Every other user gets one through the API, so the dialog stays closed.
- **Seeded users are never changed.** The tests don't sign in as them or edit them.
- **Signing in:** `cy.loginSession(user)` drives the app's own login once per user and caches the result with `cy.session`. The app keeps its signed-in state in both a cookie and `localStorage["authState"]`, and `cy.session` saves both. `validate` calls `GET /checkAuth` and signs in again if the server no longer accepts the session.
- **No cleanup, by design.** Delete is a soft delete and users can't be deleted, but every record belongs to a throwaway user nobody else uses. Leftovers can't affect later runs.
- **Resetting the local database** (it's the JSON file `data/database.json`, tracked in git):
  - `git checkout data/database.json` restores the committed copy.
  - `yarn db:seed:dev` restores the seed file.
  - Restart the API after either one, because it keeps the data in memory.
  - The tests never call `POST /testData/seed`, which would wipe data out from under other runs.
- **Giving users money** relies on sign-up accepting a balance, which is a bug (DEF-05). That's kept in **one** helper (`api.createUser`), so only that helper changes when the bug is fixed.

---

## 5. Helper layer, and where we stop

**We have:**

| Helper                  | What it does                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cy.loginSession(user)` | `cy.session` + the app's login + a validate step                                                                                                                    |
| `cy.aliasGraphQL()`     | One intercept on `POST /graphql` that names each request by operation: `@gqlListBankAccountQuery`, `@gqlCreateBankAccountMutation`, `@gqlDeleteBankAccountMutation` |
| `cy.getByRole(role)`    | The role-based locator                                                                                                                                              |
| `api.*`                 | Users, sign-in, bank accounts, raw REST and GraphQL calls (shared with the API tests)                                                                               |

**Where we stop:**

- **No page objects.** `data-test` selectors already read clearly.
- **Helpers set up state; specs assert.** A helper never checks a business result, so a failure points at the spec line that cared.
- **Abstract on the third repetition.** For example, the bank form is typed out in each spec that uses it, and the keyboard helpers (`tabTo`, `activateFocused`) live in the one spec that needs them.
- **One level deep.** A helper doesn't call a helper that calls a helper.

---

## 6. Open bugs these tests prove

| Test          | Bug       | What happens                                                                                                                                                               |
| ------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI-GQL-02a    | DEF-10 🟠 | When loading bank accounts fails, the page says **"No Bank Accounts"**, although the user has one. No error is shown.                                                      |
| UI-GQL-02b    | DEF-10 🟠 | When saving a bank account fails, the page goes back to the list as if it saved. No error is shown, and the typed values are lost.                                         |
| UI-GQL-03     | DEF-10 🟠 | A network failure also shows "No Bank Accounts", with no error                                                                                                             |
| UI-A11Y-01a–c | DEF-16 🟠 | axe finds serious or critical issues on sign-in, the home feed and the new-payment page: images without alt text, unlabeled links, broken list markup, low colour contrast |
| UI-A11Y-02b   | DEF-17 🟠 | Keyboard users can't choose who to pay: the people in the list can't be reached with Tab                                                                                   |

The run also found **CON-10**: the page sends an undeclared `userId` variable with `CreateBankAccount`, and the server ignores it. UI-GQL-01 checks it's sent exactly like that.

Screenshots of what actually happened are saved as `cypress/screenshots/**/UI-GQL-0x actual.png` when those tests run.

---

## 7. Keyboard testing note

`cy.press` sends real key presses. Tab moves focus correctly, and the tests use it to prove each control can be reached.

To _activate_ a control, the tests press **Space** on buttons, which is a real key. Cypress's Electron browser doesn't turn `cy.press(Enter)` into a click: we tested this on 2026-12-04 with Cypress 16.1.1. So on links, the tests fire the click that Enter produces in a real browser.

Running these in Chrome (`--browser chrome`) would let Enter be checked directly. Chrome runs currently fail to start in this setup ("\* is not a valid URL"), so that's left for the Docker/CI work.
