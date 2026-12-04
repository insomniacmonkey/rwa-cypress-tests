import fs from "fs";
import path from "path";

/**
 * Loads cypress/config/environments/<TEST_ENV>.json (default "local") and applies it
 * to the Cypress config. Also scopes tag filtering to the environment, so a test only
 * runs where its environment tag (e.g. @local) says it may.
 */

export type Capabilities = {
  allowWrites: boolean;
  allowMoneyMovement: boolean;
  canResetData: boolean;
  graphqlIntrospection: boolean;
  selfServeTestUsers: boolean;
};

export type TestEnvironment = {
  name: string;
  configured: boolean;
  baseUrl: string;
  apiUrl: string;
  capabilities: Capabilities;
};

export const loadEnvironment = (envName: string): TestEnvironment => {
  const file = path.join(__dirname, "..", "config", "environments", `${envName}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(`Unknown TEST_ENV "${envName}". Expected a file at ${file}`);
  }
  const env: TestEnvironment = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!env.configured) {
    throw new Error(
      `Environment "${envName}" is a placeholder (configured: false). ` +
        `Fill in ${file} before running tests against it.`
    );
  }
  return env;
};

/**
 * Builds the tag expression for @cypress/grep:
 * - always requires the environment tag (e.g. @local)
 * - leaves out @known-defect tests unless INCLUDE_KNOWN_DEFECTS=true
 * Requested tags come from --expose grepTags=... or the TAGS env var.
 * "@smoke @api" (space) means OR; "@smoke+@api" (plus) means AND.
 */
export const scopeTagsToEnvironment = (
  requested: string | undefined,
  envName: string,
  includeKnownDefects: boolean
): string => {
  const suffix = `+@${envName}${includeKnownDefects ? "" : "+-@known-defect"}`;
  const groups = (requested || "").split(/\s+/).filter(Boolean);
  if (groups.length === 0) return suffix.slice(1);
  return groups.map((group) => `${group}${suffix}`).join(" ");
};

export const applyEnvironment = (config: Cypress.PluginConfigOptions) => {
  const envName = process.env.TEST_ENV || (config.expose.testEnv as string) || "local";
  const env = loadEnvironment(envName);

  config.baseUrl = env.baseUrl;
  config.expose.testEnv = env.name;
  config.expose.apiUrl = env.apiUrl;
  config.expose.capabilities = env.capabilities;

  const includeKnownDefects =
    String(process.env.INCLUDE_KNOWN_DEFECTS ?? config.expose.includeKnownDefects) === "true";
  const requestedTags = (config.expose.grepTags as string) || process.env.TAGS;
  config.expose.grepTags = scopeTagsToEnvironment(requestedTags, env.name, includeKnownDefects);

  // eslint-disable-next-line no-console
  console.log(`[test env] ${env.name} · api ${env.apiUrl} · tags "${config.expose.grepTags}"`);
  return config;
};
