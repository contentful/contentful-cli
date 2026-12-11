const assert = require('assert/strict')
const { execFileSync } = require('child_process')
const { readFileSync } = require('fs')
const { join } = require('path')

// .npmrc disables automatic npm scripts to limit supply-chain attacks (see
// docs/ADRs/2026-08-25-disable-npm-install-scripts-by-default.md).
// Keep this plugin after @semantic-release/npm, which writes the release version.
// The earlier CI build contains the placeholder version. Rebuild here so that
// dist/package.json and the standalone binaries contain the release version.
// Explicit npm run commands work while automatic scripts remain disabled.

module.exports = {
  prepare: (_, { cwd, env, nextRelease: { version } }) => {
    execFileSync('npm', ['run', 'build:package'], {
      cwd,
      env,
      stdio: 'inherit'
    })

    // Stop publication if a rebuilt artifact still reports the wrong version.
    const compiledVersion = JSON.parse(
      readFileSync(join(cwd, 'dist/package.json'), 'utf8')
    ).version
    assert.equal(compiledVersion, version, 'dist/package.json version mismatch')

    const nodeVersion = execFileSync(
      process.execPath,
      [join(cwd, 'bin/contentful.js'), '--version'],
      { cwd, env, encoding: 'utf8' }
    ).trim()
    assert.equal(nodeVersion, version, 'Node CLI version mismatch')

    const binary = {
      darwin: 'contentful-cli-macos',
      linux: 'contentful-cli-linux',
      win32: 'contentful-cli-win.exe'
    }[process.platform]
    const standaloneVersion = execFileSync(
      join(cwd, 'build', binary),
      ['--version'],
      { cwd, env, encoding: 'utf8' }
    ).trim()
    assert.equal(standaloneVersion, version, 'Standalone CLI version mismatch')
  }
}
