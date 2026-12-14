const {
  environmentCreate
} = require('../../../../../lib/cmds/space_cmds/environment_cmds/create')
const { getContext } = require('../../../../../lib/context')
const {
  createManagementClient
} = require('../../../../../lib/utils/contentful-clients')

jest.mock('../../../../../lib/context')
jest.mock('../../../../../lib/utils/log')
jest.mock('../../../../../lib/utils/contentful-clients')

const environmentData = {
  name: 'environment name',
  sys: {
    id: 'environmentId'
  }
}

const defaults = {
  context: {
    managementToken: 'management-token',
    activeSpaceId: 'someSpaceID'
  },
  environmentId: 'test'
}

const createEnvironmentWithIdStub = jest.fn().mockResolvedValue(environmentData)

const fakeClient = {
  getSpace: async () => ({
    createEnvironmentWithId: createEnvironmentWithIdStub
  })
}
createManagementClient.mockResolvedValue(fakeClient)

getContext.mockResolvedValue({
  managementToken: 'mockedToken'
})

afterEach(() => {
  createEnvironmentWithIdStub.mockClear()
  createManagementClient.mockClear()
})

test('create new environment with id', async () => {
  const result = await environmentCreate(defaults)
  expect(result).toBeTruthy()
  expect(createManagementClient).toHaveBeenCalledTimes(1)
  expect(createEnvironmentWithIdStub).toHaveBeenCalledTimes(1)
  expect(createEnvironmentWithIdStub.mock.calls[0][0]).toBe('test')
  expect(createEnvironmentWithIdStub.mock.calls[0][1]).toEqual({})
})

test('create new environment with id and name', async () => {
  const result = await environmentCreate({
    ...defaults,
    name: 'test'
  })
  expect(result).toBeTruthy()
  expect(createManagementClient).toHaveBeenCalledTimes(1)
  expect(createEnvironmentWithIdStub).toHaveBeenCalledTimes(1)
  expect(createEnvironmentWithIdStub.mock.calls[0][0]).toBe('test')
  expect(createEnvironmentWithIdStub.mock.calls[0][1]).toEqual({
    name: 'test'
  })
  expect(createEnvironmentWithIdStub.mock.calls[0].length).toEqual(2) // should not send source param
})

test('create new environment with id and name and source', async () => {
  const result = await environmentCreate({
    ...defaults,
    name: 'test',
    source: 'srcEnv'
  })
  expect(result).toBeTruthy()
  expect(createManagementClient).toHaveBeenCalledTimes(1)
  expect(createEnvironmentWithIdStub).toHaveBeenCalledTimes(1)
  expect(createEnvironmentWithIdStub.mock.calls[0][0]).toBe('test')
  expect(createEnvironmentWithIdStub.mock.calls[0][1]).toEqual({
    name: 'test'
  })
  expect(createEnvironmentWithIdStub.mock.calls[0][2]).toEqual('srcEnv')
})

describe('--await-processing', () => {
  const logging = jest.requireMock('../../../../../lib/utils/log')
  const delay = jest.spyOn(require('bluebird'), 'delay')
  const getEnvironment = jest.fn()
  const statusOf = id => ({ sys: { status: { sys: { id } } } })

  beforeEach(() => {
    jest.clearAllMocks()
    delay.mockResolvedValue()
    createManagementClient.mockResolvedValue({
      getSpace: async () => ({
        createEnvironmentWithId: createEnvironmentWithIdStub,
        getEnvironment
      })
    })
  })

  const run = processingTimeout =>
    environmentCreate({
      ...defaults,
      awaitProcessing: true,
      processingTimeout
    })

  test('polls until the environment is ready', async () => {
    getEnvironment
      .mockResolvedValueOnce(statusOf('queued'))
      .mockResolvedValue(statusOf('ready'))

    await run(5)

    expect(getEnvironment).toHaveBeenCalledWith('environmentId')
    expect(delay).toHaveBeenCalledWith(3000)
    expect(delay).toHaveBeenCalledTimes(1)
    expect(logging.log).toHaveBeenCalledWith('Waiting for processing...')
    expect(logging.success).toHaveBeenCalledWith(
      'Successfully processed new environment environment name (environmentId)'
    )
    expect(logging.log).not.toHaveBeenCalledWith(
      expect.stringContaining('awaiting processing time is over')
    )
  })

  test('reports a failed environment', async () => {
    getEnvironment.mockResolvedValue(statusOf('failed'))

    await run(5)

    expect(logging.error).toHaveBeenCalledWith('Environment creation failed')
    expect(delay).not.toHaveBeenCalled()
  })

  test('gives up after the timeout', async () => {
    getEnvironment.mockResolvedValue(statusOf('queued'))

    // 0.1 min = 6000ms = 2 tries of 3000ms
    await run(0.1)

    expect(delay).toHaveBeenCalledTimes(2)
    expect(logging.log).toHaveBeenCalledWith(
      'The environment is not ready and the awaiting processing time is over'
    )
  })
})
