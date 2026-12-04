# Mandatory Baseline

This is the **minimum** that must be delivered. Everything here is **mandatory**, including the items the brief labels "Bonus". The full plans go well beyond it.

Each line names the planned test(s) that satisfy it, so nothing can be missed. Tick a box when its test is written **and passing, or failing for a logged defect**.

**Status (2026-12-04):**
- Part 2 is complete, bonus items included.
- Part 3 is complete, bonus items included, except the shuffled-order run, which comes with GitHub Actions.
- Not started: the API end-to-end runs, Docker, GitHub Actions and sharding.

---

## Part 2 · GraphQL API tests (in Cypress, same runner and config as the UI)

### Required
- [x] **Explore the schema first.**
  - Done 2026-12-04: introspection + `backend/graphql/schema.graphql`; see [API plan §1](02-api-plan.md#1-what-the-api-looks-like-explored-2026-12-04).
- [x] **Schema validation**: at least one contract test that would catch a breaking change. → **API-GQL-01** (+ API-GQL-02). Written up in the [API tests README §4](../../cypress/tests/api/README.md#4-the-schema-contract-test-api-gql-01-02).
  - [x] State **how the schema was obtained**: the live introspection query via `cy.request`, plus the repo's `schema.graphql` file.
  - [x] State **what it catches**: removed or renamed operations and fields, changed types, nullability changes that break clients, new required arguments.
  - [x] State **what it doesn't catch**: behavior, authorization, data formats.
- [x] **Happy path with shape checks**: types, required fields and nullability, not just "200".
  - [x] Query → **API-GQL-03** (`listBankAccount`)
  - [x] Mutation → **API-GQL-04** (`createBankAccount`)
  - [x] Safe to run repeatedly: fresh throwaway user per test (soft delete means real cleanup isn't possible; isolation makes it unnecessary).
- [x] **Edge or error conditions**: at least two; **all four are planned**, each stating expected vs actual:
  - [x] No session → **API-GQL-07a** (passes) and **API-GQL-07b** (actual ≠ expected: DEF-07)
  - [x] Invalid field → **API-GQL-08** (matches)
  - [x] Missing required arguments → **API-GQL-09** (matches)
  - [x] Invalid values → **API-GQL-10a** (type error matches) and **API-GQL-10b** (format rules missing: DEF-08)

### Bonus (treated as mandatory)
- [x] **One user seeing or changing another's data** → **API-GQL-06** (can't see: expected to pass) and **API-GQL-12** (can delete: DEF-03)
- [x] **What delete actually does, and whether the list reflects it** → **API-GQL-05** (soft delete, still listed with `isDeleted: true`) + **API-GQL-13**
- [x] **Security / reliability note with evidence** → [defects-and-concerns.md](../defects/defects-and-concerns.md): DEF-02, DEF-07, DEF-15, CON-01–04, backed by API-SEC-01, 08–11

---

## Part 3 · UI tests (in Cypress)

### Required
- [x] **Core journey**: sign in → add bank account **through the UI** → send a payment to another user → verify where the app shows it (Mine feed, transaction detail, drawer balance). → **UI-CORE-01** ([UI tests README](../../cypress/tests/ui/README.md))
- [x] **Failed sign-in** → **UI-AUTH-01**
- [x] **Session reuse with `cy.session`** → **UI-AUTH-02** (used by every non-auth UI test)
- [x] **GraphQL network control** with `cy.intercept` on `/graphql`, saying what the UI *should* do in each case:
  - [x] Alias by operation name + assert what the UI sent → **UI-GQL-01**
  - [x] Forced GraphQL error (200 + `errors` array) + assert what the UI shows → **UI-GQL-02a/b** (DEF-10, confirmed)
  - [x] Forced network failure + assert what the UI shows → **UI-GQL-03** (DEF-10, confirmed)
- [x] **Cross-layer check** → **UI-XL-01** (UI → GraphQL); also UI-XL-02, 03, 04
- [x] **Stable, independent tests**:
  - [x] Locators are `data-test` or role-based only (lint-enforced)
  - [x] Retry-ability instead of fixed waits: no `cy.wait(ms)` (lint-enforced)
  - [x] A clear test-data strategy ([infrastructure §5](04-infrastructure.md#5-test-data-strategy))
  - [ ] Each test runs on its own and in any order (`it.only` check + nightly shuffled run)
    - Done: `.only` is a lint error, and every passing UI test was run alone and passed (2026-12-04).
    - Still to do: the shuffled-order run, which comes with the GitHub Actions work.
  - [x] **README explains how data is controlled and reset** → [UI tests README §4](../../cypress/tests/ui/README.md#4-test-data-how-its-controlled-and-reset)

### Bonus (treated as mandatory)
- [x] **Accessibility**:
  - [x] Automated axe scan on a key page → **UI-A11Y-01a–c** (DEF-16)
  - [x] One keyboard-only path through a core flow → **UI-A11Y-02a** (sign-in, passes); **UI-A11Y-02b** (payment, DEF-17)
- [x] **Custom commands / helper layer**, and **where we stop abstracting** → [UI plan §5](03-ui-plan.md#5-helper-layer-and-where-we-stop-abstracting)
- [x] **Seed state through the API** (`cy.request`) so UI tests stay fast → every UI test's setup

---

## Also mandatory (from this project's own requirements)
- [x] **Defects and concerns list**, kept up to date → [defects-and-concerns.md](../defects/defects-and-concerns.md)
- [x] **API first**, then UI
- [ ] **Full end-to-end system runs through the API** → API-E2E-01 to 09
- [x] **Tags** for layer, suite, feature, environment and status; runnable as sets → [infrastructure §2](04-infrastructure.md#2-tags)
- [x] **Multi-environment ready**: local, dev, test, uat, prod settings files; only `@local` used today → [infrastructure §3](04-infrastructure.md#3-environments)
- [ ] **Runs locally in Docker with one command** → [infrastructure §4](04-infrastructure.md#4-running-locally-with-docker-the-easy-path)
- [ ] **GitHub Actions**: manual runs choosing environment, suite, tags and shards → [infrastructure §6](04-infrastructure.md#6-github-actions)
- [ ] **UI sharding with measured run times and container sizing** → [infrastructure §7](04-infrastructure.md#7-sharding-workers-and-container-sizing-ui)
