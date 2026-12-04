# Test Automation Strategy: Q&A

How I'd approach automating the Cypress Real World App: what I'd ask first, what I'd automate first, what I'd leave out, and what worries me.

> **How to read this:** each section has **My answer** (my own position) and then **Supporting notes from the codebase**: specifics from the [codebase map](../codebase-map/README.md) that back the answer up. Notes marked _draft_ are suggestions still to be confirmed.

---

## At a glance

| Question | Short answer |
|---|---|
| 1. What would I ask, and what would I assume? | Learn the repo myself first (that's what the codebase maps are). Save my questions for things a repo can't tell me: real environments, access, third-party tools, undocumented limits. |
| 2. What goes first, and at which layer? | Cover as much as possible through the **API** in lower environments, then decide what's safe to run in production. Keep the UI for real user journeys. Leave notifications out of the UI suite, where they tend to be flaky. |
| 3. What's out of scope? | **Mobile web** and **cross-browser** for now. Add them once we know run times and which browsers our users actually use. |
| 4. What worries me most? | **Money movement** in real environments (cost, third-party vendors, compliance, legal) and the **access** that automation needs to run there. |

---

## 1. Questions before automating

**What would you ask the product owner, developers and security team before automating this app? What would you assume where nobody is available to answer?**

### My answer

What I'm doing here is what I'd do if nobody was available to answer: **get context from the repo first.** That's why I built the [technical map](../codebase-map/01-technical-map.md) and the [user flow map](../codebase-map/02-user-flows.md) before writing any tests.

My questions are for the things the repo **can't** answer, the ones about running this in a **real company and real environments**:

| Ask | About |
|---|---|
| 🔐 **Security team** | Security and access for real environments: which environments automation may touch, which accounts and credentials it can use, and how those are handled |
| 🧰 **Developers** | Third-party tools: what we use for payment processing and similar services, and how they behave outside local development |
| 📋 **Product owner** | Limits and rules that aren't documented anywhere: transaction limits, amounts, what counts as correct behavior |
| 🌍 **Everyone** | Anything else I couldn't learn from the repo that affects running tests in real environments |

**When nobody is available:** I assume the repo is the source of truth, build my understanding from the code (the maps), and write down every assumption so it can be checked later.

### Supporting notes from the codebase

Questions the code itself raises, which I'd want answered:

- **Product:** Should **rejecting** a money request move money? The code does today (see Risk 1 below). Is that a bug or intended?
- **Product:** What should happen when someone pays more than their balance? Today the app silently pulls the difference from their bank account; there's no "insufficient funds" message.
- **Product:** Is there meant to be a way to add or remove friends? The API supports it but the UI doesn't.
- **Developers:** Can test environments be reset the way local development is (`POST /testData/seed`)? Is that endpoint guaranteed to be switched off in production?
- **Security:** Which login provider is used in real environments: the built-in username/password, Auth0, Okta, Cognito or Google? That decides how tests log in.

**Assumptions I'm working with until someone confirms:**
- Local development with seeded data is a safe place to run anything.
- The behavior in the code is the expected behavior, except where it plainly contradicts what the UI tells the user (e.g. a "Reject" button that still pays).
- The four transaction states and four notification types in the code are the complete list.

---

## 2. Priorities and layering

**Which 4–6 scenarios or risks will you automate first across the API and the UI, and why? GraphQL, UI, or stubbed network? What will you deliberately not test through the browser?**

### My answer

- **API first.** Cover almost everything we can through the API in **lower environments**, then work out what we can't or shouldn't run in **production**. For example, transactions in production could have limits or be high risk, depending on the real-world setup.
- **UI for the journeys users actually take**, kept lean.
- **Not through the browser: notifications.** In the UI they tend to be flaky, especially when they don't persist. They're better checked at the API level.

### Supporting notes: draft first scenarios

_Draft, to be confirmed:_ a starting list that fits the answer above.

| # | Scenario | Why first | Layer |
|---|---|---|---|
| 1 | **Pay someone → both balances change correctly** | Money movement is the core risk | **API** for the balance math (`POST /transactions`), plus **one UI** happy path (D1) |
| 2 | **Request money → accept / reject → balances** | Exposes the reject-still-pays behavior | **API** (`PATCH /transactions/:id`) |
| 3 | **Users can't see or change each other's data** | Data isolation between users | **API** (e.g. `GET /users/:id` for another user should return 401; private transactions should stay out of the Everyone feed) |
| 4 | **Sign in / sign out / signed-out redirect** | Everything else depends on it | **UI** for one real login; **API or XState login** (`cy.loginByApi`) for every other test, to keep them fast |
| 5 | **Bank accounts: add / delete / validation** | Drives first-time setup and covers the GraphQL layer | **GraphQL** for create/delete; **UI** for form validation |
| 6 | **Feed error and empty states** | Hard to set up with real data | **Stubbed network** (`cy.intercept`) to force errors and empty lists |

**Kept out of the browser:**
- Notifications (as above).
- Balance arithmetic and validation edge cases, which are faster and more reliable through the API.
- Pagination limits.
- Search matching.

---

## 3. Out of scope

**What will you consciously leave out given the time limit, and why? Which of those would you test manually or explore?**

### My answer

| Left out for now | Why | When to bring it back |
|---|---|---|
| 📱 **Mobile web view** | The UI often looks and behaves differently on mobile, which raises the question of whether mobile needs its own separately managed test suite | Once that decision is made |
| 🌐 **Cross-browser** | Keep the suite simple and clean first | Once we know run times and which browsers our users actually use |

### Supporting notes from the codebase

Good candidates for **manual or exploratory** checks in the meantime:

- **Mobile:** the app already has a phone layout: an overlay menu, filters that open as bottom drawers, and a full-screen setup dialog (flow H2). A quick manual pass at 375 × 667 (`yarn cypress:open:mobile`) would catch obvious breakage.
- **Third-party logins** (Auth0, Okta, Cognito, Google) only run with real provider accounts. Check manually until we know which one matters.
- **API-only features** (friends, bank transfers): poke at them manually; they have no UI to automate.

---

## 4. Risks

**What worries you most about this app and its API? Think about authentication and session handling, data isolation between users, error handling, shared test data, and money-related behavior.**

### My answer

- 💰 **Money in real environments.** Transactions in real-world environments can be tricky, and they can **cost money**, including fees from third-party vendors.
- ⚖️ **Compliance and legal risk** in anything that touches payments.
- 🔑 **Access.** Letting automation run against an environment brings its own set of access questions: who and what is allowed in, with which credentials, and with what permissions.

### Supporting notes from the codebase

| Area | What the code shows | Severity |
|---|---|---|
| **Money** | **Rejecting a request still moves the money.** `updateTransactionById` in `backend/database.ts` pays out for any answer to a request, not just "accept". | 🔴 High |
| **Money** | Paying more than your balance silently creates a bank withdrawal and sets your balance to $0, with no warning to the user. | 🔴 High |
| **Auth / session** | A failed profile save signs the user out. The session is kept in a cookie plus `localStorage`, so log-out and expiry need checking in both places. | 🟠 Medium |
| **Auth / session** | `/testData` can reset or read the whole database with no login. It's limited to dev/test mode, and that limit has to hold everywhere else. | 🔴 High if exposed |
| **Data isolation** | Most routes check that you're logged in, but not all check that the record is **yours** (e.g. any logged-in user can request any transaction by its ID). | 🟠 Medium (needs testing) |
| **Shared test data** | All tests share one JSON database, and seeded users are reused. Tests that change balances can break each other unless the data is reset (`cy.task("db:seed")` / `POST /testData/seed`) or each test creates its own users. | 🟠 Medium |
| **Error handling** | When loading or saving data fails (feeds, bank accounts, notifications, transactions), the state machine moves to a "failure" state and **the user sees no message**. Stubbed-network tests (Scenario 6) are the way to pin this down. | 🟠 Medium |
