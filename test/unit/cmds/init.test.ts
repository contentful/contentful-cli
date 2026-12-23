import { handler, init } from '../../../lib/cmds/init'
import type { Analytics } from '@segment/analytics-node'
import { cliInvocation } from '../../../lib/utils/telemetry'
import greetings from '../../../lib/cmds/init/greetings'
import success from '../../../lib/cmds/init/success'
import { getPreviewApiKey } from '../../../lib/cmds/init/apikey'
import { getSpace } from '../../../lib/cmds/init/space'
import { login } from '../../../lib/cmds/login'
import { getContext } from '../../../lib/context'
import { prompt } from '../../../lib/utils/actions'

jest.mock('../../../lib/cmds/init/greetings')
jest.mock('../../../lib/cmds/init/success')
jest.mock('../../../lib/cmds/init/apikey')
jest.mock('../../../lib/cmds/init/space')
jest.mock('../../../lib/cmds/login')
jest.mock('../../../lib/context')
jest.mock('../../../lib/utils/actions')

const mocks = {
  getContext: getContext as jest.Mock,
  login: login as jest.Mock,
  getSpace: getSpace as jest.Mock,
  getPreviewApiKey: getPreviewApiKey as jest.Mock,
  prompt: prompt as jest.Mock
}

const space = {
  sys: { id: 'space-id' },
  getEnvironments: jest.fn()
}

beforeEach(() => {
  jest.clearAllMocks()
  mocks.getContext.mockResolvedValue({ managementToken: 'token' })
  mocks.getSpace.mockResolvedValue(space)
  space.getEnvironments.mockResolvedValue({ items: [{ sys: { id: 'env' } }] })
  mocks.getPreviewApiKey.mockResolvedValue('preview-key')
  mocks.prompt.mockResolvedValue({ connectionType: 'GraphQL' })
})

test('guides a logged in user to their first request', async () => {
  await init()

  expect(greetings).toHaveBeenCalled()
  expect(login).not.toHaveBeenCalled()
  expect(getSpace).toHaveBeenCalledWith(
    { managementToken: 'token' },
    expect.any(Function)
  )
  expect(getPreviewApiKey).toHaveBeenCalledWith(space, 'env')
  expect(prompt).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'connectionType' })
  )
  expect(success).toHaveBeenCalledWith({
    accessToken: 'preview-key',
    connectionType: 'GraphQL',
    spaceId: 'space-id',
    environmentId: 'env'
  })
})

test('falls back to master when the first environment has no id', async () => {
  space.getEnvironments.mockResolvedValue({ items: [{ sys: { id: '' } }] })

  await init()

  expect(getPreviewApiKey).toHaveBeenCalledWith(space, 'master')
  expect(success).toHaveBeenCalledWith(
    expect.objectContaining({ environmentId: 'master' })
  )
})

test('logs in first when there is no token', async () => {
  mocks.getContext.mockResolvedValue({})
  mocks.login.mockResolvedValue('new-token')

  await init()

  expect(login).toHaveBeenCalledWith({
    context: { managementToken: 'new-token' }
  })
  expect(getSpace).toHaveBeenCalledWith(
    { managementToken: 'new-token' },
    expect.any(Function)
  )
})

test('stops when login yields no token', async () => {
  const consoleLog = jest.spyOn(console, 'log').mockReturnValue(undefined)
  mocks.getContext.mockResolvedValue({})
  mocks.login.mockResolvedValue(undefined)

  await init()

  expect(consoleLog).toHaveBeenCalledWith(
    expect.stringContaining("We couldn't find your access token")
  )
  expect(getSpace).not.toHaveBeenCalled()
  expect(success).not.toHaveBeenCalled()
  consoleLog.mockRestore()
})

const invocationId = '28198df7-d4c2-4ea8-b1b6-dd9a0ee43290'

function trackedInit(startedAt = new Date()) {
  const track = jest.fn()
  const flush = jest.fn().mockResolvedValue(undefined)
  const invocation = {
    invocationId,
    startedAt,
    sender: Promise.resolve({ track } as unknown as Analytics),
    flush
  }
  return { argv: { [cliInvocation]: invocation }, track, flush }
}

function events(track: jest.Mock) {
  return track.mock.calls.map(([event]) => {
    expect(event).toMatchObject({
      anonymousId: invocationId,
      timestamp: expect.any(Date)
    })
    expect(event.properties).toMatchObject({
      command: 'init',
      invocation_id: invocationId
    })
    const properties = { ...event.properties }
    delete properties.command
    delete properties.invocation_id
    return [event.event, properties]
  })
}

test('reports reached milestones and completion before the CLI flush', async () => {
  const { argv, track, flush } = trackedInit()
  mocks.getSpace.mockImplementationOnce(async (_context, progress) => {
    progress('space_select', 'started')
    progress('space_select', 'completed')
    return space
  })

  flush.mockImplementationOnce(async () => {
    expect(success).toHaveBeenCalledTimes(1)
    expect(events(track)).toEqual([
      [
        'contentful_cli_command_progress',
        { step: 'space_select', status: 'started' }
      ],
      [
        'contentful_cli_command_progress',
        { step: 'space_select', status: 'completed' }
      ],
      [
        'contentful_cli_command_progress',
        { step: 'standard_setup', status: 'started' }
      ],
      [
        'contentful_cli_command_progress',
        { step: 'standard_setup', status: 'completed' }
      ],
      [
        'contentful_cli_command_completed',
        { flow: 'standard', outcome: 'ok', duration_ms: expect.any(Number) }
      ]
    ])
  })

  await handler(argv as Parameters<typeof handler>[0])
  expect(flush).toHaveBeenCalledTimes(1)
})

test('records sign-in completion if the user signs in', async () => {
  const { argv, track } = trackedInit()
  mocks.getContext.mockResolvedValueOnce({})
  mocks.login.mockResolvedValueOnce('new-token')

  await init(argv)

  expect(events(track).slice(0, 2)).toEqual([
    ['contentful_cli_command_progress', { step: 'sign_in', status: 'started' }],
    [
      'contentful_cli_command_progress',
      { step: 'sign_in', status: 'completed' }
    ]
  ])
})

test('records declined sign-in as one interruption and resolves normally', async () => {
  const { argv, track } = trackedInit()
  const log = jest.spyOn(console, 'log').mockReturnValue(undefined)
  mocks.getContext.mockResolvedValueOnce({})
  mocks.login.mockResolvedValueOnce(undefined)

  try {
    await expect(init(argv)).resolves.toBeUndefined()
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("We couldn't find your access token")
    )
    expect(events(track)).toEqual([
      [
        'contentful_cli_command_progress',
        { step: 'sign_in', status: 'started' }
      ],
      [
        'contentful_cli_command_failed',
        {
          step: 'sign_in',
          outcome: 'interrupted',
          duration_ms: expect.any(Number)
        }
      ]
    ])
  } finally {
    log.mockRestore()
  }
})

test.each([
  ['AccessDenied', 'access_denied'],
  ['403 Forbidden', 'access_denied'],
  ['Error', 'unexpected_error']
])(
  'records a fixed failure category for %s without changing the error',
  async (name, category) => {
    const { argv, track } = trackedInit()
    const error = Object.assign(new Error('private API error details'), {
      name
    })
    space.getEnvironments.mockRejectedValueOnce(error)

    await expect(init(argv)).rejects.toBe(error)

    expect(events(track)).toEqual([
      [
        'contentful_cli_command_progress',
        { step: 'standard_setup', status: 'started' }
      ],
      [
        'contentful_cli_command_failed',
        {
          step: 'standard_setup',
          outcome: 'error',
          failure_category: category,
          duration_ms: expect.any(Number)
        }
      ]
    ])
  }
)

test('records an early error under init and clamps elapsed time to zero', async () => {
  const { argv, track } = trackedInit(new Date(Date.now() + 100000))
  mocks.getContext.mockRejectedValueOnce('private setup failure')

  await expect(init(argv)).rejects.toBe('private setup failure')

  expect(events(track)).toEqual([
    [
      'contentful_cli_command_failed',
      {
        step: 'init',
        outcome: 'error',
        failure_category: 'unexpected_error',
        duration_ms: 0
      }
    ]
  ])
})

test('finishes setup with a disabled sender', async () => {
  const { argv, track } = trackedInit()
  argv[cliInvocation].sender = Promise.resolve(undefined)

  await expect(init(argv)).resolves.toBeUndefined()
  expect(success).toHaveBeenCalledTimes(1)
  expect(track).not.toHaveBeenCalled()
})

test('finishes setup when the sender rejects an event', async () => {
  const { argv, track } = trackedInit()
  track.mockImplementation(() => {
    throw new Error('sender unavailable')
  })

  await expect(init(argv)).resolves.toBeUndefined()
  expect(track).toHaveBeenCalled()
  expect(success).toHaveBeenCalledTimes(1)
})
