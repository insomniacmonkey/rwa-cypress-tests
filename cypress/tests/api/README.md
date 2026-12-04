# API Tests

Cypress tests for the Real World App's API. They use the same Cypress runner and config as the UI tests and send requests with `cy.request`, so no browser page is involved.

**Built so far:** the GraphQL suite (`graphql/`) and the security probes the mandatory baseline needs (`security/`). The REST suite, the end-to-end system runs and the rest of the security suite follow the [API plan](../../../docs/automation-plan/02-api-plan.md).

---

## 1. Running them

**Before you start:** the app must be running (`yarn dev`; the API is on `http://localhost:3001`).

| What                                   | Command                                                       |
| -------------------------------------- | ------------------------------------------------------------- |
| Every API test that should pass        | `yarn test:api`                                               |
| One set, by tag                        | `TAGS=@security yarn test:api`                                |
| Two tags together (AND)                | `TAGS="@graphql+@regression" yarn test:api`                   |
| Either tag (OR)                        | `TAGS="@smoke @critical" yarn test:api`                       |
| Leave a tag out                        | `TAGS="@graphql+-@edge" yarn test:api`                        |
| Include the tests that prove open bugs | `INCLUDE_KNOWN_DEFECTS=true yarn test:api`                    |
| Only the tests that prove open bugs    | `INCLUDE_KNOWN_DEFECTS=true TAGS=@known-defect yarn test:api` |
| Another environment (when it's set up) | `TEST_ENV=dev yarn test:api`                                  |

**What happens to the tags you pass:** the selected environment's tag (`@local` today) is always added. `@known-defect` tests are left out unless you include them. So `TAGS=@security` runs as `@security+@local+-@known-defect`. The first line of the run log shows the tags actually used.

**What a normal run looks like:** every test passes, and the known-defect tests show as _pending_. That's the result CI blocks on. With `INCLUDE_KNOWN_DEFECTS=true`, those tests **fail**, which shows each bug is still there. When a bug is fixed, its test starts passing; remove the `@known-defect` tag then.

**Timing (local, 2026-12-04):** 27 tests in about 5 seconds.

---

## 2. Where things are

| Path                                             | What it is                                                                                                              |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `graphql/schema-contract.spec.ts`                | Schema contract (API-GQL-01, 02)                                                                                        |
| `graphql/bank-accounts.spec.ts`                  | Happy paths, delete behavior, isolation, timestamp format (API-GQL-03 to 06, 16)                                        |
| `graphql/errors.spec.ts`                         | Edge and error conditions (API-GQL-07 to 11, 13 to 15)                                                                  |
| `graphql/authorization.spec.ts`                  | One user changing another user's data (API-GQL-12)                                                                      |
| `security/*.spec.ts`                             | API-SEC-01, 08, 09, 10, 11                                                                                              |
| `../../support/api/`                             | Helpers: `client` (requests), `factories` (test data), `assertions` (shape checks), `environment` (settings and guards) |
| `../../support/graphql/operations.ts`            | The GraphQL operations, written the way the app sends them                                                              |
| `../../fixtures/graphql/schema.approved.graphql` | The approved schema contract                                                                                            |
| `../../config/environments/*.json`               | One settings file per environment                                                                                       |
| `../../plugins/`                                 | Node-side code: environment loading, schema comparison                                                                  |

**Where the helpers stop.** Helpers make requests and set things up; they never assert. Every check lives in the spec, so a failure points at the test that cares. The one exception is `assertions.expectBankAccount`, the shared contract check for the `BankAccount` type.

---

## 3. Tags

| Group       | Tags                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------- |
| Layer       | `@api`                                                                                             |
| Area        | `@graphql`, `@rest`                                                                                |
| Suite       | `@contract`, `@edge`, `@security`, `@regression`, `@smoke`, `@critical`                            |
| Feature     | `@bankaccounts`                                                                                    |
| Environment | `@local` (`@dev`, `@test`, `@uat`, `@prod` when those environments exist)                          |
| Status      | `@known-defect`: the test asserts the **correct** behavior and fails today because of a logged bug |

Each test's ID (e.g. `API-GQL-12`) is in its title, so you can search the plan, this code and the [defects list](../../../docs/defects/defects-and-concerns.md) for the same ID.

---

## 4. The schema contract test (API-GQL-01, 02)

**How the schema is obtained**

1. **Live:** the standard GraphQL introspection query, sent to `POST /graphql` with `cy.request`. The result is rebuilt into a schema by graphql-js in a Cypress task.
2. **Source:** `backend/graphql/schema.graphql` in this repo.

The approved contract is `cypress/fixtures/graphql/schema.approved.graphql`. If introspection is switched off in an environment (it should be in production), API-GQL-01 compares the source file instead.

**What API-GQL-01 catches** (graphql-js `findBreakingChanges` against the approved contract)

- A query, mutation, type or field that was removed or renamed.
- A field whose type changed.
- An argument that became required, or a new required argument.
- A non-null field that became nullable (clients relying on it break).
- Removed enum values.

"Dangerous" changes, such as a new optional argument, are logged but don't fail the test.

**What API-GQL-02 catches:** any difference at all between the running server and the repo's schema file. This includes a server running stale code.

**What neither catches**

- Behavior. Delete switching to a hard delete would still pass.
- Authorization: who may call what.
- Data formats inside a `String`. The date format bug (DEF-14) passes the contract, so API-GQL-16 checks it separately.

**Changing the contract on purpose:** update `schema.approved.graphql` in the same pull request as the schema change, so the reviewer sees the change.

---

## 5. Test data: how it's controlled and reset

- **Every test makes its own users.** A test signs up throwaway users through `POST /users`, named `qa_<runId>_<n>` with `@example.test` emails. Then it signs in with a real session cookie through `POST /login`. Tests never use or change the seeded users.
- **So tests are independent.** Each one can run alone, in any order and as many times as you like. No test depends on data another test made.
- **Why there's no cleanup step.** Deleting a bank account only marks it `isDeleted`, and there's no API to delete a user, so records can't be truly removed. Because every test works only on its own users, what's left over can't affect later runs.
- **Resetting the database.** The local database is the JSON file `data/database.json`, and it's tracked in git. Test runs add records to it. To reset it, use either of these:

  - `git checkout data/database.json`, back to the committed version
  - `yarn db:seed:dev`, back to the seed file

  Then **restart the API**. It loads the file once at start-up and keeps the data in memory, so without a restart its next write puts the test records back.

  The tests never call `POST /testData/seed`. It wipes the whole database, which would break other runs in progress.

- **Safety guards.** Helpers that write data check the environment's settings first (`allowWrites`, `selfServeTestUsers`). A test that writes data refuses to run in an environment that doesn't allow it. In production, for example, it fails before sending anything.
- **The test password** (`Qa-test-pass-1`) belongs only to these throwaway users, and sign-in requests are hidden from the Cypress command log.

---

## 6. Open bugs these tests prove

| Test                     | Bug       | What happens                                                                                                                                    |
| ------------------------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| API-GQL-12               | DEF-03 🔴 | Any signed-in user can delete another user's bank account                                                                                       |
| API-SEC-01               | DEF-02 🔴 | Sign-up, login, checkAuth, user lookup, the user list and search all return password hashes, and the list and search return them for every user |
| API-GQL-07b, API-SEC-11b | DEF-07 🟠 | With no session, GraphQL returns an internal `TypeError` message instead of "not signed in"                                                     |
| API-GQL-10b              | DEF-08 🟠 | Any bank account details are accepted, e.g. `"x"` as an account number                                                                          |
| API-SEC-11c              | DEF-15 🟠 | Invalid JSON gets an HTML page with a full stack trace and server file paths                                                                    |
| API-SEC-09b              | CON-02 🟠 | 100 aliased copies of a query in one request are accepted                                                                                       |
| API-GQL-13               | DEF-11 🟡 | Deleting a bank account that doesn't exist returns `true`                                                                                       |
| API-GQL-16               | DEF-14 🟡 | New records' dates are epoch milliseconds (`"1796407682535"`); seeded ones are ISO-8601                                                         |

These pass locally, and become real checks in other environments:

- **API-SEC-08:** introspection, "Did you mean…?" hints and the Playground are on, and that's allowed locally (CON-01).
- **API-SEC-10:** `/testData` is open with no sign-in, and that's allowed locally (CON-04).

Each will fail in any environment whose settings say these must be off.
