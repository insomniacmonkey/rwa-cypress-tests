# API Automation Plan

**Status:** plan only. Nothing is built yet.
**Built first:** the API suite comes before the UI suite.
**Runner:** Cypress, using `cy.request` for HTTP calls and `cy.task` for Node-side work, in the same config as the UI tests.

Every test here has an ID, tags, the flow and code it covers (from the [codebase maps](../codebase-map/README.md)), and whether it's **mandatory** (★ = part of the [mandatory baseline](01-mandatory-baseline.md)).

---

## 1. What the API looks like (explored 2026-12-04)

### GraphQL at `POST /graphql`
```graphql
type Query    { listBankAccount: [BankAccount!] }
type Mutation {
  createBankAccount(bankName: String!, accountNumber: String!, routingNumber: String!): BankAccount
  deleteBankAccount(id: ID!): Boolean
}
type BankAccount {
  id: ID!            # the only non-null field
  uuid: String  userId: String  bankName: String  accountNumber: String
  routingNumber: String  isDeleted: Boolean  createdAt: String  modifiedAt: String
}
```

**How we got the schema** (two independent sources, both used by the contract test):
1. **Live:** the standard introspection query sent with `cy.request` to `POST /graphql`. It works with no session; see CON-01.
2. **Source:** the schema file in the repo, `backend/graphql/schema.graphql`.

**Resolvers:**
- `listBankAccount` returns only the caller's accounts, including soft-deleted ones.
- `createBankAccount` saves whatever it's given; there is **no format validation**.
- `deleteBankAccount` soft-deletes **any** ID and always returns `true`.

**Transport:**
- `GET /graphql` always serves the Playground page, so GraphQL works over **POST only**.
- `Accept: application/json` gives HTTP 200 for validation errors.
- `Accept: application/graphql-response+json` gives HTTP 400 for validation errors, which matches the GraphQL over HTTP spec.

### REST
26 endpoints across auth, users, transactions, likes, comments, notifications, bank accounts, contacts, bank transfers and test data. The full list is in the [technical map §4](../codebase-map/01-technical-map.md#4-backend-structure).

---

## 2. Suites

| Suite | Folder | What it proves | Main tags |
|---|---|---|---|
| **GraphQL** | `cypress/tests/api/graphql/` | Schema contract, response shape, errors, authorization | `@api @graphql` |
| **REST** | `cypress/tests/api/rest/` | Every REST endpoint: happy path, validation, status codes | `@api @rest` |
| **End-to-end (system)** | `cypress/tests/api/e2e/` | Whole journeys across many endpoints: money, notifications, feeds, privacy | `@api @e2e` |
| **Security** | `cypress/tests/api/security/` | Authentication, data isolation between users, data exposure, GraphQL hardening | `@api @security` |

All tests also carry `@local` for now. The tag system is in the [infrastructure plan](04-infrastructure.md#2-tags).

---

## 3. GraphQL suite

### 3.1 Schema contract ★

| ID | Test | How | Catches | Tags |
|---|---|---|---|---|
| **API-GQL-01** ★ | **Live schema has no breaking changes compared with the approved snapshot** | Run introspection with `cy.request`, then pass the result to a `cy.task` (Node) that uses the `graphql` package already in the project: `buildClientSchema()` → `findBreakingChanges(approved, live)`. The approved schema is committed at `cypress/fixtures/graphql/schema.approved.graphql`. Fail on any **breaking** change; list "dangerous" changes as warnings. | A removed query, mutation or field; a changed field type; a field that becomes nullable when clients expect it filled, or an argument that becomes required; a new required argument; removed enum values. | `@contract @smoke @regression` |
| API-GQL-02 | Repo schema file matches the live schema | `printSchema(live)` compared with `schema.graphql` (normalized) | A schema change deployed without the source file being updated, or the other way round | `@contract @regression` |

**What the contract test does *not* catch:** changes in resolver behavior (e.g. delete starting to hard-delete), authorization changes, or data-format changes inside a `String` field. Those are covered by the behavior tests below.

**Changing the schema on purpose:** update `schema.approved.graphql` in the same pull request, so reviewers see the diff.

**Environments with introspection turned off** (production, as recommended): the test falls back to comparing the repo `schema.graphql` with the approved snapshot. This is controlled by the environment setting `graphql.introspection`.

### 3.2 Happy path with shape checks ★

**Test data:** each test creates its own throwaway user through the API, so there's nothing to clean up afterwards and the test can be repeated safely. Delete is a *soft* delete (the record stays, marked deleted), so a "clean up afterwards" step couldn't remove the data anyway. Throwaway users keep runs from interfering with each other.

| ID | Test | Shape checks (not just "200 OK") | Tags |
|---|---|---|---|
| **API-GQL-03** ★ | **Query: `listBankAccount` for a user with one account** | HTTP 200; no `errors` key. `data.listBankAccount` is an array (nullable list of non-null items). For each item: `id` is a non-empty string (non-null `ID!`); `uuid` matches the UUID format; `userId` equals the caller's ID; `bankName`, `accountNumber` and `routingNumber` are strings; `isDeleted` is boolean `false`; `createdAt` and `modifiedAt` are valid ISO dates; no extra fields. Also logs that full account numbers come back unmasked (CON-03). | `@smoke @regression @bankaccounts` |
| **API-GQL-04** ★ | **Mutation: `createBankAccount`** | The returned object has all the above types, and its values **match the input** exactly. A follow-up `listBankAccount` contains it, `isDeleted: false`. | `@smoke @regression @bankaccounts` |
| API-GQL-05 (bonus ★) | **What `deleteBankAccount` actually does** | Returns `data.deleteBankAccount === true`. The list **still contains** the account with `isDeleted: true` (soft delete), and nothing else in the record changed. Documents what the UI shows: "(Deleted)". | `@regression @bankaccounts` |
| API-GQL-06 (bonus ★) | **One user can't see another's accounts** | User B's `listBankAccount` never contains user A's account ID | `@security @regression` |

**Shape helper:** a small `expectBankAccount(obj)` assertion helper reads the nullability rules from the introspected schema, so the checks follow the contract rather than a hand-copied list. The core tests also spell out each assertion so they read clearly in reports.

### 3.3 Edge and error conditions ★ (all four required cases are covered)

**Actual** results were observed live on 2026-12-04 with read-only requests. Tests assert the **expected** behavior; where actual ≠ expected the test is tagged `@known-defect` and the defect is logged.

| ID | Case | Expected, and why | Actual | Match? |
|---|---|---|---|---|
| **API-GQL-07** ★ | **No session**. Built as 07a (no data, nothing created: passes) and 07b (clear auth error: DEF-07) | Rejected before running, with a clear auth error (e.g. `extensions.code: "UNAUTHENTICATED"`) and no internal detail. *Why:* authentication belongs before execution (graphql.org), and errors must not leak internals (OWASP). | HTTP 200, `data.listBankAccount: null`, message `TypeError: Cannot read properties of undefined (reading 'id')` | ❌ **DEF-07** |
| **API-GQL-08** ★ | **Invalid field** (`{ listBankAccount { id nope } }`) | Validation error naming the field, **no `data` key** (the request never ran). HTTP 200 with `Accept: application/json` (legacy) or **400** with `application/graphql-response+json`. *Why:* GraphQL over HTTP spec. | 200 / 400 as expected; message `Cannot query field "nope" on type "BankAccount".` | ✅ Matches. (The "Did you mean…?" hints are a concern: CON-01) |
| **API-GQL-09** ★ | **Missing required arguments** (`createBankAccount(bankName:"x")`) | One validation error **for each** missing argument, no `data`, nothing created. *Why:* the arguments are `String!`. | 200 with two errors: `accountNumber` and `routingNumber` "is required, but it was not provided" | ✅ Matches |
| **API-GQL-10** ★ | **Invalid values**: (a) wrong type in a variable (`bankName: 123`); (b) valid strings in an invalid format (`accountNumber: "x"`, `routingNumber: "1"`, `bankName: ""`) | (a) Variable error, nothing created. (b) Rejected with a clear message. *Why:* the UI requires a 9-digit routing number and 9–12 digit account number, and the server must enforce its own rules. | (a) 200, `Variable "$n" got invalid value 123; String cannot represent a non string value` ✅. (b) Not run live (it would write data); the code shows **no server validation**, so it will be accepted | (a) ✅ 10a (b) ❌ 10b **DEF-08** (confirmed 2026-12-04) |
| API-GQL-11 | Malformed request: invalid JSON, empty body, missing `query` | HTTP 400, nothing runs | To be confirmed | – |
| API-GQL-12 (bonus ★) | **User B deletes user A's bank account by ID** | Error ("not found" or "forbidden"); A's account unchanged | Code shows no ownership check, so the delete will succeed | ❌ **DEF-03** |
| API-GQL-13 | Delete a non-existent ID | Error, or `false` | Code returns `true` | ❌ **DEF-11** (predicted) |
| API-GQL-14 | Content negotiation: same invalid query with each `Accept` header | 200 for `application/json`; 400 + `application/graphql-response+json` | Observed as expected | ✅ |
| API-GQL-15 | `operationName` that doesn't match the document | Error, nothing runs | Error with no data, generic message "Unable to detect operation AST" | ✅ |
| API-GQL-16 | Timestamp format of a new bank account (added 2026-12-04) | ISO-8601, like the seeded records | Epoch milliseconds as a string, e.g. `"1796407682535"` | ❌ **DEF-14** |

---

## 4. REST suite (regression coverage of every endpoint)

Each endpoint gets: the happy path with shape checks, **401 with no session** (where auth is required) and **400 for invalid input** (where validated).

| ID range | Area | Key cases | Maps to flows |
|---|---|---|---|
| API-REST-A01–A06 | **Auth**: `/login`, `/logout`, `/checkAuth` | Valid login + cookie set; wrong password = 401; `remember: true` gives a ~30-day cookie and without it the cookie lasts only the session; logout destroys the session (old cookie now gets 401); `checkAuth` 200 / 401 | A2, A3, A4, A5 |
| API-REST-U01–U08 | **Users**: create, list, search, get, profile, update | Sign-up 201 + shape; list excludes the caller; search matches first name, last name, username, email and phone (the search-matching checks kept out of the browser); `GET /users/:id` for someone else = 401; public profile shows only name and avatar; update persists; **U06** duplicate username (CON-07) | A1, D3, G1 |
| API-REST-T01–T10 | **Transactions**: list, contacts, public, create, get, update | Pagination (`page`, `limit`, `hasNextPages`, `totalPages`); filters by date range and amount range, including boundaries (the pagination-limit checks kept out of the browser); public feed puts up to 5 friends' transactions first on page 1; amounts stored in cents; payment vs request create; invalid payload = 400 | C1–C5, D1, D2, D5, D6 |
| API-REST-L01–L03 | **Likes** | Like = 200; the like shows in `GET /likes/:id`; **L03** who gets notified (DEF-13) | D7 |
| API-REST-C01–C03 | **Comments** | Comment saved and readable; empty content rejected?; notifications | D8 |
| API-REST-N01–N04 | **Notifications** (the browser checks moved here) | List returns **unread only**; each of the 4 types has the right shape; mark-as-read removes it from the list; bulk create | E1, E2 |
| API-REST-B01–B04 | **Bank accounts (REST twin)** | List / get / create / delete; same results as GraphQL | F1–F3 |
| API-REST-K01–K03 | **Contacts** (API only) | Add, list, remove; a new contact's transactions appear in the friends feed | C2, CON-09 |
| API-REST-BT01 | **Bank transfers** (API only) | A withdrawal is listed after an overspend (pairs with API-E2E-05) | D1 |
| API-REST-TD01 | **Test data** | `/testData/:entity` rejects unknown entities (local only) | – |

---

## 5. End-to-end system runs (whole journeys through the API)

These answer "**does the whole system work**" by chaining real calls and checking every side effect: balances, statuses, feeds, notifications and transfers. Each run creates fresh users, so it's independent and repeatable.

| ID | Journey | Checks along the way | Tags |
|---|---|---|---|
| **API-E2E-01** | **New customer:** sign up → sign in → add bank account (GraphQL) → list → sign out | Session works; account belongs to the user; old cookie rejected after logout | `@e2e @smoke @critical` |
| **API-E2E-02** | **Payment:** A (balance $100) pays B $25 | A = $75 and B = +$25 (cents correct); status `complete`; appears in A's and B's "Mine" feed; B gets a **payment-received** notification; privacy level = A's default | `@e2e @payments @critical` |
| **API-E2E-03** | **Request → accept:** A requests $10 from B → B accepts | Before: `pending` / `requestStatus: pending`, B notified (requested), no balance change. After: B −$10, A +$10, `complete`, A notified (received) | `@e2e @payments @critical` |
| **API-E2E-04** | **Request → reject** | **Expected:** no money moves; marked rejected. **Code says money moves** → DEF-01 | `@e2e @payments @critical @known-defect` |
| **API-E2E-05** | **Overspend:** A ($5) pays B $20 | A's balance = 0; a **withdrawal** bank transfer of the shortfall linked to the transaction; B +$20. Behavior to confirm with product (DEF-09) | `@e2e @payments` |
| API-E2E-06 | **Social:** C likes and comments on A→B's transaction | Like and comment counts; A and B notified; mark notifications read → gone | `@e2e @social` |
| API-E2E-07 | **Privacy:** A (default `private`) pays B | Not in third user C's public feed; *also* C can open it by ID → DEF-06 | `@e2e @security @privacy` |
| API-E2E-08 | **Friends feed:** A adds B as contact → B pays C | Shows in A's friends feed; after removing the contact, it's gone | `@e2e @feeds` |
| API-E2E-09 | **Profile:** update name, email, phone, default privacy | Reflected in `checkAuth`, search results, and the privacy of new transactions | `@e2e @profile` |

---

## 6. Security suite

| ID | Test | Expected | Current | Tags |
|---|---|---|---|---|
| API-SEC-01 | Responses never include `password` (users list, search, login, checkAuth, sign-up) | No hash anywhere | **Hash exposed** (DEF-02, live) | `@security @critical @known-defect` |
| API-SEC-02 | **No-session matrix:** every protected REST endpoint + every GraphQL operation without a cookie | 401 / auth error | REST OK; GraphQL ❌ DEF-07 | `@security` |
| API-SEC-03 | User B updates user A (`PATCH /users/:A`) | 401/403 | Allowed (DEF-04) | `@security @critical @known-defect` |
| API-SEC-04 | Sign-up with `balance: 1000000` | Balance 0 | Accepted (DEF-05) | `@security @payments @known-defect` |
| API-SEC-05 | User C opens A↔B's private transaction by ID | 403/404 | Allowed (DEF-06) | `@security @known-defect` |
| API-SEC-06 | User B marks A's notification as read | Rejected | To confirm | `@security` |
| API-SEC-07 | Session cookie flags | `HttpOnly`; `SameSite` set; `Secure` outside local | To confirm (CON-06) | `@security` |
| API-SEC-08 | Introspection, field suggestions and Playground per environment | On locally; **off** outside local | On (CON-01) | `@security @graphql` |
| API-SEC-09 | Query limits: (a) batch, (b) aliases. Depth applies only to introspection (no nested types) | Rejected above a limit | (a) batch refused ✅ (b) 100 aliases accepted (CON-02) | `@security @graphql`; 09b `@known-defect` |
| API-SEC-10 | `/testData/*` exposure | 404 outside local and test | Open locally (CON-04) | `@security @smoke` |
| API-SEC-11 | Errors don't leak stack traces or internal messages: (a) validation and sign-in errors, (b) GraphQL execution error, (c) malformed JSON | Generic messages | (a) clean ✅ (b) leaks (DEF-07) (c) HTML stack trace with file paths (DEF-15) | `@security`; 11b, 11c `@known-defect` |
| API-SEC-12 | Logged-out cookie can't be reused | 401 | To confirm | `@security` |

**Evidence for the bonus "security / reliability note":** the live observations in [defects-and-concerns.md](../defects/defects-and-concerns.md) (DEF-02, DEF-07, CON-01–04), each backed by the test that proves it.

---

## 7. Which API tests can run where

The API suite is written to run in any environment; each environment's settings decide what's allowed. For now everything is tagged `@local`.

| Kind of test | local | dev / test / uat (future) | prod (future) |
|---|---|---|---|
| Contract (GQL-01/02) | ✅ | ✅ | ✅ (falls back to the source schema if introspection is off) |
| Read-only shape checks | ✅ | ✅ | ✅ with a dedicated read-only test account |
| Creates data (users, bank accounts) | ✅ | ✅ if the environment allows test users | ❌ |
| **Moves money** (E2E-02 to 05) | ✅ | Only if payments are sandboxed (question for the company) | ❌ never |
| Security probes | ✅ | ✅ | Only with security team approval |
| `/testData` reset | ✅ | ❌ | ❌ (assert 404) |

A runtime guard enforces this: helpers that write data or move money throw an error if the environment's settings say `allowWrites: false` or `allowMoneyMovement: false`. So even a mistagged test can't do damage.
