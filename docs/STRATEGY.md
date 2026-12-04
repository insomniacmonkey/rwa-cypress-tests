# Test Strategy (one page)

Cypress Real World App · My answers were written before any test code (prompt #3, 11:12 AM, in the [longer Q&A with codebase evidence](test-strategy/test-strategy-qa.md)). This one-page version was condensed from it at the end. The scenarios in §2 are the ones that were built.

## 1. Questions, and what I assume without answers

I learned the repo myself first (the [codebase maps](codebase-map/README.md)) and saved my questions for what a repo can't tell me:

- **Security team:**
  - Which real environments may automation touch?
  - With which accounts and credentials?
  - How are those handled?
- **Developers:**
  - Which third-party tools are behind payments?
  - How do they behave outside local development?
- **Product owner:**
  - What are the undocumented limits (amounts, transaction caps)?
  - What counts as correct, for example rejecting a request?

**Assumptions when nobody can answer:** the repo is the source of truth, and "what a reasonable user expects" is the spec. Every assumption is written down. Where the app falls short, the test asserts the correct behavior and is tagged `@known-defect`.

## 2. Priorities and layering (automated first)

| #   | Scenario / risk                                                                       | Layer                            | Why first                                                                       |
| --- | ------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------- |
| 1   | **Schema contract + bank account query/mutation shapes**                              | GraphQL                          | A breaking API change hits every client. This is the cheapest, fastest check.   |
| 2   | **One user seeing or changing another's data**                                        | GraphQL + REST                   | Highest impact: privacy and money                                               |
| 3   | **Core money journey:** sign in → add bank → pay → see it in feed, detail and balance | UI (data seeded through the API) | The one path that must never break                                              |
| 4   | **The UI when GraphQL or the network fails**                                          | UI with **stubbed** responses    | GraphQL errors arrive as HTTP 200, so the UI can silently treat them as success |
| 5   | **UI and API agree** (create in one, verify in the other)                             | UI + GraphQL/REST                | Catches gaps between what the screen shows and what's stored                    |
| 6   | **Accessibility:** axe scan + keyboard-only paths                                     | UI                               | Cheap to add, and catches real exclusion                                        |

**Not through the browser:**

- Notifications: flaky in a UI, especially when they don't persist.
- Balance arithmetic, validation edge cases, pagination limits and search rules: faster and more reliable through the API.

## 3. Out of scope (for now)

- **Mobile web:** it raises a separate question, whether mobile needs its own suite.
- **Cross-browser:** keep the suite simple first; add browsers once we know run times and what users actually use.
- **Third-party sign-in:** needs real provider accounts.
- **Explore manually:** mobile layout, other browsers, notifications and visual polish.

## 4. Risks that worry me most

- **Money in real environments:** cost, third-party vendor fees, compliance and legal risk. Payment tests stay in lower environments unless payments are sandboxed.
- **Access for automation:** who and what may run where, with which credentials.
- **Authentication and session:** state lives in a cookie _and_ localStorage. GraphQL with no session leaks an internal error instead of a clear auth error.
- **Data isolation:**
  - Other users' password hashes are returned.
  - Any user can delete another user's bank account.
  - Any user can open any transaction by ID (from code review; not tested yet).
- **Error handling:** the UI swallows GraphQL and network errors and shows misleading empty states.
- **Shared test data:**
  - The database is a JSON file kept in memory. Tests share one app instance, and delete is a soft delete.
  - **Mitigation:** every test makes its own throwaway users through the API and never changes seeded users.
- **Money behavior** (from code review; these need the API end-to-end tests, which were cut):
  - Rejecting a request still moves money.
  - Sign-up accepts any starting balance.
  - Overspending silently withdraws from the bank.

Evidence for each is in the [defects and concerns list](defects/defects-and-concerns.md).
