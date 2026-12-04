# Defects and Concerns

A running list of problems found in the Cypress Real World App. Each one gets a test that proves it; see the [automation plan](../automation-plan/README.md).

**Last updated:** 2026-12-04

### How to read this

| Column | Meaning |
|---|---|
| **ID** | `DEF-##` is a defect (the app does something wrong). `CON-##` is a concern (a risk or design question, not clearly a bug). |
| **Severity** | 🔴 High: money, security or data exposure · 🟠 Medium: wrong behavior with a workaround · 🟡 Low: minor or cosmetic |
| **Evidence** | **Live**: seen in the running app (local, 2026-12-04, read-only requests) · **Code**: read in the source, not yet run · **Predicted**: expected from the code, needs a test to confirm |
| **Test** | The planned test that will prove it (IDs from the API and UI plans) |
| **Status** | Open · Confirmed by test · Fixed · Won't fix |

Tests for open defects assert the **correct** behavior and carry the tag `@known-defect`. They're kept out of blocking runs until the defect is fixed, then the tag comes off.

---

## Summary

| ID | Title | Severity | Evidence | Test | Status |
|---|---|---|---|---|---|
| DEF-01 | Rejecting a money request still moves the money | 🔴 | Code | API-E2E-04, UI-D6 | Open |
| DEF-02 | Any signed-in user can read every user's password hash, email, phone and balance | 🔴 | Live | API-SEC-01 | Confirmed by test |
| DEF-03 | Any signed-in user can delete another user's bank account | 🔴 | Live | API-GQL-12 | Confirmed by test |
| DEF-04 | Any signed-in user can edit another user's profile, balance or password | 🔴 | Code | API-SEC-03 | Open |
| DEF-05 | Sign-up accepts a starting balance chosen by the user | 🔴 | Code | API-SEC-04 | Open |
| DEF-06 | Any signed-in user can open any transaction by ID, including private ones | 🔴 | Code | API-SEC-05 | Open |
| DEF-07 | GraphQL with no session returns an internal error instead of "not signed in" | 🟠 | Live | API-GQL-07b, API-SEC-11b | Confirmed by test |
| DEF-08 | The server accepts any bank account / routing number format | 🟠 | Live | API-GQL-10b | Confirmed by test |
| DEF-09 | Paying more than your balance silently withdraws from your bank | 🟠 | Code | API-E2E-05 | Open |
| DEF-10 | The UI shows no error message when GraphQL or the network fails | 🟠 | Live | UI-GQL-02a/b, UI-GQL-03 | Confirmed by test |
| DEF-11 | Deleting a bank account that doesn't exist still returns `true` | 🟡 | Live | API-GQL-13 | Confirmed by test |
| DEF-12 | A failed profile save signs the user out | 🟡 | Code | UI-G1-04 | Open |
| DEF-13 | Like and comment notifications always go to both people | 🟡 | Code | API-REST-L03 | Open |
| DEF-14 | New records' timestamps are epoch milliseconds; seeded records use ISO-8601 | 🟡 | Live | API-GQL-16 | Confirmed by test |
| DEF-15 | Invalid JSON gets an HTML error page with a full stack trace and server file paths | 🟠 | Live | API-SEC-11c | Confirmed by test |
| DEF-16 | Serious and critical accessibility issues on sign-in, home feed and new payment pages | 🟠 | Live | UI-A11Y-01a–c | Confirmed by test |
| DEF-17 | Keyboard users can't choose who to pay | 🟠 | Live | UI-A11Y-02b | Confirmed by test |
| CON-01 | GraphQL schema browsing, "Did you mean…?" hints and the Playground are all on | 🟠 | Live | API-SEC-08 | Open (allowed locally; test enforces it per environment) |
| CON-02 | No limits on query size: 50 copies of one query in a single request accepted | 🟠 | Live | API-SEC-09b | Confirmed by test |
| CON-03 | Full bank account and routing numbers returned unmasked | 🟠 | Live | API-GQL-03 | Open |
| CON-04 | The test-data endpoint (`/testData`) needs no sign-in | 🔴 if deployed | Live | API-SEC-10 | Open (allowed locally; test enforces it per environment) |
| CON-05 | The frontend's API address is hard-coded to `http://localhost:<port>` | 🟠 | Code | n/a (infrastructure) | Open |
| CON-06 | Session secret is hard-coded in source | 🟠 | Code | n/a (review) | Open |
| CON-07 | Usernames may not be unique | 🟡 | Predicted | API-REST-U06 | Open |
| CON-08 | `cypress.config.ts` still points at Cypress's own Cloud project (`projectId: "7s5okt"`) | 🟡 | Code | n/a (setup) | Open |
| CON-09 | No way in the UI to add or remove friends | 🟡 | Code | n/a (product question) | Open |
| CON-10 | The UI sends an undeclared `userId` variable with `CreateBankAccount` | 🟡 | Live | UI-GQL-01 | Open |

---

## Details

### DEF-01 · Rejecting a money request still moves the money 🔴
- **Where:** `updateTransactionById` in `backend/database.ts`.
- **What happens:** when someone answers a request, the code checks only that the transaction *is a request*. It never checks whether the answer was "accepted" or "rejected". On **reject**, the asked person is still debited, the requester credited, and the transaction marked complete.
- **Expected:** reject → no money moves; the status shows it was declined.
- **How to see it:** user A requests $10 from B → B rejects → B's balance has dropped by $10.

### DEF-02 · Every user's password hash and personal data are exposed 🔴
- **Where:** `GET /users`, `GET /users/search`, `POST /login`, `GET /checkAuth`, `GET /users/:userId`, and the sign-up response from `POST /users`.
- **Live evidence:** signed in as a seeded user, `GET /users` returned for **every other user**: `password` (a bcrypt hash starting `$2a$10$`), `email`, `phoneNumber`, `balance`.
- **Expected:** other users' records show only what the "pick someone to pay" list needs (name, username, avatar). Password hashes never leave the server.
- **Confirmed by test (2026-12-04):** API-SEC-01. All six endpoints above return `password`, and the list and search return it for every user. `GET /users/profile/:username` is clean.

### DEF-03 · Deleting another user's bank account 🔴
- **Where:** `deleteBankAccount` in `backend/graphql/resolvers/Mutation.ts`.
- **What happens:** it deletes whatever ID it's given; there's no check that the account belongs to the caller.
- **Expected:** an error such as "not found" or "forbidden", and the account untouched.
- **Confirmed by test (2026-12-04):** API-GQL-12. Bob's delete of Alice's account returned `true`, and Alice's list then showed it with `isDeleted: true`.

### DEF-04 · Editing another user's profile, balance or password 🔴
- **Where:** `PATCH /users/:userId` (`backend/user-routes.ts`) and `updateUserById`.
- **What happens:**
  - Unlike `GET /users/:userId`, the update has **no "is this you?" check**.
  - The validator allows `balance` and `password`.
  - `updateUserById` saves a password **without hashing it**, so the account can no longer sign in.
- **Expected:** 401/403 for someone else's ID; `balance` not editable; passwords hashed or changed through a separate flow.

### DEF-05 · Choosing your own starting balance at sign-up 🔴
- **Where:** `POST /users` → `createUser` uses `Number(userDetails.balance) || 0`.
- **What happens:** anyone can sign up with any balance and then pay real users.
- **Expected:** new accounts always start at 0.
- **Note for testing:** we'll use this locally to give test users money. It sits behind one helper (`api.createUser`) so it can be swapped out when this is fixed. See the infrastructure plan.

### DEF-06 · Opening any transaction by ID 🔴
- **Where:** `GET /transactions/:transactionId` → `getTransactionByIdForApi`; no owner or privacy check.
- **Expected:** a private transaction can be opened only by its sender or receiver.

### DEF-07 · GraphQL with no session returns an internal error 🟠
- **Live evidence:** `ListBankAccount` with no cookie returned HTTP **200**, `data.listBankAccount: null`, and the message `TypeError: Cannot read properties of undefined (reading 'id')`.
- **Expected:**
  - Rejected *before* running, with a clear "not signed in" error, e.g. `extensions.code: "UNAUTHENTICATED"`.
  - No internal error text in the response.
- **Confirmed by test (2026-12-04):** API-GQL-07b. API-GQL-07a, which checks only that no data leaks and nothing is created, passes.

### DEF-08 · No server-side check on bank account details 🟠
- **Where:** `createBankAccount` (GraphQL) and the REST `isBankAccountValidator`. Both check only that the values are strings.
- **What happens:** only the browser form enforces "9-digit routing number, 9–12 digit account number, bank name of 5+ characters". Anyone calling the API directly can save `"x"`.
- **Confirmed by test (2026-12-04):** API-GQL-10b. `createBankAccount` with `bankName: ""`, `accountNumber: "x"`, `routingNumber: "1"` succeeded.

### DEF-09 · Overspending silently withdraws from the bank 🟠
- **Where:** `debitPayAppBalance`.
- **What happens:** paying more than your balance creates a bank-transfer withdrawal for the difference and sets your balance to 0, with no warning or confirmation in the UI.
- **Status:** a product question as much as a defect; needs a product decision.

### DEF-10 · The UI swallows errors 🟠
- **Where:** `dataMachine.ts` and `bankAccountsMachine.ts`.
- **What happens:**
  - A failed request moves the machine to a "failure" state that shows nothing on screen.
  - A GraphQL error that arrives with HTTP 200 is treated as **success**.
    - On the list call, the data comes back `null`, so the UI acts as if you have no bank accounts.
    - On create and delete, the error is ignored.
- **Expected:** a visible error message and a way to retry.
- **Confirmed by test (2026-12-04).** No error message in any of these cases:
  - **UI-GQL-02a:** a GraphQL error on the bank account list makes `/bankaccounts` say **"No Bank Accounts"** for a user who has one. The setup dialog did **not** open there; the earlier prediction was wrong.
  - **UI-GQL-02b:** a GraphQL error on save sends the user back to the list as if it saved, and the typed values are lost.
  - **UI-GQL-03:** a network failure on the list also shows "No Bank Accounts". The rest of the page keeps working.

### DEF-11 · Deleting a non-existent bank account returns `true` 🟡
- **Where:** `deleteBankAccount` always returns `true`.
- **Confirmed by test (2026-12-04):** API-GQL-13. Deleting `doesNotExist123` returned `{"data":{"deleteBankAccount":true}}`.

### DEF-12 · A failed profile save signs the user out 🟡
- **Where:** `authMachine` `updating` → on error → `unauthorized`.

### DEF-13 · Notification condition is always true 🟡
- **Where:** `createLikes` and `createComments`.
- **What happens:** `userId !== senderId || userId !== receiverId` is always true, so both people are always notified, including the person who liked or commented on their own transaction.

### DEF-14 · Two timestamp formats 🟡
- **Where:** the create helpers in `backend/database.ts` store a JavaScript `Date` object (`createdAt: new Date()`), while the seed data stores ISO strings. GraphQL's `String` type turns a `Date` into its numeric value, so it comes out as epoch milliseconds. (REST JSON would turn the same `Date` into ISO, so the API-REST suite should check this too.)
- **What happens:** a bank account created through the API returns `createdAt: "1796407682535"` (epoch milliseconds as a string). Seeded accounts return `2020-05-21T11:02:22.857Z`. Both are valid for the schema's `String` type, but a client has to handle both.
- **Expected:** one format for every record, ISO-8601 UTC, to match the seed data.
- **Confirmed by test (2026-12-04):** API-GQL-16.

### DEF-15 · Stack traces in error responses 🟠
- **Where:** `backend/app.ts` has no error-handling middleware, so Express's default handler answers.
- **What happens:** a request body that isn't valid JSON, sent to `POST /login` or `POST /graphql`, gets HTTP 400 with an **HTML** page. The page contains the full `SyntaxError` stack trace and absolute server file paths (`…/node_modules/body-parser/lib/types/json.js`).
- **Why it shows:** Express prints stack traces whenever `NODE_ENV` isn't `production`, and the app's own scripts run it as `development` or `test`. Production mode would hide the stack but would still answer a JSON API with an HTML page.
- **Expected:** a short JSON error such as `{"error":"Invalid JSON"}`, with details logged on the server only.
- **Confirmed by test (2026-12-04):** API-SEC-11c. Found while writing API-SEC-11.

### DEF-16 · Accessibility issues found by axe 🟠
- **Where:** app-wide components (feed list items, avatars, nav links, the sign-in page's link).
- **What happens** (axe-core, serious and critical only):

  | Page | Issues |
  |---|---|
  | `/signin` | `link-name` (1): a link with no text |
  | `/` (home feed) | `image-alt` 🔴 (20), `aria-required-children` 🔴 (2), `color-contrast` (3), `link-name` (2), `list` (2), `listitem` (10) |
  | `/transaction/new` | `image-alt` 🔴 (5), `link-name` (2), `list` (2) |

  🔴 = critical. Minor and moderate issues (empty heading, heading order, landmarks) are logged on every run but don't fail.
- **Expected:** no serious or critical issues on the main pages.
- **Confirmed by test (2026-12-04):** UI-A11Y-01a–c. Each run prints the full list in the terminal.

### DEF-17 · Keyboard users can't choose who to pay 🟠
- **Where:** `src/components/UserListItem.tsx`. Each person is a plain `<li>` with an `onClick`, not a button or link, so it can't get keyboard focus.
- **What happens:** with Tab you can reach "$ New" and the search box, but never a person in the list. A keyboard-only user can't make a payment or a request.
- **Expected:** each person is focusable and can be chosen with Enter or Space.
- **Confirmed by test (2026-12-04):** UI-A11Y-02b. Keyboard-only sign-in works (UI-A11Y-02a passes).

### CON-01 · GraphQL exposure settings 🟠
- **Live evidence:**
  - Schema browsing (introspection) works with **no session**.
  - Misspelled fields get "Did you mean `listBankAccount`?" hints.
  - `GET /graphql` serves the GraphQL Playground page to anyone.
- **Assessment:** fine for local development. Must be **off in production**; graphql.org and OWASP both recommend it.
- **Side effect:** because the Playground answers every `GET /graphql`, GraphQL queries over GET never run (POST only).

### CON-02 · No query limits 🟠
- **Live evidence:** one request with 50 aliased copies of `listBankAccount` was accepted (HTTP 200).
- **Risk:** without depth, alias or cost limits, one request can do a lot of work.
- **Confirmed by test (2026-12-04):** API-SEC-09b (100 aliases accepted; 500 also accepted in a manual check). Batching is refused (API-SEC-09a passes). The schema has no nested types, so query depth matters only for introspection.

### CON-03 · Unmasked account numbers 🟠
- **Live evidence:** `listBankAccount` returns the full `accountNumber` and `routingNumber`.
- **Typical practice:** show only the last 4 digits.

### CON-04 · `/testData` is open 🔴 if deployed
- **Live evidence:** `GET /testData/users` returned 200 with no sign-in, and `POST /testData/seed` resets the whole database.
- **Mitigation:** both are switched on only in `development` and `test` mode. Each environment's smoke run will check that they return 404.

### CON-05 · The API address is hard-coded 🟠
- **Where:** every state machine calls `http://localhost:${VITE_BACKEND_PORT}`, and the backend's allowed origin (CORS) is fixed to `http://localhost:${PORT}`.
- **Impact on testing:** the app can't be pointed at dev/test/uat/prod servers without a code change. The browser must also reach the API at `localhost`, which shapes the Docker design: Cypress shares the app container's network.

### CON-06 · Hard-coded session secret 🟠
- **Where:** `backend/app.ts`: `secret: "session secret"`.
- Session cookies also don't set `SameSite` or `Secure`.

### CON-07 · Usernames may not be unique 🟡
- **Where:** `createUser`. No uniqueness check was seen in `createUser` or the validators.
- **Test needed:** sign up twice with the same username.

### CON-08 · Cypress Cloud project ID belongs to Cypress 🟡
- **Where:** `cypress.config.ts` has `projectId: "7s5okt"`, the upstream Cypress team's project.
- **Fix:** replace or remove it before recording any runs to Cloud.

### CON-09 · No friends management in the UI 🟡
- **What:** the contacts API exists but nothing in the UI calls it, so the "Friends" feed only ever reflects seed data.
- **Status:** a product question.

### CON-10 · The UI sends an undeclared GraphQL variable 🟡
- **Where:** `bankAccountsMachine.ts` `createData` sends `variables: { userId, bankName, accountNumber, routingNumber }`. The `CreateBankAccount` mutation doesn't declare `$userId`.
- **What happens:** the server silently ignores it and uses the signed-in user, which is the safe behavior. But the client code suggests someone expected `userId` to decide ownership.
- **Expected:** the client sends only declared variables. Confirm the server never starts honouring a client-supplied owner.
- **Found by:** UI-GQL-01 (2026-12-04), which checks the request carries exactly these values.
