module.exports = {
  testTimeout: 15000,
  transform: {
    '\\.[jt]sx?$': 'babel-jest'
  },
  testEnvironment: 'node',
  testEnvironmentOptions: {
    url: 'http://localhost/'
  },
  transformIgnorePatterns: ['node_modules/(?!(.+))'],
  setupFilesAfterEnv: ['<rootDir>/.jest/setup.js'],
  // Use this to set env variables for local development
  setupFiles: ['<rootDir>/.jest/env.js'],
  // Coverage is switched on by `npm test` (--coverage), not here, so the
  // integration, prepush and watch runs that share this config skip it.
  // Every exclude needs a reason and is reviewed in the PR.
  collectCoverageFrom: ['lib/**/*.{js,ts}', '!lib/**/*.d.ts'],
  coverageReporters: ['lcov', 'text'],
  coverageThreshold: {
    global: { lines: 100, functions: 100, branches: 100, statements: 100 }
  },
  reporters: [
    'default',
    [
      'jest-junit',
      {
        outputDirectory: 'reports',
        outputName: 'jest-junit-results.xml',
        addFileAttribute: true
      }
    ]
  ]
}
