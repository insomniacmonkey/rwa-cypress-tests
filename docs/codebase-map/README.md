# Codebase Map

1. **[Technical map](01-technical-map.md)**: how the app is built. Architecture, frontend routes and state machines, every API endpoint, business rules, data model, existing test tooling.
2. **[User flow map](02-user-flows.md)**: every real thing a user can do (29 flows across 8 areas), each tied to its components, state machine, API call, backend function and `data-test` selectors.

Related documents:
- **[Automation plan](../automation-plan/README.md)**: what we'll automate (API first, then UI), mandatory baseline, infrastructure. Plus the **[defects and concerns](../defects/defects-and-concerns.md)** list.
- **[Test strategy Q&A](../test-strategy/test-strategy-qa.md)**: questions, priorities, scope and risks for automating this app.
- **[Cypress and GraphQL reference](../research/cypress-and-graphql-reference.md)**: the newest Cypress tools, Cypress test-writing practices and GraphQL best practices, with what each means for this repo.

Start with the flow overview diagram in the user flow map if you're planning tests.
