/**
 * GraphQL operation documents shared by API and UI tests.
 * Operation names match what the app itself sends (src/machines/bankAccountsMachine.ts),
 * so UI intercepts and API calls use the same names.
 */

export const OPERATION = {
  listBankAccount: "ListBankAccount",
  createBankAccount: "CreateBankAccount",
  deleteBankAccount: "DeleteBankAccount",
} as const;

export const BANK_ACCOUNT_FIELDS = `
  id
  uuid
  userId
  bankName
  accountNumber
  routingNumber
  isDeleted
  createdAt
  modifiedAt
`;

export const LIST_BANK_ACCOUNT = `query ListBankAccount {
  listBankAccount {${BANK_ACCOUNT_FIELDS}}
}`;

export const CREATE_BANK_ACCOUNT = `mutation CreateBankAccount($bankName: String!, $accountNumber: String!, $routingNumber: String!) {
  createBankAccount(bankName: $bankName, accountNumber: $accountNumber, routingNumber: $routingNumber) {${BANK_ACCOUNT_FIELDS}}
}`;

export const DELETE_BANK_ACCOUNT = `mutation DeleteBankAccount($id: ID!) {
  deleteBankAccount(id: $id)
}`;
