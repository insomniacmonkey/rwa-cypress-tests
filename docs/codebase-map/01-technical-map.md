# Technical Map: Cypress Real World App (RWA)

A Venmo-style payments demo app: users send money, request money, like and
comment on transactions, manage bank accounts and read notifications. This copy
(`rwa-cypress-tests`) is the app with its shipped Cypress specs removed, so
`cypress/tests/ui` and `cypress/tests/api` are empty and ready for new tests.

> Mapped on 2026-12-04 from the source in this folder. The sibling folder
> `../cypress-realworld-app` is the same app with the original specs still in it.

---

## 1. The big picture

```mermaid
flowchart LR
  subgraph Browser["Browser · localhost:3000 (Vite + React 18)"]
    UI["React components<br/>src/components"]
    C["Containers (pages)<br/>src/containers"]
    M["XState machines<br/>src/machines"]
    UI --> C --> M
  end
  subgraph API["API · localhost:3001 (Express + ts-node)"]
    R["REST routers<br/>backend/*-routes.ts"]
    G["GraphQL<br/>backend/graphql"]
    A["Passport session auth<br/>backend/auth.ts"]
    D["database.ts<br/>(all business logic)"]
    R --> D
    G --> D
    A --> D
  end
  DB[("data/database.json<br/>lowdb JSON file")]
  M -- "axios, cookie session" --> R
  M -- "POST /graphql (bank accounts)" --> G
  D --> DB
```

| Layer | Tech | Where |
|---|---|---|
| UI | React 18, Material UI 5, Formik + Yup forms, react-virtualized lists | `src/components`, `src/containers` |
| Client state | XState 4 state machines (one per feature) | `src/machines` |
| Routing | React Router 5, shared `history` object | `src/containers/App.tsx`, `PrivateRoutesContainer.tsx`, `src/utils/historyUtils.ts` |
| HTTP | axios with credentials (session cookie) | inside each machine's `services` |
| API | Express 4, express-validator, express-paginate | `backend/app.ts`, `backend/*-routes.ts`, `backend/validators.ts` |
| GraphQL | graphql-http, schema file + resolvers (bank accounts only) | `backend/graphql/` |
| Auth | Passport local strategy + express-session cookie; optional Auth0 / Okta / Cognito / Google JWT | `backend/auth.ts`, `backend/helpers.ts` |
| Data | lowdb writing to a JSON file, user search via Fuse.js | `backend/database.ts`, `data/` |
| Shared types | TypeScript models used by both sides | `src/models` |
| Seed data | Faker-generated users and transactions | `scripts/generateSeedData.ts`, `data/database-seed.json` |

---

## 2. How it starts

`yarn dev` runs two processes side by side:

1. **Seed**: `predev` copies `data/database-seed.json` over `data/database.json`, so every start begins from a known state.
2. **Frontend**: `vite` serves `src/index.tsx` on port **3000**.
3. **Backend**: `nodemon` + `ts-node` run `backend/app.ts` on port **3001**.

Key settings in `.env`: 5 seeded users, page size 10, and every seeded user's password is `s3cret`.

Other start modes: `dev:auth0`, `dev:okta`, `dev:cognito`, `dev:google` (third-party login), `start:empty` (empty database), `start:ci` (test mode).

---

## 3. Frontend structure

### Entry and auth gate

- `src/index.tsx` mounts `<App/>` inside the router and MUI theme. (`index.auth0.tsx`, `index.okta.tsx` etc. are alternate entries for each login provider.)
- `src/containers/App.tsx` reads the **auth machine**:
  - **Logged out**: only `/signin` and `/signup`; every other URL redirects to `/signin`.
  - **Logged in**: renders `PrivateRoutesContainer`.
  - Always renders `AlertBar` (snackbar messages).
- The auth state is saved to `localStorage["authState"]`, so a page refresh keeps you signed in. In Cypress, `window.authService` is exposed for programmatic login.

### Page routes (logged in): `src/containers/PrivateRoutesContainer.tsx`

| URL | Container | What it shows |
|---|---|---|
| `/` | `TransactionsContainer` → `TransactionPublicList` | "Everyone" feed |
| `/contacts` | `TransactionsContainer` → `TransactionContactsList` | "Friends" feed |
| `/personal` | `TransactionsContainer` → `TransactionPersonalList` | "Mine" feed |
| `/transaction/new` | `TransactionCreateContainer` | 3-step pay / request wizard |
| `/transaction/:id` | `TransactionDetailContainer` | One transaction: like, comment, accept / reject |
| `/bankaccounts` | `BankAccountsContainer` | Bank account list |
| `/bankaccounts/new` | `BankAccountsContainer` → `BankAccountForm` | Add bank account |
| `/notifications` | `NotificationsContainer` | Unread notifications |
| `/user/settings` | `UserSettingsContainer` | Profile form |

Wrapped around every logged-in page:

- `MainLayout` = `NavBar` (logo, **New** button, bell with unread count) + `NavDrawer` (name, username, balance, links, Logout) + `Footer`.
- `UserOnboardingContainer`: a modal that opens whenever the user has **no bank accounts**.

### State machines: `src/machines`

Most data machines are built from one factory, `dataMachine.ts` (states: idle → loading → success/failure, plus creating / updating / deleting). Each feature passes in its own fetch/create/update/delete services.

| Machine | Purpose | Talks to |
|---|---|---|
| `authMachine` | signup, login, logout, profile update, third-party logins | `POST /users`, `POST /login`, `POST /logout`, `GET /checkAuth`, `PATCH /users/:id` |
| `publicTransactionsMachine` | Everyone feed | `GET /transactions/public` |
| `contactsTransactionsMachine` | Friends feed | `GET /transactions/contacts` |
| `personalTransactionsMachine` | Mine feed | `GET /transactions` |
| `transactionFiltersMachine` | date range + amount range filter state | (local only) |
| `usersMachine` | user list + search in the new-transaction wizard | `GET /users`, `GET /users/search?q=` |
| `createTransactionMachine` | wizard steps: pick user → amount → done | `POST /transactions` |
| `transactionDetailMachine` | load one transaction, like, comment, accept/reject | `GET/PATCH /transactions/:id`, `POST /likes/:id`, `POST /comments/:id` |
| `bankAccountsMachine` | list / create / delete bank accounts | `POST /graphql` |
| `notificationsMachine` | list unread, mark as read | `GET /notifications`, `PATCH /notifications/:id` |
| `userOnboardingMachine` | onboarding modal steps | (local only) |
| `drawerMachine` | side drawer open/closed, desktop vs mobile | (local only) |
| `snackbarMachine` | success/error toasts | (local only) |

---

## 4. Backend structure

`backend/app.ts` wires, in order: CORS for port 3000 → body parsing → session → Passport → pagination → `/testData` (dev/test only) → auth routes → optional provider JWT check → GraphQL → REST routers.

Every router except sign-up, login and `/users/profile/:username` uses `ensureAuthenticated` (`backend/helpers.ts`) and validates inputs with `validateMiddleware` + rules from `backend/validators.ts`.

### API reference

| Method + path | File | Used by the UI? | Notes |
|---|---|---|---|
| `POST /login` | `auth.ts` | ✅ sign in | `remember: true` makes the cookie last 30 days |
| `POST /logout` | `auth.ts` | ✅ logout | destroys session |
| `GET /checkAuth` | `auth.ts` | ✅ profile refresh | 401 when logged out |
| `POST /users` | `user-routes.ts` | ✅ sign up | no auth needed |
| `GET /users` | `user-routes.ts` | ✅ wizard user list | excludes yourself |
| `GET /users/search?q=` | `user-routes.ts` | ✅ wizard search | Fuse.js over first/last name, username, email, phone |
| `GET /users/:userId` | `user-routes.ts` | ✅ profile refresh | 401 unless it's your own id |
| `PATCH /users/:userId` | `user-routes.ts` | ✅ user settings | |
| `GET /users/profile/:username` | `user-routes.ts` | ❌ API only | public: name + avatar |
| `GET /transactions` | `transaction-routes.ts` | ✅ Mine feed | paginated, filterable |
| `GET /transactions/contacts` | `transaction-routes.ts` | ✅ Friends feed | |
| `GET /transactions/public` | `transaction-routes.ts` | ✅ Everyone feed | page 1 puts up to 5 contact transactions first |
| `POST /transactions` | `transaction-routes.ts` | ✅ pay / request | body has `transactionType: payment \| request` |
| `GET /transactions/:id` | `transaction-routes.ts` | ✅ detail | |
| `PATCH /transactions/:id` | `transaction-routes.ts` | ✅ accept / reject | |
| `GET /likes/:transactionId` | `like-routes.ts` | ❌ API only | |
| `POST /likes/:transactionId` | `like-routes.ts` | ✅ like | |
| `GET /comments/:transactionId` | `comment-routes.ts` | ❌ API only | |
| `POST /comments/:transactionId` | `comment-routes.ts` | ✅ comment | |
| `GET /notifications` | `notification-routes.ts` | ✅ | unread only |
| `POST /notifications/bulk` | `notification-routes.ts` | ❌ API only | |
| `PATCH /notifications/:id` | `notification-routes.ts` | ✅ dismiss | `isRead: true` |
| `GET/POST/DELETE /bankAccounts…` | `bankaccount-routes.ts` | ❌ API only | the UI uses GraphQL instead |
| `POST /graphql` | `graphql/` | ✅ bank accounts | `listBankAccount`, `createBankAccount`, `deleteBankAccount` |
| `GET /graphql` | `gql-playground-routes.ts` | dev tool | GraphQL Playground |
| `GET /contacts/:username`, `POST /contacts`, `DELETE /contacts/:id` | `contact-routes.ts` | ❌ API only | no UI to add or remove friends |
| `GET /bankTransfers` | `banktransfer-routes.ts` | ❌ API only | |
| `POST /testData/seed`, `GET /testData/:entity` | `testdata-routes.ts` | test helper | reset DB / read any table |

### Business rules (all in `backend/database.ts`)

- **Amounts** are entered in dollars and stored in **cents** (`amount * 100`).
- **Paying someone** (`createTransaction`): the sender is debited, the receiver credited, status goes straight to `complete`, and the receiver gets a "payment received" notification.
  - If the sender's balance is too low, a **bank-transfer withdrawal** covers the gap and their balance resets to 0 (`debitPayAppBalance`).
- **Requesting money**: status `pending`, `requestStatus: pending`, receiver gets a "payment requested" notification.
- **Answering a request** (`updateTransactionById`): money moves from the person who was asked to the requester, status → `complete`, and the requester is notified.
  - ⚠️ This runs for **both accept and reject**: it checks only that the transaction *is* a request, not which answer was given. So rejecting a request still moves the money. Worth a test.
- **Privacy**: a new transaction takes the sender's **default privacy level** (public / contacts / private) from their settings. There is no per-transaction privacy picker in the UI. The Everyone feed shows only `public` transactions.
- **Likes and comments** notify both people on the transaction. (The `if` that was meant to skip notifying yourself is always true, so both get notified.)
- **Bank accounts** are soft-deleted (`isDeleted: true`) and stay in the list marked "(Deleted)".

### Data model: `data/database.json`

```mermaid
erDiagram
  USER ||--o{ BANKACCOUNT : owns
  USER ||--o{ CONTACT : "has friends"
  USER ||--o{ TRANSACTION : "sends / receives"
  TRANSACTION ||--o{ LIKE : has
  TRANSACTION ||--o{ COMMENT : has
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ BANKTRANSFER : has
  TRANSACTION ||--o| BANKTRANSFER : "may trigger"
```

Seed contents: 5 users, 600 transactions, 5 bank accounts, 15 contacts, 10 likes, 10 comments, 40 notifications.
Seeded usernames: `Heath93`, `Arvilla_Hegmann`, `Dina20`, `Reyes.Osinski`, `Judah_Dietrich50` (password `s3cret`).

---

## 5. Testing infrastructure already in place

| Piece | Where | Notes |
|---|---|---|
| Cypress config | `cypress.config.ts` | e2e + component testing, code coverage, DB tasks |
| Custom commands | `cypress/support/commands.ts` | `getBySel`, `getBySelLike`, `login`, `loginByApi`, `loginByXstate`, `logoutByXstate`, `switchUserByXstate`, `createTransaction`, `nextTransactionFeedPage`, `pickDateRange`, `setTransactionAmountRange`, `database`, `visualSnapshot` |
| Provider login commands | `cypress/support/auth-provider-commands/` | Auth0, Okta, Cognito, Google |
| Component tests | `src/**/*.cy.tsx` | `AlertBar`, `SignInForm`, `TransactionDateRangeFilter`, `TransactionTitle`, `TransactionsContainer` |
| Unit tests (Vitest) | `src/__tests__`, `src/utils/__tests__` | database functions and utilities |
| Selectors | `data-test="…"` on almost every interactive element | listed per flow in [02-user-flows.md](02-user-flows.md) |
