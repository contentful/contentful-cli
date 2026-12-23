import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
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
  rm: jest.fn(jest.requireActual('node:fs/promises').rm)
}))

const originalEnv = process.env
let home: string
let path: string

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'contentful-telemetry-'))
  path = join(home, '.contentful-telemetry.json')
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
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ enabled: true })
  expect(await getTelemetrySettings()).toEqual({ writeKey: 'test-key' })
  expect(await readdir(home)).toEqual(['.contentful-telemetry.json'])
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

test.each(['null', '{"enabled":"true"}'])(
  'stays off with an invalid preference (%s)',
  async preference => {
    await writeFile(path, preference)
    expect(await getTelemetrySettings()).toEqual({
      reason: 'the saved preference is off'
    })
  }
)

test('stays off if the preference cannot be read', async () => {
  await writeFile(path, '{')
  expect(await getTelemetrySettings()).toEqual({
    reason: 'the preference could not be read'
  })
})

test('reports a failed preference write and cleans up the temporary file', async () => {
  await mkdir(path)
  await expect(setTelemetryPreference(true)).rejects.toThrow()
  expect(await readdir(home)).toEqual(['.contentful-telemetry.json'])
})

test('preserves the write error if cleanup fails', async () => {
  await mkdir(path)
  jest.mocked(rm).mockRejectedValueOnce(new Error('cleanup failed'))
  await expect(setTelemetryPreference(true)).rejects.not.toThrow(
    'cleanup failed'
  )
})
