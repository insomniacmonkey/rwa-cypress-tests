import globals from 'globals'
import { defineConfig, globalIgnores } from 'eslint/config'
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import pluginCypress from 'eslint-plugin-cypress'

export default defineConfig([
  globalIgnores(['build/']),
  {
    files: ['**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      pluginCypress.configs.recommended,
    ],
    rules: {
      // TODO: review violations of disabled rules
      'no-empty': 'off',
      'no-prototype-builtins': 'off',
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'prefer-const': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-asserted-optional-chain': 'off',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/no-wrapper-object-types': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/triple-slash-reference': 'off',
    },
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    // Test stability rules for the automated tests (see docs/automation-plan/03-ui-plan.md §2).
    files: ['cypress/tests/**/*.ts'],
    rules: {
      // Locators: data-test attributes (cy.getBySel) or role (cy.getByRole) only.
      'cypress/require-data-selectors': 'error',
      // No fixed waits: wait on network aliases and retrying assertions instead.
      'cypress/no-unnecessary-waiting': 'error',
      // A focused test (it.only / describe.only) must never be committed.
      'no-restricted-properties': [
        'error',
        { object: 'it', property: 'only', message: 'Remove .only before committing.' },
        { object: 'describe', property: 'only', message: 'Remove .only before committing.' },
        { object: 'context', property: 'only', message: 'Remove .only before committing.' },
      ],
    },
  },
])
