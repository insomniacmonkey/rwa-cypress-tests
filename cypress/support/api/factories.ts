/**
 * Builders for unique, readable test data. Every test creates its own throwaway users,
 * so runs never collide with each other or with leftovers from earlier runs.
 */

// One id per spec run, plus a counter, e.g. qa_mbx3k9_7f2_1
const runId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
let counter = 0;
const next = () => `${runId}_${++counter}`;

/** Password for throwaway test users only (never a real account). */
export const TEST_USER_PASSWORD = "Qa-test-pass-1";

export type NewUser = {
  firstName: string;
  lastName: string;
  username: string;
  password: string;
  email: string;
  phoneNumber: string;
  balance?: number;
};

export const buildUser = (overrides: Partial<NewUser> = {}): NewUser => {
  const id = next();
  return {
    firstName: "QA",
    lastName: `User ${id}`,
    username: `qa_${id}`,
    password: TEST_USER_PASSWORD,
    email: `qa_${id}@example.test`,
    phoneNumber: "555-555-0100",
    ...overrides,
  };
};

export type NewBankAccount = {
  bankName: string;
  accountNumber: string;
  routingNumber: string;
};

/** Values that pass the UI's own rules: name 5+ chars, routing 9 digits, account 9–12 digits. */
export const buildBankAccount = (overrides: Partial<NewBankAccount> = {}): NewBankAccount => {
  const digits = String(Date.now() + counter++).slice(-9);
  return {
    bankName: `QA Bank ${next()}`,
    accountNumber: `10${digits}`, // 11 digits
    routingNumber: digits.padStart(9, "1"), // 9 digits
    ...overrides,
  };
};
