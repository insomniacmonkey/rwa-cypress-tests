import { NewBankAccount } from "./factories";

/**
 * Shape checks for GraphQL responses. These assert the CONTRACT in
 * cypress/fixtures/graphql/schema.approved.graphql, not just "200 OK":
 *
 *   type BankAccount {
 *     id: ID!              -> required, non-empty string
 *     uuid: String         -> nullable; when present must be a UUID
 *     userId: String       -> nullable; when present must be the owner's id
 *     bankName / accountNumber / routingNumber: String
 *     isDeleted: Boolean
 *     createdAt / modifiedAt: String  (format checked separately: API-GQL-16)
 *   }
 */

export const BANK_ACCOUNT_KEYS = [
  "accountNumber",
  "bankName",
  "createdAt",
  "id",
  "isDeleted",
  "modifiedAt",
  "routingNumber",
  "userId",
  "uuid",
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const expectNullableString = (value: unknown, field: string) => {
  if (value !== null) expect(value, `${field} is String (or null)`).to.be.a("string");
};

/**
 * The schema types timestamps as String, so the contract check is "a non-empty string".
 * Whether the string is a consistent ISO-8601 date is a separate rule with its own
 * test (API-GQL-16), because the app currently breaks it (DEF-14).
 */
const expectTimestampString = (value: unknown, field: string) => {
  expectNullableString(value, field);
  if (value !== null) expect(value, `${field} is a non-empty String`).not.to.be.empty;
};

const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
export const expectIsoTimestamp = (value: unknown, field: string) =>
  expect(value, `${field} is an ISO-8601 UTC timestamp`).to.be.a("string").and.match(ISO_8601);

type Expectations = {
  ownerId?: string;
  input?: NewBankAccount;
  isDeleted?: boolean;
};

export const expectBankAccount = (
  account: Record<string, unknown>,
  expected: Expectations = {}
) => {
  expect(account, "bank account").to.be.an("object");
  expect(Object.keys(account).sort(), "only the fields that were requested").to.deep.equal(
    BANK_ACCOUNT_KEYS
  );

  // id: ID! — required and non-empty
  expect(account.id, "id is ID! (non-null string)").to.be.a("string").and.not.be.empty;

  // nullable String fields — type-checked when present
  expectNullableString(account.bankName, "bankName");
  expectNullableString(account.accountNumber, "accountNumber");
  expectNullableString(account.routingNumber, "routingNumber");
  expectNullableString(account.userId, "userId");
  expectNullableString(account.uuid, "uuid");
  if (account.uuid !== null) expect(account.uuid, "uuid format").to.match(UUID);
  if (account.isDeleted !== null) {
    expect(account.isDeleted, "isDeleted is Boolean (or null)").to.be.a("boolean");
  }
  expectTimestampString(account.createdAt, "createdAt");
  expectTimestampString(account.modifiedAt, "modifiedAt");

  // values the test controls
  if (expected.ownerId) expect(account.userId, "owned by the caller").to.equal(expected.ownerId);
  if (expected.input) {
    expect(account.bankName, "bankName as sent").to.equal(expected.input.bankName);
    expect(account.accountNumber, "accountNumber as sent").to.equal(expected.input.accountNumber);
    expect(account.routingNumber, "routingNumber as sent").to.equal(expected.input.routingNumber);
  }
  if (expected.isDeleted !== undefined) {
    expect(account.isDeleted, "isDeleted").to.equal(expected.isDeleted);
  }
};

/** A GraphQL response that never executed: errors only, no `data` key at all. */
export const expectRequestErrorOnly = (body: Record<string, unknown>) => {
  expect(body, "no data key (request never executed)").not.to.have.property("data");
  expect(body.errors, "errors array").to.be.an("array").and.not.be.empty;
};

export const errorMessages = (body: { errors?: Array<{ message: string }> }) =>
  (body.errors || []).map((e) => e.message);

/** Every path in a JSON value where `key` appears, e.g. ["results[3].password"]. */
export const findKeyPaths = (value: unknown, key: string, path = "body"): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => findKeyPaths(item, key, `${path}[${i}]`));
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => [
      ...(k === key ? [`${path}.${k}`] : []),
      ...findKeyPaths(v, key, `${path}.${k}`),
    ]);
  }
  return [];
};

/**
 * Signs that an error response exposes server internals: JavaScript error names,
 * stack frames, dependency or absolute file paths, or an HTML error page.
 */
export const INTERNAL_DETAIL_PATTERNS: Array<[string, RegExp]> = [
  ["JavaScript error name", /\b(TypeError|ReferenceError|SyntaxError|RangeError)\b/],
  ["JavaScript runtime message", /Cannot read propert/i],
  ["stack frame", /\bat [\w.<>]+ \(|\bat \/|&nbsp;at /],
  ["dependency path", /node_modules/],
  ["absolute file path", /(\/Users\/|\/home\/|\/app\/|[A-Z]:\\)/],
];

export const internalDetailsIn = (body: unknown): string[] => {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return INTERNAL_DETAIL_PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
};
