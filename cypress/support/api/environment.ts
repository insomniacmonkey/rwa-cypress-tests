/**
 * Browser-side view of the current test environment (set in cypress/plugins/environment.ts).
 * Helpers that write data or move money call requireCapability() first, so a mistagged
 * test fails safely instead of changing data where it shouldn't.
 */

export type Capability =
  | "allowWrites"
  | "allowMoneyMovement"
  | "canResetData"
  | "graphqlIntrospection"
  | "selfServeTestUsers";

export const testEnv = (): string => Cypress.expose("testEnv") as string;

export const apiUrl = (path = ""): string => `${Cypress.expose("apiUrl")}${path}`;

export const hasCapability = (capability: Capability): boolean =>
  Boolean((Cypress.expose("capabilities") as Record<Capability, boolean>)?.[capability]);

export const requireCapability = (capability: Capability, action: string) => {
  if (!hasCapability(capability)) {
    throw new Error(
      `Refusing to ${action}: "${capability}" is not allowed in the "${testEnv()}" environment ` +
        `(see cypress/config/environments/${testEnv()}.json).`
    );
  }
};
