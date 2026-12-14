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
      // LNT-001: see "Exit codes" in AGENTS.md
      files: ['lib/**', 'bin/**'],
      excludedFiles: ['lib/utils/async.ts'],
      rules: {
        'no-restricted-syntax': [
          'error',
          {
            selector:
              "CallExpression[callee.object.name='process'][callee.property.name='exit']",
            message:
              'LNT-001: only handleAsyncError (lib/utils/async.ts) exits the process. Throw and let it handle the error, or set process.exitCode.'
          }
        ]
      }
    },
    {
      files: ['**.test.js'],
      rules: {
        'no-unused-expressions': 'off'
      }
    }
  ]
}
