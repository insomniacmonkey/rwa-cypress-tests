// Tag option types for @cypress/grep: describe("...", { tags: [...] }) and it("...", { tags: [...] }).
// The plugin ships these, but this repo's TypeScript setting (moduleResolution "node") can't read
// the plugin's package "exports", so they're declared here.
declare namespace Cypress {
  interface SuiteConfigOverrides {
    tags?: string | string[];
  }
  interface TestConfigOverrides {
    tags?: string | string[];
  }
}
