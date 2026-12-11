const { execFileSync } = require('child_process')

// .npmrc disables automatic npm scripts to limit supply-chain attacks (see
// docs/ADRs/2026-08-25-disable-npm-install-scripts-by-default.md).
// Keep this plugin after @semantic-release/npm, which writes the release version.

module.exports = {
  prepare: (_, { cwd, env }) => {
    execFileSync('npm', ['run', 'build:package'], {
      cwd,
      env,
      stdio: 'inherit'
    })
  }
}
