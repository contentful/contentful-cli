const { execFileSync } = require('child_process')

// .npmrc disables automatic npm scripts to limit supply-chain attacks (see
// docs/ADRs/2026-08-25-disable-npm-install-scripts-by-default.md).
// Keep this plugin after @semantic-release/npm, which writes the release version.
// The earlier CI build contains the placeholder version. Rebuild here so that
// dist/package.json and the standalone binaries contain the release version.
// Explicit npm run commands work while automatic scripts remain disabled.

module.exports = {
  prepare: (_, { cwd, env }) => {
    execFileSync('npm', ['run', 'build:package'], {
      cwd,
      env,
      stdio: 'inherit'
    })
  }
}
