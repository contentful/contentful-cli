const { migration } = require('../../../../lib/cmds/space_cmds/migration')

const { version } = require('../../../../package.json')
const { getContext } = require('../../../../lib/context')
const { runMigration } = require('contentful-migration/built/bin/cli')

jest.mock('@vercel/detect-agent', () => ({
  determineAgent: jest
    .fn()
    .mockResolvedValue({ isAgent: true, agent: { name: 'claude' } })
}))

jest.mock('../../../../lib/context')
jest.mock('contentful-migration/built/bin/cli', () => ({
  runMigration: jest.fn()
}))

getContext.mockResolvedValue({ managementToken: 'managementToken' })

test('it should pass all args to the migration', async () => {
  const stubArgv = {
    context: {
      managementToken: 'managementToken',
      activeEnvironmentId: 'master',
      activeSpaceId: 'spaceId'
    },
    managementFeature: 'space-migration'
  }
  await migration(stubArgv)
  const result = {
    ...stubArgv,
    managementApplication: `contentful.cli/${version}; ai-agent claude`,
    spaceId: 'spaceId',
    environmentId: 'master',
    accessToken: 'managementToken',
    headers: {}
  }

  expect(runMigration.mock.calls[0][0]).toEqual(result)
  expect(runMigration).toHaveBeenCalledTimes(1)
})

test('it serializes the proxy config', async () => {
  runMigration.mockClear()
  await migration({
    context: {
      proxy: { host: 'proxy.local', port: 8080, isHttps: true },
      rawProxy: true
    },
    header: 'a: b'
  })
  const options = runMigration.mock.calls[0][0]
  expect(options.proxy).toBe('https://proxy.local:8080')
  expect(options.rawProxy).toBe(true)
  expect(options.headers).toEqual({ a: 'b' })
})

describe('argument check', () => {
  const fs = require('fs')
  const path = require('path')
  const { builder } = require('../../../../lib/cmds/space_cmds/migration')

  let check
  beforeAll(() => {
    const yargs = new Proxy(
      {},
      {
        get: (target, prop) =>
          prop === 'check'
            ? fn => {
                check = fn
                return yargs
              }
            : () => yargs
      }
    )
    builder(yargs)
  })

  test('rejects a retry limit outside 0-60', () => {
    expect(() => check({ retryLimit: 61, _: [] })).toThrow(
      'retry-limit must be between 0 and 60'
    )
    expect(() => check({ retryLimit: -1, _: [] })).toThrow(
      'retry-limit must be between 0 and 60'
    )
  })

  test('resolves an existing script file', () => {
    const args = { retryLimit: 5, _: ['space', 'migration', 'package.json'] }
    expect(check(args)).toBe(true)
    expect(args.filePath).toBe(path.resolve(process.cwd(), 'package.json'))
  })

  test('falls back to a placeholder version when package.json has none', () => {
    const version = jest.fn()
    jest.isolateModules(() => {
      jest.doMock('../../../../package.json', () => ({}))
      const isolated = require('../../../../lib/cmds/space_cmds/migration')
      const yargs = new Proxy(
        {},
        {
          get: (target, prop) =>
            prop === 'version'
              ? arg => {
                  version(arg)
                  return yargs
                }
              : () => yargs
        }
      )
      isolated.builder(yargs)
    })
    jest.dontMock('../../../../package.json')
    expect(version).toHaveBeenCalledWith(
      'Version only available on installed package'
    )
  })

  test('rejects a missing script file', () => {
    jest.spyOn(fs, 'existsSync').mockReturnValueOnce(false)
    expect(() => check({ _: ['space', 'migration', 'nope.js'] })).toThrow(
      `Cannot find file ${path.resolve(process.cwd(), 'nope.js')}.`
    )
  })
})
