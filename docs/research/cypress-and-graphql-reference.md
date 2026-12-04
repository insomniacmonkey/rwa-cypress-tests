# Cypress and GraphQL Reference

Research notes to use when we write the automation plan. **Nothing has been installed or changed.**

- **Researched:** 2026-12-04, from docs.cypress.io, graphql.org/learn, the GraphQL over HTTP spec, the OWASP GraphQL Cheat Sheet and The Guild's tool docs.
- **How to read it:** start with **Section 1** (what this means for our repo), then use the rest as a lookup.
- **Confidence:** items marked **[unverified]** came from a summary of a long page, not the page text. Check them before relying on them.

---

## 1. What this means for our repo

| # | Finding | Impact on the plan |
|---|---|---|
| 1 | We have **Cypress 16.1.1**. The latest is **16.5.0** (Dec 1, 2026), five releases ahead. | Consider upgrading before writing tests. Note 16.4.0's behavior changes: `document.cookie` no longer sees `HttpOnly` cookies, and cookie handling on redirects changed. |
| 2 | Cypress 16 removed `Cypress.env()`, `cy.exec()` and `cy.end()`. | ✅ **Already handled.** The repo's support code uses `cy.env([...])` for secrets and `Cypress.expose()` for public values. |
| 3 | Node: Cypress 16 supports Node 22, 24 and 26+. | ✅ We're on Node 22.20.0, and `package.json` allows 22 or 24. |
| 4 | In Cypress 16, Chrome and Edge intercept on the **native browser network**. | `cy.intercept` behaves slightly differently in Chrome than in Firefox (headers, cache, `httpVersion`). Pick one main browser (Chrome) for the first suite. That also fits our "no cross-browser yet" decision. |
| 5 | The docs recommend **one real end-to-end test per critical path, and stubbed responses for most others**. | This matches our Q&A: real responses for money, auth and data isolation; `cy.intercept` stubs for error and empty states (Scenario 6). |
| 6 | **Programmatic login + `cy.session()`** is the standard. Log in through the UI only in the login spec. | The repo already has `cy.loginByApi` and `cy.loginByXstate`. Wrap them in `cy.session(id, setup, { validate })`, checking `GET /checkAuth` returns 200. |
| 7 | **Clean state before each test**, not after. | Use the existing `cy.task("db:seed")` (or `POST /testData/seed`) in `beforeEach` for tests that move money. |
| 8 | **GraphQL waits use `operationName`** in the request body. | ✅ Works for us: `bankAccountsMachine.ts` sends `ListBankAccount`, `CreateBankAccount` and `DeleteBankAccount`, so each can get its own alias. |
| 9 | GraphQL best practice: **no playground or introspection in production; authorization in the business logic.** | Our app serves a GraphQL Playground at `GET /graphql`. Add a check that it's turned off outside dev to the security questions and API tests. |
| 10 | GraphQL over HTTP: mutations must use **POST**, a response with data returns **2xx** even if it has errors, and invalid requests return **4xx**. | Good API-level test cases for `/graphql` (see Section 4.6). |
| 11 | Paid Cypress Cloud features (UI Coverage, Accessibility) need recording to Cloud. | A question for the company: do we have a Cypress Cloud plan and record key? It changes what tooling we can use. |
| 12 | The **`cypress tap`** CLI and the **Cypress Cloud MCP** let an AI agent drive and inspect Cypress runs. | Could speed up writing and debugging tests with Claude. Optional; needs no install until we decide. |

---

## 2. The Cypress toolbox

### Free (open source / no account needed)

| Tool | What it does | Notes | Docs |
|---|---|---|---|
| **Cypress App** | Runs E2E tests and component tests (React, Angular, Vue, Svelte) via `cypress open` / `cypress run` | Our main tool | [why-cypress](https://docs.cypress.io/app/get-started/why-cypress) |
| **Cypress Studio** | Records your clicks and typing and writes them into the spec as commands | E2E only; no iframes, shadow DOM or multiple origins; Cypress 15.11+ | [cypress-studio](https://docs.cypress.io/app/guides/cypress-studio) |
| **`cypress tap`** (beta) | CLI that lets an agent or script control an open Cypress session: `sessions`, `status`, `specs`, `run <spec>`, `command`, `dom`, `aria`, `inspect`, `--json` | Start with `npx cypress open --headless --e2e --browser chrome` (16.4+). Chromium browsers only | [cypress-tap](https://docs.cypress.io/app/tooling/cypress-tap) |
| **Cypress AI Skills** | Ready-made skills for coding agents (`cypress-tap`, `cypress-cloud-cli`) | Repo: github.com/cypress-io/ai-toolkit **[unverified]**: page not read | [ai-skills](https://docs.cypress.io/app/tooling/ai-skills) |
| **GitHub Action** | `cypress-io/github-action@v7`: installs, caches and runs Cypress in CI | Parallel runs need Cloud | [github-actions](https://docs.cypress.io/app/continuous-integration/github-actions) |
| **Docker images** | `cypress/base`, `cypress/browsers`, `cypress/included`, `cypress/factory` | Fixed browser versions for stable CI | [CI overview](https://docs.cypress.io/app/continuous-integration/overview) |
| **eslint-plugin-cypress** | Lint rules such as `cypress/require-data-selectors` and `cypress/no-unnecessary-waiting` | ✅ Already in our `package.json` | named in [best-practices](https://docs.cypress.io/app/core-concepts/best-practices) |
| **Code coverage** | `@cypress/code-coverage` | ✅ Already set up in our repo | [code-coverage](https://docs.cypress.io/app/tooling/code-coverage) |

### Cypress Cloud: free Starter plan

| Feature | What it does | Docs |
|---|---|---|
| **Test Replay** | Replay a recorded test with full DevTools-style debugging | [test-replay](https://docs.cypress.io/cloud/features/test-replay) |
| **`cy.prompt`** | Write test steps in plain English; Cypress turns them into commands and repairs broken selectors itself. `{{placeholders}}` keep values out of the AI request. Needs a Cloud login; Starter has a usage allowance | [cy.prompt](https://docs.cypress.io/api/commands/prompt) |
| **Studio AI** | Suggests assertions while recording in Studio (60/hour free, 300 paid) | [cypress-studio](https://docs.cypress.io/app/guides/cypress-studio) |
| **Cypress AI in Cloud** | AI summaries of failures and of what each test does; admins can turn it off | [ai features](https://docs.cypress.io/cloud/features/cypress-ai-features) |
| **Cloud MCP** | Lets AI tools read your Cloud runs, failures, flaky tests, accessibility and coverage reports. GA May 2026; 100 requests/hour. Claude Code setup: `claude mcp add cypress-cloud https://mcp.cypress.io/mcp --transport http` | [cloud-mcp](https://docs.cypress.io/cloud/integrations/cloud-mcp) |
| **Cloud CLI** (`cy-cloud`) | The same Cloud data from the terminal as JSON | [cloud-cli](https://docs.cypress.io/cloud/integrations/cloud-cli) |

### Cypress Cloud: orchestration and reporting

Recording needs `cypress run --record` plus `CYPRESS_RECORD_KEY`, set as an operating-system environment variable.

| Feature | What it does |
|---|---|
| **Parallelization + Load Balancing** | Split specs across CI machines (`--parallel`, `--group`) |
| **Spec Prioritization** | Run recently failed specs first |
| **Auto Cancellation** | Stop the run after N failures; there's also an API to cancel runs |
| **Flake Management** | Detects flaky tests; alerts in Slack and GitHub |
| **Branch Review** | Compare test results between branches |
| **Run Checks** | GitHub status checks that can block a merge |
| **Analytics** | Trends in test health |
| **Integrations** | GitHub, GitLab, Bitbucket, Jira, Slack, Microsoft Teams, webhooks |

### Cypress Cloud: paid add-ons (trial available)

| Feature | What it does | Docs |
|---|---|---|
| **UI Coverage** | Shows which buttons, links and fields your tests never touch, per page. Built from Test Replay data; no code changes | [ui-coverage](https://docs.cypress.io/ui-coverage/get-started/introduction) |
| **Cypress Accessibility** | Runs axe-core checks on every state your tests reach and reports violations with snapshots. No code changes | [accessibility](https://docs.cypress.io/accessibility/get-started/introduction) |

---

## 3. How to write good Cypress tests (from the docs)

### 3.1 Selectors
- **Always** use `data-*` attributes. Our app uses `data-test`, and the repo has `cy.getBySel()` / `cy.getBySelLike()` for them.
- Use `cy.contains('text')` only when a text change *should* fail the test.
- `cy.getByRole()` (added in 16.2) is "depends": fine for accessibility-minded checks.
- **Never** select by CSS class or tag name.

### 3.2 Waiting
- **Don't** use `cy.wait(5000)`. Wait on a network alias instead: `cy.intercept(...).as('x')` → `cy.wait('@x')`.
- Queries and assertions retry for up to 4 s (`defaultCommandTimeout`). Actions like `.click()` don't retry, so put them **last** in a chain.
- `.then()` callbacks don't retry. Use `.should(callback)` when you need a retrying custom check.

### 3.3 Logging in
- **Use the UI only in the login spec.** Every other test logs in programmatically.
- Pattern: `cy.session(id, setup, { validate, cacheAcrossSpecs })`.
  - `setup` runs once and the session is restored after that.
  - `validate` re-runs `setup` if the session has gone stale.
  - Since 16.2.1, `cy.session` yields `'created'`, `'restored'` or `'recreated'`.
- **Gotchas:**
  - Under test isolation, call `cy.visit()` *after* `cy.session()`.
  - A logout test needs its own session id.
  - Don't put passwords in the session id; it appears in the Command Log.
- **Third-party login (Auth0 / Okta / Cognito / Google):** the docs prefer programmatic login (`cy.request` to the provider's API) or `cy.origin()` + `cy.session()`. **Social login through the UI is "not recommended in CI"**, because of bot detection and accounts getting suspended.
- ⚠️ The docs' third-party login examples mix up variable names (`cy.env` keys vs the names used to read them). Check them before copying.

### 3.4 Real responses vs stubs
| Use real responses for | Use stubs (`cy.intercept` with a fixture or `statusCode`) for |
|---|---|
| Critical paths: login, signup, payments (one true E2E each) | Most other UI tests: error states, empty states, edge cases |
| Pros: tests the real client–server contract | Pros: under 20 ms, no seeding needed |
| Cons: needs seeding, slower | Cons: stubs can drift from the real API |

- Server error: `{ statusCode: 500 }`. No response at all: `{ forceNetworkError: true }`.
- When several intercepts match, the **last one defined** wins. Intercepts reset before every test.

### 3.5 Waiting on GraphQL
- Every GraphQL request is a `POST /graphql`, so tell them apart by `req.body.operationName`.
- The docs' pattern sets `req.alias` inside the handler:

```ts
// in beforeEach
cy.intercept('POST', '/graphql', (req) => {
  if (req.body.operationName === 'CreateBankAccount') req.alias = 'gqlCreateBankAccountMutation'
})
// in the test
cy.wait('@gqlCreateBankAccountMutation').its('response.body.data.createBankAccount').should('have.property', 'id')
```
- Change a response with `req.reply((res) => { ... })` inside a test-specific intercept.

### 3.6 API calls and seeding
- **`cy.request()`** runs from Node:
  - It ignores CORS and is **not** seen by `cy.intercept`.
  - It shares cookies with the browser, so you can log in with it.
  - Assertions on it don't retry.
  - Use `log: false` for credentials.
- **`cy.task()`** runs Node code, e.g. a database reset.
  - The handler must return `null`, never `undefined`.
  - Default timeout is 60 s.
  - Not for starting servers.
- **Reset data before each test**, not in `after()` hooks.

### 3.7 Test isolation
- `testIsolation: true` is the default. Before each test Cypress clears cookies, localStorage and sessionStorage and loads a blank page.
- **IndexedDB is not cleared**. Not a concern here; our app uses localStorage.
- Check a test really is independent by running it alone with `it.only`.

### 3.8 Retries and flaky tests
- Default retries are **0**. A common setting is `retries: { runMode: 2, openMode: 0 }`. You can also set it per test or per `describe`.
- Retries re-run `beforeEach`. A failure *in* a `before`/`after` hook is not retried.
- Cloud marks a test as flaky when it passes only on a retry.

### 3.9 Secrets and config (changed in Cypress 15–16)
- **Secrets:** `cy.env(['key'])`. It yields only the keys you ask for, and logs key names but not values. Don't assert on secret values; assertions print them.
- **Public values:** `Cypress.expose('key')`, set in the `expose: {}` config block or with `--expose`.
- `CYPRESS_RECORD_KEY` and `CYPRESS_PROJECT_ID` must be operating-system environment variables.
- Never put secrets in `expose`.

### 3.10 Running in CI
- Don't use `npm start & cypress run`, because the tests can start before the server is up. Use `start-server-and-test`, `wait-on` or `concurrently -k -s first`. Our repo already uses `wait-on` in `precypress:run`.
- Cache `~/.cache/Cypress`; use `npm ci` / `yarn --frozen-lockfile`.
- Electron is deprecated as a test browser, so always pass `--browser chrome` (or set `defaultBrowser`).

### 3.11 Useful config defaults (Cypress 16)
| Key | Default |
|---|---|
| `defaultCommandTimeout` | 4000 |
| `requestTimeout` | 5000 |
| `responseTimeout` | 30000 |
| `taskTimeout` | 60000 |
| `pageLoadTimeout` | 60000 |
| `retries` | `{ runMode: 0, openMode: 0 }` |
| `testIsolation` | `true` |
| `keystrokeDelay` | 0 (was 10 in v15) |
| `visibilityStrategy` | `'modern'` |
| `manageBrowserMemory` | `true` |

### 3.12 Recent version history
- **16.0.0** (Sep 2026):
  - Node 20 and 25 dropped.
  - `Cypress.env()`, `cy.exec()` and `cy.end()` removed.
  - Native network interception in Chrome and Edge.
  - Cookie and storage getters became retrying queries.
  - Electron deprecated as a test browser.
  - Vite 5–7 dropped.
- **16.1.0:** `trustedCertificates`.
- **16.2.0:** `cy.getByRole()` **[unverified]**.
- **16.2.1:** `cy.session` yields its status.
- **16.3.0:** multiple `setupNodeEvents` handlers **[unverified]**; duplicate header names in intercept matchers now throw.
- **16.4.0:**
  - `cypress open --headless` for `cypress tap`.
  - `HttpOnly` cookies are hidden from `document.cookie`.
  - `cy.request` sends only the cookies the browser has for each redirect hop.
- **16.5.0:** finds `cypress.config.mts` / `cypress.config.cts` automatically; bug fixes.

---

## 4. GraphQL best practices

### 4.1 Schema design
- **Naming:**
  - Fields and arguments in `camelCase`; types in `PascalCase`; enum values in `SCREAMING_SNAKE_CASE`.
  - Booleans start with `is` / `has`.
  - Query fields are nouns without `get` / `list` prefixes. Our `listBankAccount` breaks this; `bankAccounts` would be the convention.
- **Mutations:**
  - Pick one style (`createX` or `xCreate`) and use it everywhere. Ours, `createBankAccount`, is consistent.
  - Inputs are named `…Input`.
  - Return a payload type (e.g. `CreateBankAccountPayload`) so fields can be added later without breaking clients.
- **No versioning:** add new fields and mark old ones `@deprecated(reason: "...")`.
- **Nullability:**
  - Fields are nullable by default. Use `[Item!]!` for lists.
  - A non-null field that errors makes the nearest nullable parent `null` (null bubbling).
- **Lint and diff** schemas in CI with GraphQL-ESLint and GraphQL Inspector.

### 4.2 Serving over HTTP (GraphQL over HTTP spec)
- **Endpoint:** one endpoint (`/graphql`). Authentication happens in middleware *before* GraphQL; authorization happens *during* execution.
- **Methods:** `POST` for everything. `GET` is allowed **for queries only**, so a mutation over GET must be rejected (405).
- **Request:**
  - `Content-Type: application/json` with `query`, `operationName`, `variables`, `extensions`.
  - A missing content type gets a 4xx.
  - Clients should send `Accept: application/graphql-response+json`.
- **Response:**
  - `{ data, errors, extensions }`. Leave `errors` out when there are none.
  - If the request fails before execution, there's `errors` and no `data`.
- **Status codes:**
  - Any response with non-null `data` is **2xx, even if it also has errors** (there's no "partial success" status).
  - Validation failures return 400.
- **Spec status:** latest GraphQL spec is September 2026 (roughly yearly releases now). GraphQL over HTTP had a September 2026 release. Persisted / "trusted" documents are being standardized.

### 4.3 Authorization
- Put permission checks in the **business logic layer**, not in resolvers or schema directives. Pass the logged-in user from context.
- **Check ownership on every access by ID.** Knowing an object's ID must not grant access to it (BOLA / IDOR).
- Mutations need their own checks, separate from queries.

### 4.4 Security checklist (graphql.org/learn/security + OWASP)
| Risk | Mitigation |
|---|---|
| Introspection exposes the whole schema | Turn it off in production. It isn't enough alone, because attackers can guess field names. |
| "Did you mean…?" field suggestions | Turn them off when introspection is off. |
| Playground / GraphiQL exposed | Turn it off in production or for public APIs. ⚠️ Our app serves it at `GET /graphql`. |
| Detailed errors / stack traces | Mask error messages in production. |
| Deeply nested queries | Set a maximum depth, lower for nested lists. |
| Alias and batch abuse (`a1: field, a2: field, …`) | Limit aliases, top-level fields and operations per request. No batching for login or one-time codes. |
| Expensive queries | Cost or complexity analysis with a budget per request. |
| Large lists | Paginate every list that could grow. |
| Many operations in one HTTP request | Rate-limit in the business logic, not only at the network layer. |
| Slow resolvers | Application-level timeouts. |
| CSRF with session cookies | *(not covered by these sources; to confirm with the OWASP CSRF sheet)* POST-only mutations, a JSON content type (forces a CORS preflight), SameSite cookies, tight CORS. |

### 4.5 Pagination, IDs and errors
- **Pagination:** cursor-based, with opaque cursors (the Relay connection style: `edges { node cursor }`, `pageInfo { hasNextPage endCursor }`). Offset pagination has performance and consistency problems.
- **IDs:** global object identification via `interface Node { id: ID! }` and a root `node(id:)` field.
- **Errors:**
  - Top-level `errors` for infrastructure problems, invalid queries and "not logged in".
  - Business-rule failures belong *in the data*, e.g. `userErrors: [UserError!]!` with a code.

### 4.6 What to test on our `/graphql` endpoint
Ideas, not decisions; for the automation plan:
1. **Access control:** user A can't list user B's bank accounts or delete user B's account by ID, and the error doesn't reveal whether the ID exists.
2. **Transport rules:**
   - The query works over POST (and over GET, if supported).
   - A **mutation over GET is rejected**.
   - Invalid JSON or a missing content type returns 4xx.
   - Not logged in → rejected.
3. **Error hygiene:** no stack traces or internal messages in `errors`.
4. **Exposure:** the Playground and introspection are off in production-like config.
5. **Abuse limits:** depth, alias count and batch size are capped. This is probably a finding, because the app has no limits today.
6. **Schema checks in CI:** GraphQL-ESLint plus a GraphQL Inspector diff to catch breaking changes.

### 4.7 GraphQL tooling
| Tool | Use |
|---|---|
| **GraphQL Inspector** (The Guild) | Diff schemas into breaking / dangerous / safe changes; validate documents; coverage; GitHub Action |
| **GraphQL-ESLint** (The Guild) | Lint the schema and operations (`naming-convention`, `require-description`, `require-deprecation-reason`) |
| **DataLoader** | Batch database calls to fix N+1 queries (a performance concern) |
| **Cypress** | `cy.request` for API-level GraphQL tests; `cy.intercept` + `operationName` for UI-level waits and stubs |
| Not checked | Apollo testing docs, graphql-http docs, `@graphql-tools/mock` |

---

## 5. Gaps: what wasn't read or verified
- docs.cypress.io has no "What's new" page; the changelog was the source. Only the latest part of the changelog was read word for word.
- **Not read:**
  - Cypress docs: the Cloud feature detail pages (Test Replay, Smart Orchestration, Branch Review, Flake, Analytics), the AI Skills and agent-sandbox pages, the `cy.origin` / `cy.env` / `Cypress.expose` API pages, the experiments page, and the tail of the migration guide.
  - GraphQL sources: the graphql.org pages on thinking in graphs, caching, file uploads and federation; the Apollo docs; the graphql-http docs.
- The Cypress authentication overview page returned 404. The individual provider guides were read.
- **CSRF** for GraphQL with cookies isn't covered in the sources read.

## 6. Sources
**Cypress:**
- [best-practices](https://docs.cypress.io/app/core-concepts/best-practices)
- [network-requests](https://docs.cypress.io/app/guides/network-requests)
- [intercept](https://docs.cypress.io/api/commands/intercept)
- [native network interception](https://docs.cypress.io/app/guides/native-network-interception)
- [session](https://docs.cypress.io/api/commands/session)
- [request](https://docs.cypress.io/api/commands/request)
- [task](https://docs.cypress.io/api/commands/task)
- [test-retries](https://docs.cypress.io/app/guides/test-retries)
- [retry-ability](https://docs.cypress.io/app/core-concepts/retry-ability)
- [test-isolation](https://docs.cypress.io/app/core-concepts/test-isolation)
- [cross-origin](https://docs.cypress.io/app/guides/cross-origin-testing)
- [React component testing](https://docs.cypress.io/app/component-testing/react/overview)
- [configuration](https://docs.cypress.io/app/references/configuration)
- [environment variables](https://docs.cypress.io/app/guides/environment-variables)
- Login guides: [Auth0](https://docs.cypress.io/app/guides/authentication-testing/auth0-authentication), [Okta](https://docs.cypress.io/app/guides/authentication-testing/okta-authentication), [Cognito](https://docs.cypress.io/app/guides/authentication-testing/amazon-cognito-authentication), [Google](https://docs.cypress.io/app/guides/authentication-testing/google-authentication), [social](https://docs.cypress.io/app/guides/authentication-testing/social-authentication)
- [CI overview](https://docs.cypress.io/app/continuous-integration/overview)
- [GitHub Actions](https://docs.cypress.io/app/continuous-integration/github-actions)
- [changelog](https://docs.cypress.io/app/references/changelog)
- [migration guide](https://docs.cypress.io/app/references/migration-guide)
- [AI overview](https://docs.cypress.io/app/ai/overview)
- [cy.prompt](https://docs.cypress.io/app/guides/ai-test-generation)
- [Studio](https://docs.cypress.io/app/guides/cypress-studio)
- [cypress tap](https://docs.cypress.io/app/tooling/cypress-tap)
- [Cloud intro](https://docs.cypress.io/cloud/get-started/introduction)
- [Cloud MCP](https://docs.cypress.io/cloud/integrations/cloud-mcp)
- [UI Coverage](https://docs.cypress.io/ui-coverage/get-started/introduction)
- [Accessibility](https://docs.cypress.io/accessibility/get-started/introduction)

**GraphQL:**
- graphql.org/learn: [index](https://graphql.org/learn/), [serving over HTTP](https://graphql.org/learn/serving-over-http/), [authorization](https://graphql.org/learn/authorization/), [security](https://graphql.org/learn/security/), [pagination](https://graphql.org/learn/pagination/), [schema design](https://graphql.org/learn/schema-design/), [naming](https://graphql.org/learn/naming-design/), [error handling](https://graphql.org/learn/error-handling/), [global object identification](https://graphql.org/learn/global-object-identification/), [performance](https://graphql.org/learn/performance/), [debugging errors](https://graphql.org/learn/debug-errors/)
- [GraphQL over HTTP spec](http://http-spec.graphql.org/)
- [GraphQL spec](https://spec.graphql.org/)
- [OWASP GraphQL Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/GraphQL_Cheat_Sheet.html)
- [GraphQL-ESLint](https://the-guild.dev/graphql/eslint/docs)
- [GraphQL Inspector](https://the-guild.dev/graphql/inspector)
