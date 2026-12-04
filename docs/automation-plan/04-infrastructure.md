# Infrastructure Plan: Tags, Environments, Docker, GitHub Actions, Sharding

**Status:** plan only. Nothing is built or installed yet.

**Goals:**
1. **Easy local runs in Docker:** one command, no setup beyond Docker.
2. **Pick what to run:** by tag (regression, edge, security…) and by **environment**.
3. **Ready for more environments** (local, dev, test, uat, prod). For now only `local` exists, and every test is tagged `@local`.
4. **Fast UI runs** through sharding, with containers sized from measurements.

---

## 1. Folder layout (planned)

```
cypress/
  config/
    environments/
      local.json      # the only one used today
      dev.json        # placeholders, ready for later
      test.json
      uat.json
      prod.json
  fixtures/
    graphql/schema.approved.graphql   # contract snapshot
    graphql/errors/*.json             # stubbed GraphQL error bodies
  support/
    api/            # API client: gql(), login(), createUser(), pay()...
    factories/      # unique test data builders
    graphql/        # shared operation documents
    commands.ts     # existing + loginSession, aliasGraphQL
    e2e.ts
  tests/
    api/graphql/ api/rest/ api/e2e/ api/security/
    ui/auth/ ui/onboarding/ ui/feeds/ ui/transactions/ ui/bankaccounts/ ui/profile/ ui/navigation/ ui/a11y/ ui/core/
docker/
  Dockerfile
  docker-compose.yml
.github/workflows/
  tests.yml         # the one workflow we own (see §7)
```

The existing spec pattern `cypress/tests/**/*.spec.{js,jsx,ts,tsx}` already covers this layout.

---

## 2. Tags

Tags use **`@cypress/grep`**, Cypress's official tag plugin (to install when we build; *confirm the version works with Cypress 16*). A test lists its tags:

```ts
it('pays another user', { tags: ['@ui', '@payments', '@critical', '@regression', '@local'] }, () => { ... })
```

| Group | Tags | Meaning |
|---|---|---|
| **Layer** | `@api` · `@ui` | Which suite |
| **Suite / purpose** | `@smoke` · `@regression` · `@e2e` · `@edge` · `@security` · `@contract` · `@a11y` · `@crosslayer` | What kind of check. A test can carry several. |
| **Priority** | `@critical` | Must pass before any release |
| **Feature** | `@auth` `@onboarding` `@feeds` `@filters` `@payments` `@social` `@bankaccounts` `@profile` `@privacy` `@navigation` `@graphql` `@rest` | Run one area |
| **Environment** | `@local` · `@dev` · `@test` · `@uat` · `@prod` | Where the test is **allowed** to run. Today: `@local` only. |
| **Status** | `@known-defect` | Asserts correct behavior that's currently broken (linked to a `DEF-` ID). Left out of blocking runs. |

**Running a set:** the environment tag is always added automatically, so a test only runs where it's allowed.

| I want… | Tag expression |
|---|---|
| Smoke on local | `@smoke+@local` |
| Full API regression | `@api+@regression+@local` |
| Security only | `@security+@local` |
| Everything blocking | `@local -@known-defect` |
| Just the known defects (report-only) | `@known-defect+@local` |

---

## 3. Environments

### 3.1 One settings file per environment
`cypress/config/environments/<env>.json`. `setupNodeEvents` loads it based on `TEST_ENV` (default `local`) and merges it into `config.expose`.

```jsonc
// local.json
{
  "name": "local",
  "baseUrl": "http://localhost:3000",
  "apiUrl": "http://localhost:3001",
  "capabilities": {
    "allowWrites": true,          // may create users / bank accounts
    "allowMoneyMovement": true,   // may create payments and requests
    "canResetData": true,         // /testData/seed is available
    "graphqlIntrospection": true, // contract test reads the live schema
    "selfServeTestUsers": true    // may sign up throwaway users
  }
}
```

### 3.2 How the plan behaves per environment (future)

| | local | dev | test | uat | prod |
|---|---|---|---|---|---|
| Where the app comes from | Started inside the job / container | Deployed | Deployed | Deployed | Deployed |
| Throwaway test users | ✅ | ✅ | ✅ | ❓ ask | ❌ dedicated read-only account |
| Moves money | ✅ | ❓ sandbox? | ❓ | ❓ | ❌ never |
| Data reset | ✅ `/testData/seed` | ❌ | ❌ | ❌ | ❌ |
| Introspection | ✅ | ✅ | ✅ | ❓ | ❌ (contract test uses the source file) |
| Typical tag set | everything | `@smoke` `@regression` | `@regression` `@security` | `@smoke` `@critical` | `@smoke` (read-only) |
| Secrets | none (seed password) | GitHub **environment** secrets | same | same | same + **required reviewer** before the job runs |

**Safety guard:** the API helpers check `capabilities` *before* every write. For example, `api.pay()` throws "money movement is not allowed in prod" if `allowMoneyMovement` is false. So a mistagged test fails safely instead of doing damage.

**Blocker for real environments (CON-05):** the frontend calls `http://localhost:<port>` for the API, hard-coded. Before dev/test/uat/prod can be tested through the UI, the app needs a configurable API address. The API tests aren't affected; they use `apiUrl` from the settings file.

---

## 4. Running locally with Docker (the easy path)

### 4.1 What the user does
```bash
docker compose -f docker/docker-compose.yml up --build --abort-on-container-exit --exit-code-from cypress
```
That's wrapped in package scripts so day-to-day it's just:
```bash
yarn docker:test                         # everything blocking
TAGS=@smoke yarn docker:test             # one set
TAGS="@api+@regression" yarn docker:test
yarn docker:open                         # optional: interactive runner (needs a display; documented in README)
```
Results land in `cypress/results/`, `cypress/screenshots/` and `cypress/videos/` on your machine.

### 4.2 How it's built

```mermaid
flowchart LR
  subgraph net["shared network namespace (localhost)"]
    APP["app container<br/>• yarn db:seed:dev<br/>• built frontend :3000 (yarn start:ci)<br/>• API :3001 (NODE_ENV=test)"]
    CY["cypress container<br/>cypress/included:16.x<br/>network_mode: service:app<br/>runs specs headless in Chrome"]
  end
  CY -- "http://localhost:3000 / :3001" --> APP
```

**Why it's shaped like this:**
- **Cypress shares the app container's network** (`network_mode: "service:app"`). The app's browser code calls `http://localhost:3001` and the API only allows requests from `http://localhost:3000` (CON-05). Inside the Cypress container, `localhost` therefore has to *be* the app. Separate networks would break sign-in and every API call.
- **Built frontend, not the dev server.** The image runs `yarn build`, and the container serves it with `yarn start:ci` (as the existing upstream CI does): faster, and no live reloading mid-test.
- **Fresh data every start.** The container runs `yarn db:seed:dev` before starting, and `/testData/seed` is available because `NODE_ENV=test`.
- **Linux `node_modules` inside the image.** Your Mac's `node_modules` was built for macOS and can't be shared, so the image installs its own with `yarn install --frozen-lockfile`.
- **Pinned versions.** Base image `cypress/browsers:22.20.0` (Node 22.20.0, the same as `.nvmrc` and the existing CI). The Cypress image version matches `package.json`.
- **Health check.** The app container is "healthy" only when both `:3000` and `:3001` respond; Cypress waits for that.

**One-time setup:** install Docker Desktop. Nothing else: no Node, no Yarn, no Cypress on the host.

---

## 5. Test data strategy

This section goes in the README, as the baseline requires.

| Rule | How |
|---|---|
| **Every test makes its own data** | `beforeEach` creates fresh users (`qa_<runId>_<n>`) through the API, with exactly the balance and bank accounts the test needs. No test depends on another or on run order. |
| **Seeded users are read-only** | The 5 seeded users (password from `SEED_DEFAULT_USER_PASSWORD`) are only used to *read* feeds. Nothing changes them. |
| **Reset by environment, not by test** | Each local container starts from the seed file. We **don't** reset the database in `beforeEach`: with fresh users per test it isn't needed, and a reset would wipe data out from under other tests sharing the same app. |
| **Safe to repeat** | Unique usernames mean a re-run never collides with leftovers. Soft deletes leave records behind, but they belong to throwaway users. |
| **Cleanup** | Not needed locally (the container is thrown away). In shared environments, a scheduled job deletes `qa_*` users once that's allowed (question for the company). |
| **Giving test users money** | Locally: `POST /users` with a `balance`. That only works because of **DEF-05**, so it lives in **one** helper (`api.createUser`). When DEF-05 is fixed, only that helper changes, e.g. to a test-data endpoint or a funded test account. |

---

## 6. GitHub Actions

### 6.1 One workflow, four triggers

| Trigger | Runs | Environment | Blocking? |
|---|---|---|---|
| **Pull request** | API `@smoke` + `@contract`, then UI `@smoke` | local (in the job) | ✅ yes |
| **Push to main** | API `@regression` + UI `@regression` | local | ✅ yes |
| **Nightly (schedule)** | Everything, plus `@known-defect` as a report-only job, plus one shuffled-order run | local | Report |
| **Manual (`workflow_dispatch`)** | Your choice of inputs ↓ | Your choice | – |

### 6.2 Manual run inputs
```yaml
on:
  workflow_dispatch:
    inputs:
      environment: { type: choice, options: [local, dev, test, uat, prod], default: local }
      suite:       { type: choice, options: [api, ui, both], default: both }
      tags:        { type: string, default: "@regression", description: "e.g. @smoke, @security, @payments+@critical" }
      shards:      { type: choice, options: ["1","2","4","6","8"], default: "4", description: "UI parallel machines" }
      browser:     { type: choice, options: [chrome], default: chrome }   # more browsers later
      include_known_defects: { type: boolean, default: false }
```
- `environment` picks the settings file **and** a GitHub *Environment* (`dev`, `uat`, `prod` …). That gives per-environment secrets, and for `prod` a **required reviewer** before anything runs.
- `environment: local` starts the app inside each job.

### 6.3 Job layout

```mermaid
flowchart LR
  B["build<br/>install + yarn build<br/>cache deps + build/"] --> API["api<br/>1 job<br/>(fast, no browser UI)"]
  B --> P["plan<br/>turns shards into a matrix"] --> UI1["ui shard 1"] & UI2["ui shard 2"] & UIn["ui shard N"]
  API --> R["report<br/>merge results → job summary"]
  UI1 & UI2 & UIn --> R
```

- **API first, and fast fail:** the API job runs alongside the UI shards, but on pull requests the UI shards start only if API smoke passes. A broken API means the UI is never tested pointlessly.
- **Build once:** the `build` job saves `node_modules` (via the yarn cache) and the `build/` folder as artifacts. Every shard downloads them instead of rebuilding.
- **Each UI shard runs its own copy of the app (local environment).** The app stores data in **one JSON file**, so shards sharing an app would trip over each other. One app per shard keeps them isolated, as the upstream CI does.
- **Artifacts:** screenshots and videos only on failure; JUnit/JSON results always; merged into a GitHub **job summary** table (passed, failed, flaky, slowest specs).

### 6.4 Housekeeping before our workflow goes in
- **Disable or remove the inherited upstream workflows:** `main.yml`, `add_issue_to_triage_board.yml`, `merge-develop-into-flake-demo.yml` and `triage_new_comment_workflow.yml`. They record to Cypress's own Cloud project and project boards.
- **Replace `projectId: "7s5okt"`** (CON-08) only if we adopt Cypress Cloud.

---

## 7. Sharding, workers and container sizing (UI)

### 7.1 How Cypress parallelizes
- One Cypress process runs **one browser** and runs specs **one after another**.
- Tests within a spec run in order, each in a fresh, isolated browser state.
- Parallelism comes from **more processes**, i.e. shards. Each shard is a separate GitHub job (a fresh VM) with its own app and its own Chrome.
- **"User sessions per worker":** each test signs in as its own throwaway user, so a shard handles many users *sequentially*: one active browser session at a time. Running 2+ Cypress processes in one container is possible (each needs its own virtual display and its own app ports), but we start with **1 Cypress process per shard** and only change that if measurements justify it.

### 7.2 Splitting specs across shards

| Option | Cost | How | When |
|---|---|---|---|
| **A. `cypress-split`** (community plugin) | Free | `SPLIT=<total> SPLIT_INDEX=<n>`; can balance using a saved timings file | **Default.** Confirm Cypress 16 compatibility when we build. |
| **B. Cypress Cloud `--parallel`** | Paid plan for real use | `--record --parallel --group ui`; Cloud balances by history and adds Test Replay, flake tracking and spec prioritization | If the company has, or buys, Cloud (open question) |

### 7.3 Sizing (starting point; adjust after measuring)

| Item | Estimate | Basis |
|---|---|---|
| App (API + built frontend) | ~0.5–1 GB RAM | Node + Express + JSON database |
| Cypress + Chrome (headless) | ~1.5–2.5 GB RAM, 1–2 CPUs | Typical headless Chrome under Cypress |
| **Per-shard total** | **~3–4 GB RAM, 2 CPUs** | Fits a standard GitHub-hosted Linux runner. *Confirm current runner specs for our plan type.* |
| API job | ~1–1.5 GB | No browser rendering needed beyond Cypress's own |

**Run-time targets:**

| Run | Target |
|---|---|
| API full regression | < 3 min on 1 job |
| UI smoke | < 5 min |
| UI full regression | < 10 min wall-clock |

Estimate: ~51 UI tests at ~10–20 s each ≈ 10–15 min of serial run time. 4 shards ≈ 3–4 min of tests, plus ~2 min of start-up per shard.

**How we decide the shard count:**
1. Run the full UI suite on 1 shard and record each spec's time.
2. Set shards = total time ÷ target, then round up.
3. Re-check monthly. Too many shards wastes start-up time; ~2 min of setup per shard is the floor.
4. Watch memory in the job logs. If Chrome runs out (crashes, "Aw, Snap"), use a bigger runner before adding shards.

---

## 8. Quality gates that keep tests stable

| Gate | How |
|---|---|
| No fixed waits | `cypress/no-unnecessary-waiting` lint rule, which fails CI |
| `data-test` selectors | `cypress/require-data-selectors` lint rule |
| Order independence | Nightly run with shuffled spec order; any test that fails only when shuffled is a bug in the test |
| Retries tell us something | `retries: { runMode: 2, openMode: 0 }` (already in config). A test that passes only on a retry is reported as **flaky** in the summary and fixed, not ignored. |
| Known defects don't block | `-@known-defect` in blocking runs; nightly report-only job shows them |
| Secrets | `cy.env()` for secrets, never `Cypress.expose()`; `log: false` on credential requests |
