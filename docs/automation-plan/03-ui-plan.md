# UI Automation Plan

**Status (2026-12-04):** the mandatory tests (★) are built: see the [UI tests README](../../cypress/tests/ui/README.md). The rest of §4 is next.
**Built second:** the UI suite comes after the API suite and reuses its data helpers.
**Scope:** every user flow in the [user flow map](../codebase-map/02-user-flows.md) **except** the items on the "kept out of the browser" list below.

★ = part of the [mandatory baseline](01-mandatory-baseline.md).

---

## 1. Scope

### Automated in the browser
Every flow in areas **A, B, C, D, F, G, H** of the flow map: 26 flows in all. A6 and H2 are the only exclusions there.

### Kept out of the browser, and where each is covered instead

| Kept out | Why | Covered in |
|---|---|---|
| **Notifications (E1, E2)** | Flaky in the UI, especially when they don't persist (your Q&A answer) | API-REST-N01–N04, API-E2E-02/03/06 |
| Balance arithmetic and validation edge cases | Faster and more reliable through the API | API-E2E-02–05, API-GQL-10 |
| Pagination limits | Same | API-REST-T01 |
| Search matching rules | Same | API-REST-U03 |
| **Mobile layout (H2)** and **cross-browser** | Out of scope for now (Q&A answer 3) | Manual exploratory pass |
| **Third-party sign-in (A6)** | Needs real provider accounts; Cypress docs say social login through the UI isn't for CI | Manual, once the company's provider is known |

The UI still makes **one light check** of a few of these where the screen itself matters. For example: scrolling loads more rows (C4), and search shows a matching person (D3). The rules behind them are tested in the API.

---

## 2. How the UI tests are built

| Topic | Approach |
|---|---|
| **Selectors** | `data-test` attributes only, via `cy.getBySel()` and `cy.getBySelLike()` (already in `cypress/support/commands.ts`). `cy.contains()` only where the text itself is what's being checked. The lint rule `cypress/require-data-selectors` enforces this. |
| **Waiting** | No `cy.wait(ms)`; the `cypress/no-unnecessary-waiting` lint rule fails the build on one. Wait on network aliases (`cy.wait('@gqlCreateBankAccountMutation')`) and on retrying assertions. |
| **Sign-in** | Through the UI **only** in the sign-in tests. Everywhere else, `cy.session()` caches the signed-in state. |
| **Session detail that matters** | This app keeps its signed-in state in **`localStorage["authState"]`** *and* a cookie. A cookie-only API login (`cy.loginByApi`) still lands on the sign-in page. The session setup therefore uses the existing `cy.loginByXstate` (it drives the app's own login), and `validate` checks `GET /checkAuth` returns 200. `cy.session` caches both the cookie and localStorage. |
| **Test data** | Each test creates its own users and bank accounts **through the API** before visiting the page (bonus ★: seed state through the API). Seeded users are used **read-only** (e.g. browsing the public feed). |
| **Independence** | No test relies on another. Each one passes alone (`it.only`) and in any order. Checked in CI with a shuffled-order run (see the infrastructure plan). |
| **Spec size** | Each spec file should take about **1–3 minutes**, so specs spread evenly across shards. |

---

## 3. Mandatory tests ★

### 3.1 Core journey and sign-in

| ID | Test | Steps | Verify "where the app shows it" | Tags |
|---|---|---|---|---|
| **UI-CORE-01** ★ | **Main path: sign in → add bank account → pay someone** | **API setup:** create user A (balance $100, no bank account) and user B. **UI:** sign in as A on `/signin` → the setup dialog opens (A has no bank account) → **Next** → fill bank name / routing / account → **Save** → **Done** → **$ New** → search for B → pick B → amount `25`, note → **Pay** → see "Paid $25.00 for …" → **Return To Transactions** | (1) The **"Mine"** feed shows the A→B row with **−$25.00**. (2) The **transaction detail** page shows the sender, receiver, amount and note. (3) The **drawer balance** shows **$75.00**. (4) `cy.wait('@gqlCreateBankAccountMutation')` and `@createTransaction` both returned 200. | `@ui @critical @smoke @e2e` |
| **UI-AUTH-01** ★ | **Failed sign-in** | Wrong password for a real user → **Sign In** | `signin-error` shows "Username or password is invalid"; still on `/signin`; **no session** (`GET /checkAuth` returns 401 via `cy.request`) | `@ui @auth @smoke @edge` |
| UI-AUTH-02 ★ | **Session reuse** | Two tests for the same user use `cy.session(['user', username], …)` | The second test's command log shows the session **"restored"**, not "created". Validation re-runs sign-in if the session goes stale. | `@ui @auth` |

### 3.2 GraphQL network control (`cy.intercept` on `POST /graphql`)

One `beforeEach` intercept tells the three operations apart by `req.body.operationName`. The app already sends `ListBankAccount`, `CreateBankAccount` and `DeleteBankAccount`, so they get the aliases `@gqlListBankAccountQuery`, `@gqlCreateBankAccountMutation` and `@gqlDeleteBankAccountMutation`.

| ID | Test | What the UI **should** do | What we expect today | Tags |
|---|---|---|---|---|
| **UI-GQL-01** ★ | **Alias by operation name and check what the UI sent.** Add a bank account through `/bankaccounts/new`. | `@gqlCreateBankAccountMutation` request body has `operationName: "CreateBankAccount"`, the `mutation CreateBankAccount` document, and `variables` **exactly equal** to the typed values. The list then refreshes (`@gqlListBankAccountQuery` fires again) and shows the new account. | Should pass | `@ui @graphql @regression` |
| **UI-GQL-02** ★ | **Forced GraphQL error:** HTTP **200** with `{ "errors": [{ "message": "…" }], "data": null }`, on (a) `ListBankAccount` when opening `/bankaccounts`, (b) `CreateBankAccount` on Save | (a) A visible error message (e.g. "Couldn't load bank accounts") with a retry, and **not** the "Get started" setup dialog. (b) An error message, and the form keeps the typed values; no "saved" state. | **Confirmed:** (a) the page says "No Bank Accounts" (no setup dialog); (b) goes back to the list as if it saved. Built as UI-GQL-02a and 02b. | `@ui @graphql @edge @known-defect` (DEF-10) |
| **UI-GQL-03** ★ | **Forced network failure:** `forceNetworkError: true` on `ListBankAccount` | A visible "can't reach the server" message with a retry; the page doesn't break | **Confirmed:** no error; the page says "No Bank Accounts" | `@ui @graphql @edge @known-defect` (DEF-10) |

Each of these tests also records **what actually happened** (a screenshot plus a log note), so the defect report has evidence.

### 3.3 Cross-layer checks

| ID | Test | Tags |
|---|---|---|
| **UI-XL-01** ★ | **Create in the UI → verify through GraphQL:** add a bank account in the UI, then `cy.request` `listBankAccount` **with the same session cookie** and find the account with the exact typed values, `isDeleted: false` | `@ui @api @crosslayer @regression` |
| UI-XL-02 | **Create through the API → verify in the UI:** `createBankAccount` via `cy.request` → visit `/bankaccounts` → the account is listed | `@ui @crosslayer` |
| UI-XL-03 | **Delete through the API → UI shows "(Deleted)"** with no delete button | `@ui @crosslayer` |
| UI-XL-04 | **Pay in the UI → verify through the API:** after the payment, `GET /transactions` and `GET /checkAuth` show the transaction and the new balance | `@ui @api @crosslayer @payments` |

### 3.4 Stable, independent tests
Applies to every test in this plan. How it's enforced is in the [infrastructure plan §5](04-infrastructure.md#5-test-data-strategy) and §8 (lint rules, shuffled-order run, `it.only` independence check). The README will explain how data is controlled and reset.

### 3.5 Bonus items (all committed)

| ID | Test | Notes | Tags |
|---|---|---|---|
| **UI-A11Y-01** | **Automated accessibility scan** (axe) on `/signin`, the home feed and `/transaction/new` | Uses `cypress-axe` + `axe-core` (installed). Fails on *serious* and *critical* issues; lists the rest. A free alternative to paid Cypress Accessibility. Built as 01a–c, one per page; all three find issues (DEF-16). | `@ui @a11y @known-defect` |
| **UI-A11Y-02** | **Keyboard-only path:** sign in, then make a payment, using only Tab / Shift+Tab / Enter / typing | Uses `cy.press(Cypress.Keyboard.Keys.TAB)` (confirmed in Cypress 16.1.1). Checks that every step can be reached without a mouse. Built as 02a (sign-in, passes) and 02b (payment: people in the list can't be reached, DEF-17). In Electron, `cy.press(Enter)` doesn't activate controls, so buttons get Space and links get the click Enter fires. | `@ui @a11y` |
| Helpers | **Custom commands and a helper layer** | See §5 below, including where we stop abstracting | – |
| Seeding | **Seed state through the API** | Every test in §4 starts from API-created data | – |

---

## 4. Full UI coverage by area

`Data` says what each test sets up through the API first. All tests are tagged `@ui @local` plus the tags shown.

### A · Account and access
| ID | Flow | Test | Data | Tags |
|---|---|---|---|---|
| UI-A1-01 | A1 | Sign up through the form → land on `/signin` → sign in with the new account | none (unique username) | `@auth @smoke` |
| UI-A1-02 | A1/A3 | Sign-up form messages: each required field, password under 4 characters, confirm-password mismatch; button disabled until valid | none | `@auth @edge` |
| UI-A2-01 | A2 | Sign in → lands on `/` (Everyone feed) | user | `@auth @smoke` |
| UI-A2-02 | A2 | **Remember me**: the session cookie gets an expiry of about 30 days; without it, a session-only cookie | user | `@auth` |
| UI-A3-01 ★ | A3 | = UI-AUTH-01 (wrong password) | user | `@auth @edge` |
| UI-A3-02 | A3 | Sign-in form messages: empty username, password under 4 characters | none | `@auth @edge` |
| UI-A4-01 | A4 | Log out from the drawer → `/signin`; going back to a private page redirects to sign-in | user | `@auth @smoke` |
| UI-A4-02 | A4/B1 | Log out from inside the setup dialog | user (no bank) | `@auth` |
| UI-A5-01 | A5 | Signed out: each private route (`/`, `/personal`, `/bankaccounts`, `/user/settings`, `/transaction/new`, …) redirects to `/signin` | none | `@auth @security` |
| UI-A5-02 | A5 | Refreshing a page keeps you signed in; signed in and visiting `/signin` → `/` | user | `@auth` |

### B · First-time setup
| ID | Flow | Test | Data | Tags |
|---|---|---|---|---|
| UI-B1-01 ★ | B1 | Full dialog: step titles, Next, create bank account, Finished, Done (inside UI-CORE-01; also standalone) | user, no bank | `@onboarding @smoke` |
| UI-B1-02 | B1 | The dialog **doesn't** appear for a user who already has a bank account | user + bank | `@onboarding` |
| UI-B1-03 | B1/F3 | Deleting your last bank account **reopens** the dialog | user + bank | `@onboarding @edge` |

### C · Home feeds
| ID | Flow | Test | Data | Tags |
|---|---|---|---|---|
| UI-C1-01 | C1 | "Everyone" tab loads rows with sender, receiver, amount, like and comment counts | seeded (read-only) | `@feeds @smoke` |
| UI-C2-01 | C2 | "Friends" tab shows only friends' transactions (pairs with API contacts setup) | users + contact + payment | `@feeds` |
| UI-C3-01 | C3 | "Mine" tab shows the user's own payment created through the API | users + payment | `@feeds` |
| UI-C4-01 | C4 | Scrolling to the bottom loads page 2 (asserts the `page=2` request and more rows) | seeded | `@feeds` |
| UI-C5-01 | C5 | **Date range** filter: pick a range → the request carries `dateRangeStart` / `dateRangeEnd`; rows are inside the range; **clear** resets | users + payments on known dates | `@feeds @filters` |
| UI-C5-02 | C5 | **Amount range** filter: move the slider → `amountMin` / `amountMax` sent; rows inside the range; clear resets | users + payments of known amounts | `@feeds @filters` |
| UI-C6-01 | C6 | Empty feed (stubbed empty response) → empty message + **Create A Transaction** → `/transaction/new` | stub | `@feeds @edge` |
| UI-C6-02 | C | Feed fails to load (stubbed 500) → what the user sees (expected: an error message) | stub | `@feeds @edge @known-defect` (DEF-10) |
| UI-C7-01 | C→D | Clicking a feed row opens `/transaction/:id` | users + payment | `@feeds` |

### D · Transactions
| ID | Flow | Test | Data | Tags |
|---|---|---|---|---|
| UI-D1-01 ★ | D1 | Pay (inside UI-CORE-01) | A with balance, B | `@payments @critical` |
| UI-D2-01 | D2 | Request money → "Requested $X for …"; shows in "Mine" as pending | A, B | `@payments @smoke` |
| UI-D2-02 | D1/D2 | Form behavior: Pay and Request disabled until amount and note are filled; required messages shown | A, B | `@payments @edge` |
| UI-D3-01 | D3 | Search by name finds the person (one light check; matching rules are in the API) | A, B | `@payments` |
| UI-D4-01 | D4 | After creating: **Create Another Transaction** resets to step 1; **Return To Transactions** goes to `/` | A, B | `@payments` |
| UI-D5-01 | D5 | **Accept** a request (B's request to A created through the API): buttons disappear, the drawer balance changes | A, B, request | `@payments @critical` |
| UI-D6-01 | D6 | **Reject** a request: buttons disappear and **the drawer balance does not change** | A, B, request | `@payments @critical @known-defect` (DEF-01) |
| UI-D5-02 | D5/D6 | Accept and Reject are **not shown** to the requester or on completed transactions | A, B, request | `@payments @edge` |
| UI-D7-01 | D7 | Like: count +1, button disabled after liking | A, B, payment | `@social` |
| UI-D8-01 | D8 | Comment + Enter → appears in the comment list; comment count goes up | A, B, payment | `@social` |

### F · Bank accounts
| ID | Flow | Test | Data | Tags |
|---|---|---|---|---|
| UI-F1-01 | F1 | List shows the user's accounts | user + 2 banks | `@bankaccounts @smoke` |
| UI-F2-01 ★ | F2 | Add an account (= UI-GQL-01 / UI-XL-01) | user + bank | `@bankaccounts` |
| UI-F2-02 | F2 | Form messages: bank name under 5 characters, routing number not 9 digits, account number outside 9–12 digits; Save disabled | user + bank | `@bankaccounts @edge` |
| UI-F3-01 | F3 | Delete → "(Deleted)" label, delete button gone | user + 2 banks | `@bankaccounts` |

### G · Profile settings
| ID | Flow | Test | Data | Tags |
|---|---|---|---|---|
| UI-G1-01 | G1 | Edit first name, last name, email and phone → Save → the drawer shows the new name | user | `@profile @smoke` |
| UI-G1-02 | G1 | Form messages: required fields, invalid email, invalid phone | user | `@profile @edge` |
| UI-G1-03 | G1 | Default privacy = Private → a new payment doesn't appear in another user's Everyone feed | users | `@profile @privacy` |
| UI-G1-04 | G1 | Save fails (stubbed 500) → expected: error message, **still signed in** | user | `@profile @edge @known-defect` (DEF-12) |

### H · Navigation and layout (desktop)
| ID | Flow | Test | Data | Tags |
|---|---|---|---|---|
| UI-H1-01 | H1 | Drawer: name, @username and **balance match the API**; each link goes to the right page | user | `@navigation @smoke` |
| UI-H1-02 | H1 | Top bar: logo → `/`; **$ New** → `/transaction/new`; drawer toggle opens and closes | user | `@navigation` |

**Total:** 51 distinct UI tests. A few rows above are the same test listed in two places: UI-A3-01 = UI-AUTH-01, UI-D1-01 is inside UI-CORE-01, and UI-F2-01 = UI-GQL-01 / UI-XL-01.

Mandatory (★): UI-CORE-01, UI-AUTH-01, UI-AUTH-02, UI-GQL-01, UI-GQL-02, UI-GQL-03, UI-XL-01, UI-A11Y-01 and UI-A11Y-02.

---

## 5. Helper layer and where we stop abstracting

**We build:**

| Layer | Contents | Lives in |
|---|---|---|
| **API client** | `api.gql(operation, variables)`, `api.login(user)`, `api.createUser({ balance })`, `api.createBankAccount(user)`, `api.pay(from, to, amount)`, `api.request(from, to, amount)` | `cypress/support/api/` |
| **Data factories** | `buildUser()` and `buildBankAccount()` with unique, readable values (e.g. `qa_<runId>_<n>`) | `cypress/support/factories/` |
| **UI commands** | `cy.getBySel`, `cy.getBySelLike` (existing), `cy.loginSession(user)` (`cy.session` + XState login + validate), `cy.aliasGraphQL()` (the operation-name intercept) | `cypress/support/commands.ts` |
| **GraphQL operations** | The three operation documents as constants, shared by the API and UI tests | `cypress/support/graphql/operations.ts` |

**Where we stop:**
- **No page objects for every page.** `data-test` selectors already read clearly; wrapping them adds a layer to maintain.
- **No commands that hide assertions.** "Do the whole payment and check it" stays in the spec, so a failure shows *what* was being checked.
- **Abstract on the third repetition**, not the first.
- **Helpers set up state; specs make assertions.** A helper may wait for its own request to finish, but it doesn't check business results.
- **One level deep.** A helper doesn't call another helper that calls a third. If it needs to, the spec spells out the steps.
