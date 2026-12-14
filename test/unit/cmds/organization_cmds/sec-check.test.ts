/* Unit tests for organization sec-check command (merged extended coverage) */
const {
  securityCheck
} = require('../../../../lib/cmds/organization_cmds/sec-check')
const {
  createPlainClient
} = require('../../../../lib/utils/contentful-clients')
// Added for output-file tests
const fs = require('fs')
const path = require('path')

jest.mock('../../../../lib/context')
jest.mock('../../../../lib/utils/contentful-clients')
jest.mock('../../../../lib/utils/log')

const exitStub = jest.fn()
let originalExit = null

beforeAll(() => {
  originalExit = global.process.exit
  // @ts-ignore override
  global.process.exit = exitStub
})

afterAll(() => {
  // @ts-ignore restore
  global.process.exit = originalExit
})

afterEach(() => {
  // sec-check reports failure through process.exitCode, never process.exit (LNT-001)
  expect(exitStub).not.toHaveBeenCalled()
  // a leaked exit code would make the Jest process itself exit 1
  process.exitCode = undefined
  jest.clearAllMocks()
  exitStub.mockClear()
})

// Enhanced mock supporting all security check endpoints
function mockClient(userId, role, extra = {}) {
  const rawGet = jest.fn().mockImplementation(p => {
    if (p === '/users/me') {
      if (userId) return Promise.resolve({ data: { sys: { id: userId } } })
      return Promise.resolve({ data: {} })
    }
    if (p.includes('/organization_memberships')) {
      const items = role
        ? [{ role, user: { sys: { id: userId || 'no-user' } } }]
        : []
      return Promise.resolve({ data: { items } })
    }
    if (p.endsWith('/identity_provider')) {
      return Promise.resolve(
        extra.identity_provider || { data: { enabled: true, restricted: true } }
      )
    }
    if (p.endsWith('/security_contacts')) {
      return Promise.resolve(
        extra.security_contacts || {
          data: { items: [{ email: 'sec@example.com' }] }
        }
      )
    }
    if (p.endsWith('/access_tokens')) {
      return Promise.resolve(extra.access_tokens || { data: { items: [] } })
    }
    if (p.endsWith('/audit_log/config')) {
      return Promise.resolve(
        extra.audit_log_config || { data: { enabled: true } }
      )
    }
    return Promise.reject(new Error('Unexpected path ' + p))
  })
  createPlainClient.mockResolvedValue({ raw: { get: rawGet } })
  return rawGet
}

const ORG_ID = 'org123'

// Original baseline tests

test('sec-check success with owner role', async () => {
  const rawGet = mockClient('user123', 'owner')
  await securityCheck({
    context: { managementToken: 'token' },
    header: undefined,
    'organization-id': ORG_ID
  })
  expect(createPlainClient).toHaveBeenCalledTimes(1)
  expect(rawGet).toHaveBeenCalled()
  expect(process.exitCode).toBeUndefined()
})

test('sec-check success with admin role', async () => {
  mockClient('user123', 'admin')
  await securityCheck({
    context: { managementToken: 'token' },
    header: undefined,
    'organization-id': ORG_ID
  })
  expect(process.exitCode).toBeUndefined()
})

test('sec-check insufficient role', async () => {
  mockClient('user123', 'member')
  await securityCheck({
    context: { managementToken: 'token' },
    header: undefined,
    'organization-id': ORG_ID
  })
  expect(process.exitCode).toBe(1)
})

test('sec-check missing management token', async () => {
  await securityCheck({
    context: {},
    header: undefined,
    'organization-id': ORG_ID
  })
  expect(process.exitCode).toBe(1)
})

test('sec-check missing user id response', async () => {
  const rawGet = jest.fn().mockImplementation(p => {
    if (p === '/users/me') return Promise.resolve({ data: {} })
    if (p.includes('/organization_memberships'))
      return Promise.resolve({ data: { items: [] } })
    return Promise.resolve({})
  })
  createPlainClient.mockResolvedValue({ raw: { get: rawGet } })
  await securityCheck({
    context: { managementToken: 'token' },
    header: undefined,
    'organization-id': ORG_ID
  })
  expect(process.exitCode).toBe(1)
})

// Extended coverage tests

test('writes default output file when -o flag is boolean true', async () => {
  mockClient('ownerA', 'owner')
  await securityCheck({
    context: { managementToken: 'token' },
    'organization-id': ORG_ID,
    'output-file': true
  })
  const dataDir = path.join(process.cwd(), 'data')
  const files = fs
    .readdirSync(dataDir)
    .filter(f => f.endsWith('-org123-sec-check.json'))
  expect(files.length).toBeGreaterThan(0)
})

test('writes default output file when -o flag is empty string', async () => {
  mockClient('ownerB', 'owner')
  await securityCheck({
    context: { managementToken: 'token' },
    'organization-id': ORG_ID,
    'output-file': ''
  })
  const dataDir = path.join(process.cwd(), 'data')
  const files = fs
    .readdirSync(dataDir)
    .filter(f => f.endsWith('-org123-sec-check.json'))
  expect(files.length).toBeGreaterThan(0)
})

test('writes custom output file using basename of provided path', async () => {
  const provided = 'some/sub/custom-out.json'
  const expected = path.join(process.cwd(), 'data', 'custom-out.json')
  if (fs.existsSync(expected)) fs.unlinkSync(expected)
  mockClient('ownerC', 'owner')
  await securityCheck({
    context: { managementToken: 'token' },
    'organization-id': ORG_ID,
    'output-file': provided
  })
  expect(fs.existsSync(expected)).toBe(true)
  const json = JSON.parse(fs.readFileSync(expected, 'utf8'))
  expect(json.permission_check.pass).toBe(true)
})

test('management-token arg overrides context token', async () => {
  const rawGet = mockClient('overrideUser', 'owner')
  createPlainClient.mockImplementation(async params => {
    expect(params.accessToken).toBe('overrideToken')
    return { raw: { get: rawGet } }
  })
  await securityCheck({
    context: { managementToken: 'contextToken' },
    'organization-id': ORG_ID,
    'management-token': 'overrideToken'
  })
  expect(process.exitCode).toBeUndefined()
})

test('skips sso_enforced when sso_enabled dependency fails', async () => {
  mockClient('ownerD', 'owner', {
    identity_provider: { data: { enabled: false, restricted: true } }
  })
  const outName = 'skip-dependency.json'
  const outPath = path.join(process.cwd(), 'data', outName)
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath)
  await securityCheck({
    context: { managementToken: 'token' },
    'organization-id': ORG_ID,
    'output-file': outName
  })
  const json = JSON.parse(fs.readFileSync(outPath, 'utf8'))
  expect(json.sso_enabled.pass).toBe(false)
  expect(json.sso_enforced.skipped).toBe(true)
  expect(json.sso_enforced.reason).toBe('dependency_failed')
})

test.skip('active_tokens_with_long_expiry fails with offending tokens present (deprecated)', async () => {
  // Deprecated: originally tested tokens without expiry
})

test('active_tokens_with_long_expiry fails with offending long-expiry tokens present', async () => {
  mockClient('ownerE', 'owner', {
    access_tokens: {
      data: {
        items: [
          {
            revokedAt: null,
            sys: { id: 'tok1', expiresAt: '2100-01-01T00:00:00Z' }
          },
          {
            revokedAt: null,
            sys: { id: 'tok2', expiresAt: '2100-06-01T00:00:00Z' }
          }
        ]
      }
    }
  })
  const outName = 'offending-tokens-merged.json'
  const outPath = path.join(process.cwd(), 'data', outName)
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath)
  await securityCheck({
    context: { managementToken: 'token' },
    'organization-id': ORG_ID,
    'output-file': outName
  })
  const json = JSON.parse(fs.readFileSync(outPath, 'utf8'))
  expect(json.active_tokens_with_long_expiry.pass).toBe(false)
  expect(json.active_tokens_with_long_expiry.data.offendingCount).toBe(2)
  expect(process.exitCode).toBeUndefined()
})

describe('sec-check edge cases', () => {
  const { log } = require('../../../../lib/utils/log')
  let writeFileSpy
  let mkdirSpy

  beforeEach(() => {
    writeFileSpy = jest
      .spyOn(fs.promises, 'writeFile')
      .mockResolvedValue(undefined)
    mkdirSpy = jest.spyOn(fs.promises, 'mkdir').mockResolvedValue(undefined)
  })

  afterEach(() => {
    writeFileSpy.mockRestore()
    mkdirSpy.mockRestore()
  })

  function rawClient(me, memberships) {
    const rawGet = jest.fn().mockImplementation(p => {
      if (p === '/users/me') return me()
      if (p.endsWith('/organization_memberships')) return memberships()
      return Promise.resolve({})
    })
    createPlainClient.mockResolvedValue({ raw: { get: rawGet } })
    return rawGet
  }

  test('falls back to "org" in the default file name when organization id is empty', async () => {
    mockClient('ownerF', 'owner')
    await securityCheck({
      context: { managementToken: 'token' },
      'organization-id': '',
      'output-file': null
    })
    expect(writeFileSpy).toHaveBeenCalledTimes(1)
    expect(writeFileSpy.mock.calls[0][0]).toMatch(
      /^data[\\/].+-org-sec-check\.json$/
    )
  })

  test('logs when the results file cannot be written', async () => {
    mockClient('ownerG', 'owner')
    writeFileSpy.mockRejectedValue(new Error('disk full'))
    await securityCheck({
      context: { managementToken: 'token' },
      'organization-id': ORG_ID,
      'output-file': 'out.json'
    })
    expect(log).toHaveBeenCalledWith('Failed to write results file: disk full')
  })

  test('exits when the client could not be created', async () => {
    createPlainClient.mockResolvedValue(null)
    await securityCheck({
      context: { managementToken: 'token' },
      'organization-id': ORG_ID
    })
    expect(process.exitCode).toBe(1)
  })

  test('reads unwrapped user and falls back to the first membership', async () => {
    const rawGet = rawClient(
      () => Promise.resolve({ sys: { id: 'me' } }),
      () =>
        Promise.resolve({
          items: [{ role: 'owner', user: { sys: { id: 'someone-else' } } }]
        })
    )
    await securityCheck({
      context: { managementToken: 'token' },
      'organization-id': ORG_ID,
      'output-file': 'unwrapped.json'
    })
    expect(rawGet).toHaveBeenCalledWith(
      `/organizations/${ORG_ID}/organization_memberships`,
      { params: { query: 'me' } }
    )
    const json = JSON.parse(writeFileSpy.mock.calls[0][1])
    expect(json.permission_check.pass).toBe(true)
    expect(process.exitCode).toBeUndefined()
  })

  test('exits when the user has no membership', async () => {
    rawClient(
      () => Promise.resolve({ id: 'me' }),
      () => Promise.resolve({})
    )
    await securityCheck({
      context: { managementToken: 'token' },
      'organization-id': ORG_ID
    })
    expect(process.exitCode).toBe(1)
  })

  test('exits when memberships cannot be fetched', async () => {
    rawClient(
      () => Promise.resolve({ data: { sys: { id: 'me' } } }),
      () => Promise.reject(new Error('network'))
    )
    await securityCheck({
      context: { managementToken: 'token' },
      'organization-id': ORG_ID,
      'output-file': 'no-role.json'
    })
    const json = JSON.parse(writeFileSpy.mock.calls[0][1])
    expect(json.permission_check.pass).toBe(false)
    expect(process.exitCode).toBe(1)
  })

  function loadWithChecks(checks) {
    let loaded
    jest.isolateModules(() => {
      jest.doMock(
        '../../../../lib/cmds/organization_cmds/security_checks',
        () => ({ checks })
      )
      loaded = {
        securityCheck:
          require('../../../../lib/cmds/organization_cmds/sec-check')
            .securityCheck,
        createPlainClient: require('../../../../lib/utils/contentful-clients')
          .createPlainClient,
        log: require('../../../../lib/utils/log').log
      }
    })
    return loaded
  }

  function okClient() {
    return {
      raw: {
        get: jest.fn().mockImplementation(p =>
          p === '/users/me'
            ? Promise.resolve({ data: { sys: { id: 'me' } } })
            : Promise.resolve({
                data: {
                  items: [{ role: 'owner', user: { sys: { id: 'me' } } }]
                }
              })
        )
      }
    }
  }

  test('exits when no permission check is registered', async () => {
    const loaded = loadWithChecks([])
    loaded.createPlainClient.mockResolvedValue(okClient())
    await loaded.securityCheck({
      context: { managementToken: 'token' },
      'organization-id': ORG_ID
    })
    expect(process.exitCode).toBe(1)
  })

  test('records object results, errors and missing data for each check', async () => {
    const longDescription = 'A very long description '.repeat(5)
    const loaded = loadWithChecks([
      {
        id: 'permission_check',
        description: 'permission',
        run: async () => ({ pass: true, data: { checked: true } })
      },
      {
        id: 'sso_exempt_users',
        description: 'exempt',
        run: async () => true
      },
      {
        id: 'sso_exempt_users_with_mfa_disabled',
        description: 'mfa',
        run: async () => ({ pass: false })
      },
      {
        id: 'broken',
        description: longDescription,
        run: async () => {
          throw new Error('boom')
        }
      }
    ])
    loaded.createPlainClient.mockResolvedValue(okClient())
    await loaded.securityCheck({
      context: { managementToken: 'token' },
      'organization-id': ORG_ID,
      'output-file': 'mocked-checks.json'
    })

    const json = JSON.parse(writeFileSpy.mock.calls[0][1])
    expect(json).toEqual({
      permission_check: {
        description: 'permission',
        pass: true,
        data: { checked: true }
      },
      sso_exempt_users: { description: 'exempt', pass: true },
      sso_exempt_users_with_mfa_disabled: { description: 'mfa', pass: false },
      broken: { description: longDescription, pass: false, reason: 'error' }
    })
    const table = loaded.log.mock.calls.at(-1)[0]
    expect(table).toContain('{"checked":true}')
    expect(table).toContain('{"exemptCount":0}')
    expect(table).toContain('{"mfaDisabledCount":0}')
    expect(table).toContain('{"error":true}')
    expect(table).toContain('…')
    expect(process.exitCode).toBeUndefined()
  })

  test('does not write a results file for a non-string, non-flag output option', async () => {
    const rawGet = mockClient('ownerH', 'owner')
    await securityCheck({
      context: { managementToken: 'token' },
      'organization-id': ORG_ID,
      'output-file': 42
    })
    expect(rawGet).toHaveBeenCalled()
    expect(mkdirSpy).not.toHaveBeenCalled()
    expect(writeFileSpy).not.toHaveBeenCalled()
  })
})

describe('sec-check exit code', () => {
  const secCheck = require('../../../../lib/cmds/organization_cmds/sec-check')
  const logUtils = require('../../../../lib/utils/log')
  const logFns = ['log', 'logError', 'error', 'warning'].map(n => logUtils[n])
  const isTable = args =>
    typeof args[0] === 'string' && args[0].includes('Check ID')
  const failingArgv = () => ({
    context: { managementToken: 'token' },
    'organization-id': ORG_ID
  })

  afterEach(() => logFns.forEach(fn => fn.mockReset()))

  test('exit code is the last step', async () => {
    mockClient('user123', 'member')
    let late = false
    let exitCodeAtTable = 'table not logged'
    logUtils.log.mockImplementation((...args) => {
      if (!isTable(args)) return
      exitCodeAtTable = process.exitCode
      // fires on the next turn of the event loop: if it runs before securityCheck
      // resolves, something after the table waited on a timer or I/O
      setImmediate(() => {
        late = true
      })
    })

    await securityCheck(failingArgv())

    const calls = logUtils.log.mock.calls
    expect(isTable(calls[calls.length - 1])).toBe(true)
    expect(exitCodeAtTable).toBeUndefined()
    expect(process.exitCode).toBe(1)
    expect(late).toBe(false)
  })

  test('nothing else is printed with the table', async () => {
    mockClient('user123', 'member')
    const events = []
    const record = name => () => {
      events.push(name)
      return true
    }
    logUtils.log.mockImplementation((...args) =>
      events.push(isTable(args) ? 'table' : 'log')
    )
    logUtils.logError.mockImplementation(record('logError'))
    logUtils.error.mockImplementation(record('error'))
    logUtils.warning.mockImplementation(record('warning'))
    const spies = [
      jest.spyOn(process.stdout, 'write').mockImplementation(record('stdout')),
      jest.spyOn(process.stderr, 'write').mockImplementation(record('stderr')),
      jest.spyOn(console, 'error').mockImplementation(record('console.error'))
    ]

    try {
      // the real handler, wrapped in handleAsyncError
      await secCheck.handler(failingArgv())
    } finally {
      spies.forEach(spy => spy.mockRestore())
    }

    expect(events).toContain('table')
    expect(events.slice(events.indexOf('table') + 1)).toEqual([])
    expect(logUtils.logError).not.toHaveBeenCalled()
    expect(process.exitCode).toBe(1)
  })
})
