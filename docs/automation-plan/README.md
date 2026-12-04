# Automation Plan

The plan for automating the Cypress Real World App. **Nothing is built yet.** This is what we'll build, in order.

| # | Document | What's in it |
|---|---|---|
| 1 | [Mandatory baseline](01-mandatory-baseline.md) | The minimum that must be delivered, as a checklist tied to test IDs |
| 2 | [API plan](02-api-plan.md) | **Built first.** GraphQL contract / shape / error tests, every REST endpoint, full end-to-end system runs, security tests |
| 3 | [UI plan](03-ui-plan.md) | **Built second.** Every user flow except the "kept out of the browser" list, plus GraphQL network control and cross-layer checks |
| 4 | [Infrastructure](04-infrastructure.md) | Tags, environments (local → prod), one-command Docker runs, GitHub Actions, sharding and container sizing |
| – | [Defects and concerns](../defects/defects-and-concerns.md) | Everything wrong or worrying found so far, with evidence and the test that proves it |

**Background:** [codebase maps](../codebase-map/README.md) · [test strategy Q&A](../test-strategy/test-strategy-qa.md) · [Cypress and GraphQL reference](../research/cypress-and-graphql-reference.md)

## At a glance

| | API | UI |
|---|---|---|
| Planned tests | ~15 GraphQL, ~45 REST cases, 9 end-to-end runs, 12 security | 51 |
| Mandatory | GQL-01, 03, 04, 05, 06, 07, 08, 09, 10, 12 | CORE-01, AUTH-01, AUTH-02, GQL-01–03, XL-01, A11Y-01, A11Y-02 |
| Runs on | 1 job | N shards (start with 4, then measure) |
| Data | Fresh throwaway users per test | Same, created through the API before each test |

## Build order
1. Docker setup and environment settings (local) · tag plugin · lint rules
2. API helper layer (client, factories, environment guard)
3. GraphQL suite → REST suite → end-to-end runs → security suite
4. UI helper layer (`loginSession`, `aliasGraphQL`)
5. UI mandatory tests → the rest of UI coverage
6. GitHub Actions workflow (build → API → UI shards → report)
7. Measure run times → set the shard count → write the README (including the data strategy)

## Open questions for the company
- Cypress Cloud plan? Decides between `cypress-split` and Cloud `--parallel`, and whether we get Test Replay, flake tracking, UI Coverage and accessibility reports.
- Can dev, test and uat environments create throwaway users? Is payment processing sandboxed there?
- Which sign-in provider do real environments use?
- When will the frontend's API address be configurable (CON-05)? Real-environment UI runs depend on it.
- Product decisions: what should reject (DEF-01) and overspending (DEF-09) do?
