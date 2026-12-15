const noProcessExit = {
  selector:
    "CallExpression[callee.object.name='process'][callee.property.name='exit']",
  message:
    'LNT-001: only handleAsyncError (lib/utils/async.ts) exits the process. Throw and let it handle the error, or set process.exitCode.'
}

const noConsole = {
  selector: "MemberExpression[object.name='console']",
  message:
    'LNT-002: user-facing output goes through lib/utils/log.js, not console.'
}

module.exports = {
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'prettier'
  ],
  plugins: ['jest', 'prettier', '@typescript-eslint'],
  parser: '@typescript-eslint/parser',
  env: {
    jest: true,
    node: true,
    es6: true
  },
  rules: {
    'prettier/prettier': ['error'],
    'require-atomic-updates': ['warn'],
    '@typescript-eslint/no-var-requires': ['warn'],
    '@typescript-eslint/ban-ts-comment': ['warn']
  },
  overrides: [
    {
      // LNT-001 and LNT-002: see "Exit codes" and "Output" in AGENTS.md.
      // ESLint replaces (does not merge) rule options between overlapping
      // overrides, so each exempt file gets its own block with the other rule.
      files: ['lib/**', 'bin/**'],
      excludedFiles: ['lib/utils/async.ts', 'lib/utils/log.js'],
      rules: { 'no-restricted-syntax': ['error', noProcessExit, noConsole] }
    },
    {
      files: ['lib/utils/async.ts'],
      rules: { 'no-restricted-syntax': ['error', noConsole] }
    },
    {
      files: ['lib/utils/log.js'],
      rules: { 'no-restricted-syntax': ['error', noProcessExit] }
    },
    {
      files: ['**.test.js'],
      rules: {
        'no-unused-expressions': 'off'
      }
    }
  ]
}
