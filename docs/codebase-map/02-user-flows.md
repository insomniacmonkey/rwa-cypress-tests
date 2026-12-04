# User Flow Map: Cypress Real World App

Every real thing a person can do in the app's UI, with the code behind it.
Each flow lists the **URL**, the **steps**, the **code it runs through** (UI → state machine → API → backend logic) and the **`data-test` selectors** to drive it in Cypress.

Read [01-technical-map.md](01-technical-map.md) first for how the layers fit together.

**Legend:** 🟢 main flow · 🟡 alternate or edge path · 🔴 error or validation path · ⚠️ surprising behavior worth a test

---

## Flow overview

```mermaid
flowchart TD
  Start([Visit app]) --> Auth{Signed in?}
  Auth -- no --> SignIn["A2 Sign in"]
  SignIn <--> SignUp["A1 Sign up"]
  SignIn --> HasBank{Has a bank account?}
  Auth -- yes --> HasBank
  HasBank -- no --> Onboard["B1 Onboarding wizard"]
  Onboard --> Home
  HasBank -- yes --> Home["C Home feeds<br/>Everyone · Friends · Mine"]
  Home --> Filter["C4–C5 Filter / scroll"]
  Home --> Detail["D5–D8 Transaction detail<br/>like · comment · accept · reject"]
  Home --> New["D1–D4 New transaction<br/>pay · request"]
  New --> Detail
  Home --> Notif["E Notifications"]
  Notif --> Detail
  Home --> Bank["F Bank accounts"]
  Home --> Settings["G User settings"]
  Home --> Logout["A4 Logout"] --> SignIn
```

| # | Flow | URL | Type |
|---|---|---|---|
| A1 | Sign up | `/signup` | 🟢 |
| A2 | Sign in | `/signin` | 🟢 |
| A3 | Sign in / sign up errors | `/signin`, `/signup` | 🔴 |
| A4 | Log out | any page | 🟢 |
| A5 | Stay signed in / get bounced to sign in | any URL | 🟡 |
| A6 | Sign in with Auth0 / Okta / Cognito / Google | `/` | 🟡 config-only |
| B1 | First-time onboarding (add first bank account) | any page | 🟢 |
| C1 | Browse "Everyone" feed | `/` | 🟢 |
| C2 | Browse "Friends" feed | `/contacts` | 🟢 |
| C3 | Browse "Mine" feed | `/personal` | 🟢 |
| C4 | Load more by scrolling | any feed | 🟡 |
| C5 | Filter feed by date range / amount range | any feed | 🟢 |
| C6 | Empty feed → create a transaction | any feed | 🟡 |
| D1 | Send a payment | `/transaction/new` | 🟢 |
| D2 | Request money | `/transaction/new` | 🟢 |
| D3 | Search for a person to pay | `/transaction/new` | 🟢 |
| D4 | After creating: go home or create another | `/transaction/new` | 🟡 |
| D5 | Accept a money request | `/transaction/:id` | 🟢 |
| D6 | Reject a money request | `/transaction/:id` | 🟢 ⚠️ |
| D7 | Like a transaction | `/transaction/:id` | 🟢 |
| D8 | Comment on a transaction | `/transaction/:id` | 🟢 |
| E1 | See notifications (bell count + list) | `/notifications` | 🟢 |
| E2 | Dismiss a notification | `/notifications` | 🟢 |
| F1 | View bank accounts | `/bankaccounts` | 🟢 |
| F2 | Add a bank account | `/bankaccounts/new` | 🟢 🔴 |
| F3 | Delete a bank account | `/bankaccounts` | 🟢 |
| G1 | Edit profile and default privacy | `/user/settings` | 🟢 🔴 |
| H1 | Navigate with the side drawer / top bar | any page | 🟢 |
| H2 | Use the app on a phone-sized screen | any page | 🟡 |

---

## A. Account and access

### A1 · Sign up 🟢
**URL:** `/signup` (link "Don't have an account? Sign Up" on `/signin`)

1. Enter first name, last name, username, password, confirm password.
2. Click **Sign Up** → account is created → you land back on `/signin` to log in.

| Layer | Code |
|---|---|
| UI | `src/components/SignUpForm.tsx` (Formik + Yup) |
| Machine | `authMachine` `SIGNUP` → `signup` state → `performSignup` → back to `unauthorized` |
| API | `POST /users` (`backend/user-routes.ts`, no login needed) |
| Backend | `createUser` in `backend/database.ts` (hashes password with bcrypt, balance 0) |
| Selectors | `signup-first-name`, `signup-last-name`, `signup-username`, `signup-password`, `signup-confirmPassword`, `signup-submit`, `signup-title` |

**Next:** after first sign in, a new user has no bank account → **B1 Onboarding** opens.

### A2 · Sign in 🟢
**URL:** `/signin`

1. Enter username and password. Optionally tick **Remember me**.
2. Click **Sign In** → redirected to `/` (Everyone feed).

| Layer | Code |
|---|---|
| UI | `src/components/SignInForm.tsx` |
| Machine | `authMachine` `LOGIN` → `loading` → `performLogin` → `authorized` (`redirectHomeAfterLogin`) |
| API | `POST /login` (`backend/auth.ts`, Passport local strategy) |
| Backend | `getUserBy("username")` + `bcrypt.compareSync`; Remember me sets a 30-day cookie |
| Selectors | `signin-username`, `signin-password`, `signin-remember-me`, `signin-submit`, `signup` (link) |

### A3 · Sign in / sign up errors 🔴

| Case | What the user sees | Where |
|---|---|---|
| Username empty | "Username is required" | `SignInForm.tsx`, `SignUpForm.tsx` Yup schema |
| Password < 4 chars | "Password must contain at least 4 characters", button disabled | same |
| Confirm password differs | "Password does not match" | `SignUpForm.tsx` |
| First / last name empty | "First Name is required" / "Last Name is required" | `SignUpForm.tsx` |
| Wrong username or password | "Username or password is invalid" banner | `signin-error`; server `401` from `backend/auth.ts` |

### A4 · Log out 🟢
1. Open the side drawer → click **Logout**. (Also available as **Logout** inside the onboarding modal.)
2. Session is destroyed, you land on `/signin`.

| Layer | Code |
|---|---|
| UI | `src/components/NavDrawer.tsx` (`sidenav-signout`), `UserOnboardingContainer.tsx` (`user-onboarding-logout`) |
| Machine | `authMachine` `LOGOUT` → `performLogout` (also clears `localStorage.authState`) |
| API | `POST /logout` (`backend/auth.ts`) |

### A5 · Stay signed in / bounced to sign in 🟡
- **Refreshing** the page keeps you signed in: auth state is restored from `localStorage["authState"]` (bottom of `authMachine.ts`).
- **Any URL while signed out** (e.g. `/personal`) redirects to `/signin` (`App.tsx` `<Redirect>`).
- **Signed-in user visiting `/signin`** is sent to `/` (`redirectHomeAfterLogin`).

### A6 · Third-party sign in 🟡 (only when started with a provider)
Only active with `yarn dev:auth0`, `dev:okta`, `dev:cognito` or `dev:google` and real provider credentials in `.env`.

| Provider | Frontend | Backend check |
|---|---|---|
| Auth0 | `src/index.auth0.tsx`, `containers/AppAuth0.tsx` | `checkAuth0Jwt` (`backend/helpers.ts`) |
| Okta | `src/index.okta.tsx`, `containers/AppOkta.tsx` | `verifyOktaToken` |
| Cognito | `src/index.cognito.tsx`, `containers/AppCognito.tsx` | `checkCognitoJwt` |
| Google | `src/index.google.tsx`, `containers/AppGoogle.tsx` | `checkGoogleJwt` |

Cypress helpers: `cypress/support/auth-provider-commands/`.

---

## B. Onboarding

### B1 · First-time onboarding 🟢
**Trigger:** the modal opens on any page whenever the signed-in user has **zero bank accounts**.

1. **Step 1 · "Get Started with Real World App"** → **Next**.
2. **Step 2 · "Create Bank Account"** → fill bank name, routing number, account number → **Save**.
3. **Step 3 · "Finished"** → **Done** → modal closes, feed is visible.

| Layer | Code |
|---|---|
| UI | `src/containers/UserOnboardingContainer.tsx`, reuses `BankAccountForm.tsx` |
| Machines | `userOnboardingMachine` (stepOne → stepTwo → stepThree → done) + `bankAccountsMachine` `CREATE` |
| API | `POST /graphql` `createBankAccount` mutation |
| Backend | `backend/graphql/resolvers/Mutation.ts` → `createBankAccountForUser` |
| Selectors | `user-onboarding-dialog`, `user-onboarding-dialog-title`, `user-onboarding-dialog-content`, `user-onboarding-next`, `user-onboarding-logout`, plus bank form selectors (F2) |

🟡 **Edge:** deleting your last bank account later (F3) makes the onboarding modal open again.

---

## C. Home feeds

All three feeds live in `src/containers/TransactionsContainer.tsx`, share the filter bar (`TransactionListFilters.tsx`) and the infinite list (`TransactionList.tsx` → `TransactionInfiniteList.tsx` → `TransactionItem.tsx`). Tabs are in `TransactionNavTabs.tsx`.

| # | Tab | URL | List component | Machine | API | Backend |
|---|---|---|---|---|---|---|
| C1 | **Everyone** | `/` | `TransactionPublicList.tsx` | `publicTransactionsMachine` | `GET /transactions/public` | `getPublicTransactionsDefaultSort` / `getPublicTransactionsByQuery`; page 1 shows up to 5 friends' transactions first, then public ones |
| C2 | **Friends** | `/contacts` | `TransactionContactsList.tsx` | `contactsTransactionsMachine` | `GET /transactions/contacts` | `getTransactionsForUserContacts` |
| C3 | **Mine** | `/personal` | `TransactionPersonalList.tsx` | `personalTransactionsMachine` | `GET /transactions` | `getTransactionsForUserForApi` |

**Each transaction row shows:** sender → receiver, description, amount (+ green / − red), like count, comment count. Clicking a row opens **`/transaction/:id`** (`TransactionItem.tsx` → `history.push`).

**Selectors:** `nav-transaction-tabs`, `nav-public-tab`, `nav-contacts-tab`, `nav-personal-tab`, `transaction-list`, `transaction-item-{id}`, `transaction-sender-{id}`, `transaction-receiver-{id}`, `transaction-amount-{id}`, `transaction-like-count`, `transaction-comment-count`, `list-skeleton` (loading).

### C4 · Load more by scrolling 🟡
Pages of 10 (`PAGINATION_PAGE_SIZE`). Scrolling to the bottom calls `loadNextPage` in `TransactionInfiniteList.tsx` (react-virtualized `InfiniteLoader`) → the feed's machine `FETCH` with `page+1`. Cypress helper: `cy.nextTransactionFeedPage(service, page)`.

### C5 · Filter by date range / amount range 🟢
1. **Date:** click **Date: ALL** → pick a start and end day in the calendar → list reloads. Click **clear** to reset.
2. **Amount:** click the **Amount: …** chip → drag the slider → list reloads. Click **clear** to reset.

| Layer | Code |
|---|---|
| UI | `TransactionListFilters.tsx`, `TransactionDateRangeFilter.tsx` (react-calendar), `TransactionListAmountRangeFilter.tsx` (MUI slider) |
| Machine | `transactionFiltersMachine` (`DATE_FILTER`, `DATE_RESET`, `AMOUNT_FILTER`, `AMOUNT_RESET`) → filters passed into the feed's `FETCH` |
| API | query params `dateRangeStart`, `dateRangeEnd`, `amountMin`, `amountMax` on the feed endpoints |
| Backend | `transactionsWithinDateRange`, `transactionsWithinAmountRange` in `database.ts`; validated by `isTransactionQSValidator` |
| Selectors | `transaction-list-filter-date-range-button`, `transaction-list-filter-date-clear-button`, `date-range-filter-drawer` (mobile), `transaction-list-filter-amount-range-button`, `transaction-list-filter-amount-range`, `transaction-list-filter-amount-range-slider`, `transaction-list-filter-amount-range-text`, `transaction-list-filter-amount-clear-button`, `amount-range-filter-drawer` (mobile) |

Cypress helpers: `cy.pickDateRange(start, end)`, `cy.setTransactionAmountRange(min, max)`.

### C6 · Empty feed 🟡
If a feed (or a filtered feed) has no results, an empty state shows with a **Create A Transaction** button → `/transaction/new`.
Code: `TransactionList.tsx`, `EmptyList.tsx`. Selectors: `empty-list-header`, `empty-list-children`, `transaction-list-empty-create-transaction-button`.

---

## D. Transactions

### D1 · Send a payment 🟢 and D2 · Request money 🟢
**URL:** `/transaction/new` (top bar **$ New** button, or the empty-feed button)

1. **Step 1 · Select contact:** pick a person from the list (or search, D3).
2. **Step 2 · Payment:** enter **amount** and **note**, then click **Pay** (D1) or **Request** (D2). Both buttons stay disabled until the form is valid.
3. **Step 3 · Complete:** confirmation, e.g. "Paid $25.00 for Coffee".

| Layer | Code |
|---|---|
| Page | `src/containers/TransactionCreateContainer.tsx` |
| UI steps | `TransactionCreateStepOne.tsx` (user list) → `TransactionCreateStepTwo.tsx` (amount + note form) → `TransactionCreateStepThree.tsx` (done) |
| Machines | `createTransactionMachine` (`SET_USERS` → stepTwo, `CREATE` → stepThree, `RESET` → stepOne), `usersMachine`, `snackbarMachine` ("Transaction Submitted!") |
| API | `POST /transactions` with `transactionType: "payment"` or `"request"` |
| Backend | `createTransaction` in `database.ts` |
| Selectors | `users-list`, `user-list-item-{userId}`, `transaction-create-form`, `transaction-create-amount-input`, `transaction-create-description-input`, `transaction-create-submit-payment`, `transaction-create-submit-request`, `alert-bar-success` |

**What happens to the money:**

| | D1 Pay | D2 Request |
|---|---|---|
| Status | `complete` right away | `pending`, `requestStatus: pending` |
| Balances | sender −, receiver + (bank withdrawal covers a shortfall) | no change yet |
| Notification | receiver: "received payment" | receiver: "requested payment" |
| Privacy | sender's default privacy level (set in G1) | same |

🔴 **Validation:** empty amount → "Please enter a valid amount"; empty note → "Please enter a note".
⚠️ **Worth testing:** paying more than your balance. The backend quietly creates a bank withdrawal for the difference and sets your balance to $0. There is no "insufficient funds" message.

### D3 · Search for a person 🟢
Type in the search box on Step 1 → list filters as you type (200 ms debounce).
- Code: `UserListSearchForm.tsx` → `usersMachine` `FETCH {q}` → `GET /users/search?q=` → `searchUsers` (Fuse.js over first name, last name, username, email, phone).
- Your own user never appears (`removeUserFromResults`).
- Selector: `user-list-search-input`.

### D4 · After creating 🟡
On Step 3: **Return To Transactions** → `/`, or **Create Another Transaction** → resets the wizard to Step 1.
Selectors: `new-transaction-return-to-transactions`, `new-transaction-create-another-transaction`.

### Transaction detail page
**URL:** `/transaction/:transactionId` (click any feed row or notification)

| Layer | Code |
|---|---|
| Page | `src/containers/TransactionDetailContainer.tsx` |
| UI | `TransactionDetail.tsx`, `TransactionTitle.tsx`, `TransactionAmount.tsx`, `CommentForm.tsx`, `CommentList.tsx`, `CommentListItem.tsx` |
| Machine | `transactionDetailMachine` (`FETCH`, `CREATE` like/comment, `UPDATE`) |
| API | `GET /transactions/:id` |
| Selectors | `transaction-detail-header`, `transaction-sender-avatar`, `transaction-receiver-avatar`, `transaction-description` |

### D5 · Accept a money request 🟢 · D6 · Reject a money request 🟢 ⚠️
**Shown only when** you are the person who was asked **and** the request is still pending.

1. Open the request → click **Accept Request** or **Reject Request**.
2. Buttons disappear; the transaction is complete.

| Layer | Code |
|---|---|
| UI | `TransactionDetail.tsx` (`receiverIsCurrentUser` + `isPendingRequestTransaction`) |
| Machine | `transactionDetailMachine` `UPDATE {id, requestStatus: "accepted" \| "rejected"}` |
| API | `PATCH /transactions/:id` |
| Backend | `updateTransactionById` in `database.ts` |
| Selectors | `transaction-accept-request-{id}`, `transaction-reject-request-{id}` |

⚠️ **Rejecting still moves the money.** `updateTransactionById` debits you and credits the requester for **any** answer, because it checks only that the transaction is a request, not whether it was accepted. A test asserting balances after a reject will expose this.

### D7 · Like a transaction 🟢
Click the 👍 button → count goes up by 1 → button disables (one like per user).
- Code: `TransactionDetail.tsx` (`currentUserLikesTransaction`) → `transactionDetailMachine` `CREATE {entity: "LIKE"}` → `POST /likes/:transactionId` (`backend/like-routes.ts`) → `createLikes` (notifies sender and receiver).
- Selectors: `transaction-like-button-{id}`, `transaction-like-count-{id}`.

### D8 · Comment on a transaction 🟢
Type in **Write a comment...** → press **Enter** → comment appears in the list.
- Code: `CommentForm.tsx` → `transactionDetailMachine` `CREATE {entity: "COMMENT"}` → `POST /comments/:transactionId` (`backend/comment-routes.ts`) → `createComments` (notifies sender and receiver).
- Selectors: `transaction-comment-input-{id}`, `comments-list`, `comment-list-item-{commentId}`.

---

## E. Notifications

### E1 · See notifications 🟢
- The bell in the top bar shows the **unread count**; click it (or **Notifications** in the drawer) → `/notifications`.
- Types: **liked** your transaction, **commented** on it, **requested** payment from you, **received** a payment.
- Code: `NavBar.tsx` (count), `NotificationsContainer.tsx`, `NotificationList.tsx`, `NotificationListItem.tsx`; `notificationsMachine` `FETCH` (also fired on every page load by `PrivateRoutesContainer`) → `GET /notifications` → `getUnreadNotificationsByUserId`.
- Selectors: `nav-top-notifications-link`, `nav-top-notifications-count`, `sidenav-notifications`, `notifications-list`, `notification-list-item-{id}`, `empty-list-header` (none left).

### E2 · Dismiss a notification 🟢
Click **Dismiss** (or the check icon on mobile) → it disappears and the bell count drops.
- Code: `NotificationListItem.tsx` → `notificationsMachine` `UPDATE {id, isRead: true}` → `PATCH /notifications/:id` → `updateNotificationById`.
- Selector: `notification-mark-read-{id}`.

---

## F. Bank accounts

| # | Flow | Steps | Code | Selectors |
|---|---|---|---|---|
| F1 🟢 | View | Drawer → **Bank Accounts** → `/bankaccounts` | `BankAccountsContainer.tsx`, `BankAccountList.tsx`, `BankAccountItem.tsx`; `bankAccountsMachine` `FETCH` → GraphQL `listBankAccount` | `sidenav-bankaccounts`, `bankaccount-list`, `bankaccount-list-item-{id}` |
| F2 🟢 | Add | **Create** → `/bankaccounts/new` → bank name, routing #, account # → **Save** → back to list | `BankAccountForm.tsx`; `CREATE` → GraphQL `createBankAccount` → `createBankAccountForUser` | `bankaccount-new`, `bankaccount-form`, `bankaccount-bankName-input`, `bankaccount-routingNumber-input`, `bankaccount-accountNumber-input`, `bankaccount-submit` |
| F3 🟢 | Delete | Click **Delete** on an account → it stays listed as "(Deleted)" | `BankAccountItem.tsx`; `DELETE` → GraphQL `deleteBankAccount` → `removeBankAccountById` (soft delete) | `bankaccount-delete` |

🔴 **F2 validation** (`BankAccountForm.tsx`):
- Bank name: at least 5 characters.
- Routing number: exactly 9 digits.
- Account number: 9 to 12 digits.

The **Save** button stays disabled until all three are valid.

GraphQL lives in `backend/graphql/schema.graphql`, `resolvers/Query.ts`, `resolvers/Mutation.ts`. The REST `/bankAccounts` routes exist but the UI doesn't use them.

---

## G. User settings

### G1 · Edit profile and default privacy 🟢 🔴
**URL:** `/user/settings` (drawer → **My Account**)

1. Change first name, last name, email, phone number and/or **default privacy level** (Public / Contacts / Private).
2. Click **Save** → profile updates; the drawer shows the new name.

| Layer | Code |
|---|---|
| UI | `UserSettingsContainer.tsx`, `UserSettingsForm.tsx` |
| Machine | `authMachine` `UPDATE` → `updating` (`PATCH`) → `refreshing` (`GET /checkAuth`) → `authorized` |
| API | `PATCH /users/:userId`, then `GET /checkAuth` |
| Backend | `updateUserById` |
| Selectors | `sidenav-user-settings`, `user-settings-form`, `user-settings-firstName-input`, `user-settings-lastName-input`, `user-settings-email-input`, `user-settings-phoneNumber-input`, `user-settings-submit` |

🔴 **Validation:**
- All four text fields are required.
- Email must be valid: "Must contain a valid email address".
- Phone must match the phone pattern: "Phone number is not valid".

⚠️ If the update request fails, the auth machine moves to `unauthorized`, which **signs the user out**.

The privacy level chosen here decides which feeds the user's **future** transactions appear in (see D1/D2).

---

## H. Navigation and layout

### H1 · Side drawer and top bar 🟢
- **Top bar** (`NavBar.tsx`): menu toggle (`drawer-icon`), logo → home (`app-name-logo`), **$ New** (`nav-top-new-transaction`), bell (`nav-top-notifications-link`).
- **Drawer** (`NavDrawer.tsx`): full name (`sidenav-user-full-name`), @username (`sidenav-username`), **account balance** (`sidenav-user-balance`), links Home / My Account / Bank Accounts / Notifications (`sidenav-home`, `sidenav-user-settings`, `sidenav-bankaccounts`, `sidenav-notifications`), Logout (`sidenav-signout`).
- State: `drawerMachine` (`TOGGLE_DESKTOP`, `TOGGLE_MOBILE`, `OPEN_DESKTOP`, `CLOSE_MOBILE`) in `MainLayout.tsx`.
- 💡 The balance shown here is the easiest way to verify D1, D5 and D6 money movement end to end.

### H2 · Phone-sized screens 🟡
Under the MUI `md` breakpoint:
- The drawer becomes a temporary overlay that closes after you tap a link.
- The date and amount filters open as bottom drawers (`date-range-filter-drawer`, `amount-range-filter-drawer`, with close buttons `…-drawer-close`).
- The onboarding modal goes full screen.

Run with `yarn cypress:open:mobile` (375 × 667).

---

## I. Things that exist only in the API (no UI)

Not user flows, but good API-test targets:

| Endpoint | What it does |
|---|---|
| `GET /contacts/:username`, `POST /contacts`, `DELETE /contacts/:contactId` | Manage friends. **The UI has no way to add or remove friends**; the Friends feed depends on seed data. |
| `GET /bankTransfers` | List deposits and withdrawals (created automatically by D1 on a shortfall). |
| `GET /likes/:id`, `GET /comments/:id` | Read likes and comments directly. |
| `POST /notifications/bulk` | Create notifications in bulk. |
| `GET/POST/DELETE /bankAccounts…` | REST twin of the GraphQL bank account API. |
| `GET /users/profile/:username` | Public name + avatar, no login needed. |
| `POST /testData/seed`, `GET /testData/:entity` | Reset the database / read any table (dev and test only). |

---

## Quick index: code file → flows

| File | Flows |
|---|---|
| `src/machines/authMachine.ts` | A1, A2, A4, A5, A6, G1 |
| `src/components/SignInForm.tsx` / `SignUpForm.tsx` | A1, A2, A3 |
| `src/containers/UserOnboardingContainer.tsx` | B1, A4 |
| `src/containers/TransactionsContainer.tsx` + `Transaction*List.tsx` | C1–C6 |
| `src/machines/transactionFiltersMachine.ts` | C5 |
| `src/containers/TransactionCreateContainer.tsx` + `TransactionCreateStep*.tsx` | D1–D4 |
| `src/containers/TransactionDetailContainer.tsx` + `TransactionDetail.tsx` | D5–D8 |
| `src/containers/NotificationsContainer.tsx` + `Notification*.tsx` | E1, E2 |
| `src/containers/BankAccountsContainer.tsx` + `BankAccount*.tsx` | F1–F3, B1 |
| `src/containers/UserSettingsContainer.tsx` + `UserSettingsForm.tsx` | G1 |
| `src/components/MainLayout.tsx`, `NavBar.tsx`, `NavDrawer.tsx` | H1, H2, A4, E1 |
| `backend/auth.ts` | A2, A3, A4, G1 |
| `backend/user-routes.ts` | A1, D3, G1 |
| `backend/transaction-routes.ts` | C1–C5, D1, D2, D5, D6, D8 detail |
| `backend/like-routes.ts` / `comment-routes.ts` | D7 / D8 |
| `backend/notification-routes.ts` | E1, E2 |
| `backend/graphql/*` | B1, F1–F3 |
| `backend/database.ts` | every flow (all business rules) |
