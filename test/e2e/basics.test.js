const { join } = require('path')
const { platform } = require('os')

const execa = require('execa')

jest.setTimeout(60000)

let cmd = null
switch (platform()) {
  case 'win32':
    cmd = 'contentful-cli-win.exe'
    break
  case 'linux':
    cmd = 'contentful-cli-linux'
    break
  case 'darwin':
    cmd = 'contentful-cli-macos'
    break
}
if (!cmd) {
  throw new Error(`Platform ${platform()} is not supported`)
}

const packageVersion = require('../../package.json').version
const compiledPackageVersion = require('../../dist/package.json').version
const cwd = join(__dirname, '../../', 'build')
cmd = join(cwd, cmd)

// lib/utils/copyright.ts uses the current year
const withoutYear = text => text.replace(/Copyright \d{4}/, 'Copyright YYYY')

test('should return code 1 when errors exist no args', async () => {
  try {
    await execa(cmd)
    throw new Error('CLI should exit with error')
  } catch (error) {
    expect(error.exitCode).toBe(1)
    expect(withoutYear(error.stderr)).toMatchSnapshot()
  }
})

test('should print help message', async () => {
  const { stdout } = await execa(cmd, ['--help'])
  expect(withoutYear(stdout)).toMatchSnapshot()
})

test('should print help message on shortcut', async () => {
  const { stdout } = await execa(cmd, ['-h'])
  expect(withoutYear(stdout)).toMatchSnapshot()
})

test('should print help message on wrong subcommand', async () => {
  try {
    await execa(cmd, ['lolbar'])
    throw new Error('CLI should exit with error')
  } catch (error) {
    expect(error.exitCode).toBe(1)
    expect(withoutYear(error.stderr)).toMatchSnapshot()
  }
})

test('should print version number', async () => {
  const nodeCli = join(__dirname, '../../bin/contentful.js')
  const { stdout: nodeCliVersion } = await execa(process.execPath, [
    nodeCli,
    '--version'
  ])
  const { stdout: standaloneVersion } = await execa(cmd, ['--version'])

  expect(compiledPackageVersion).toBe(packageVersion)
  expect(nodeCliVersion).toBe(packageVersion)
  expect(standaloneVersion).toBe(packageVersion)
})
