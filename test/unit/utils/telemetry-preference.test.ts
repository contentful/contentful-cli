import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile
} from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  getTelemetrySettings,
  setTelemetryPreference
} from '../../../lib/utils/telemetry-preference'

jest.mock('node:os', () => ({
  ...jest.requireActual('node:os'),
  homedir: jest.fn()
}))

jest.mock('node:fs/promises', () => ({
  ...jest.requireActual('node:fs/promises'),
  rename: jest.fn(jest.requireActual('node:fs/promises').rename),
  rm: jest.fn(jest.requireActual('node:fs/promises').rm)
}))

const originalEnv = process.env
let home: string
let configDir: string
let path: string
let previousPath: string

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'contentful-telemetry-'))
  configDir = join(home, '.contentful', 'contentful-cli')
  path = join(configDir, 'config.json')
  previousPath = join(home, '.contentful-telemetry.json')
  jest.mocked(homedir).mockReturnValue(home)
  process.env = {
    ...originalEnv,
    DISABLE_ANALYTICS: '',
    CONTENTFUL_CLI_SEGMENT_WRITE_KEY: ' test-key '
  }
})

afterEach(async () => {
  process.env = originalEnv
  await rm(home, { recursive: true, force: true })
})

test('defaults to on when a write key is configured', async () => {
  expect(await getTelemetrySettings()).toEqual({ writeKey: 'test-key' })
})

test('off and on persist under the user home across project configuration overrides', async () => {
  await setTelemetryPreference(false)
  process.env.CONTENTFUL_CONFIG_FILE = '/another/project/.contentfulrc.json'
  expect(await getTelemetrySettings()).toEqual({
    reason: 'the saved preference is off'
  })

  await setTelemetryPreference(true)
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({
    telemetryEnabled: true
  })
  expect(await getTelemetrySettings()).toEqual({ writeKey: 'test-key' })
  expect(await readdir(configDir)).toEqual(['config.json'])
})

test('a nonempty environment override wins over an enabled preference', async () => {
  await setTelemetryPreference(true)
  process.env.DISABLE_ANALYTICS = '0'
  expect(await getTelemetrySettings()).toEqual({
    reason: 'DISABLE_ANALYTICS is set'
  })
})

test.each([undefined, '   '])(
  'stays off without a write key (%s)',
  async writeKey => {
    if (writeKey === undefined) {
      delete process.env.CONTENTFUL_CLI_SEGMENT_WRITE_KEY
    } else {
      process.env.CONTENTFUL_CLI_SEGMENT_WRITE_KEY = writeKey
    }
    expect(await getTelemetrySettings()).toEqual({
      reason: 'no Segment write key is configured'
    })
  }
)

test.each(['null', '"invalid"', '[]', '{'])(
  'stays off if the user configuration cannot be read (%s)',
  async preference => {
    await mkdir(configDir, { recursive: true })
    await writeFile(path, preference)
    expect(await getTelemetrySettings()).toEqual({
      reason: 'the preference could not be read'
    })
    await expect(setTelemetryPreference(true)).rejects.toThrow()
    expect(await readFile(path, 'utf8')).toBe(preference)
  }
)

test('stays off when the configuration path is a directory', async () => {
  await mkdir(path, { recursive: true })
  expect(await getTelemetrySettings()).toEqual({
    reason: 'the preference could not be read'
  })
  await expect(setTelemetryPreference(true)).rejects.toMatchObject({
    code: 'EISDIR'
  })
})

test('treats an invalid telemetry value as off', async () => {
  await mkdir(configDir, { recursive: true })
  await writeFile(path, '{"telemetryEnabled":"true"}')
  expect(await getTelemetrySettings()).toEqual({
    reason: 'the saved preference is off'
  })
})

test('retains a draft opt-out until the user sets a new preference', async () => {
  await writeFile(previousPath, '{"enabled":false}')
  await mkdir(configDir, { recursive: true })
  await writeFile(path, '{"unrelatedPreference":"keep"}')

  expect(await getTelemetrySettings()).toEqual({
    reason: 'the saved preference is off'
  })

  await setTelemetryPreference(true)

  expect(await getTelemetrySettings()).toEqual({ writeKey: 'test-key' })
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({
    unrelatedPreference: 'keep',
    telemetryEnabled: true
  })
  expect(await readFile(previousPath, 'utf8')).toBe('{"enabled":false}')
})

test('retains an explicit draft opt-in when the new file is absent', async () => {
  await writeFile(previousPath, '{"enabled":true}')
  expect(await getTelemetrySettings()).toEqual({ writeKey: 'test-key' })
  await expect(readFile(path)).rejects.toMatchObject({ code: 'ENOENT' })
})

test('reports a failed preference write and cleans up the temporary file', async () => {
  await setTelemetryPreference(false)
  jest.mocked(rename).mockRejectedValueOnce(new Error('rename failed'))
  await expect(setTelemetryPreference(true)).rejects.toThrow('rename failed')
  expect(await readdir(configDir)).toEqual(['config.json'])
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({
    telemetryEnabled: false
  })
})

test('preserves the write error if cleanup fails', async () => {
  jest.mocked(rename).mockRejectedValueOnce(new Error('rename failed'))
  jest.mocked(rm).mockRejectedValueOnce(new Error('cleanup failed'))
  await expect(setTelemetryPreference(true)).rejects.toThrow('rename failed')
})
