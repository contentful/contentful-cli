const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('fs')
const { tmpdir } = require('os')
const { join } = require('path')
const { execFileSync } = require('child_process')
const { prepare } = require('../../script/prepare-versioned-release')

jest.mock('child_process', () => ({ execFileSync: jest.fn() }))

const version = '4.2.1-beta.3'
const placeholder = '0.0.0-determined-by-semantic-release'
let cwd

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'cli-release-'))
  mkdirSync(join(cwd, 'dist'))
  execFileSync.mockReset()
})

afterEach(() => rmSync(cwd, { recursive: true, force: true }))

function buildWithVersions(compiled, node, standalone) {
  execFileSync.mockImplementationOnce((command, args) => {
    expect(command).toBe('npm')
    expect(args).toEqual(['run', 'build:package'])
    writeFileSync(
      join(cwd, 'dist/package.json'),
      JSON.stringify({ version: compiled })
    )
  })
  execFileSync.mockReturnValueOnce(`${node}\n`)
  execFileSync.mockReturnValueOnce(`${standalone}\n`)
}

test('rebuilds before reading versions and accepts the release version', () => {
  buildWithVersions(version, version, version)

  expect(() =>
    prepare({}, { cwd, env: process.env, nextRelease: { version } })
  ).not.toThrow()
  expect(execFileSync).toHaveBeenNthCalledWith(
    2,
    process.execPath,
    [join(cwd, 'bin/contentful.js'), '--version'],
    expect.objectContaining({ cwd, env: process.env })
  )
})

test.each([
  [placeholder, version, version, 'dist/package.json'],
  [version, placeholder, version, 'Node CLI'],
  [version, version, placeholder, 'Standalone CLI']
])(
  'rejects stale versions: %s, %s, %s',
  (compiled, node, standalone, artifact) => {
    buildWithVersions(compiled, node, standalone)

    expect(() => prepare({}, { cwd, nextRelease: { version } })).toThrow(
      `${artifact} version mismatch`
    )
  }
)

test('stops if the build fails', () => {
  execFileSync.mockImplementationOnce(() => {
    throw new Error('Build failed')
  })

  expect(() => prepare({}, { cwd, nextRelease: { version } })).toThrow(
    'Build failed'
  )
  expect(execFileSync).toHaveBeenCalledTimes(1)
})
