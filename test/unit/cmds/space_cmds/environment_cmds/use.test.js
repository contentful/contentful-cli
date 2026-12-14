const {
  environmentUse
} = require('../../../../../lib/cmds/space_cmds/environment_cmds/use')

const {
  createManagementClient
} = require('../../../../../lib/utils/contentful-clients')
const {
  setContext,
  getContext,
  storeRuntimeConfig
} = require('../../../../../lib/context')

jest.mock('../../../../../lib/utils/contentful-clients')
jest.mock('../../../../../lib/context')
jest.mock('../../../../../lib/utils/actions')
jest.mock('../../../../../lib/utils/log')

const getEnvironment = jest.fn().mockResolvedValue({
  sys: {
    id: 'test'
  },
  name: 'test'
})

createManagementClient.mockReturnValue({
  getSpace: jest.fn().mockResolvedValue({
    sys: {
      id: 'mocked'
    },
    name: 'mocked',
    getEnvironment
  })
})

afterEach(() => {
  getContext.mockClear()
  setContext.mockClear()
})

test('it writes the environment id to contentfulrc.json', async () => {
  getContext.mockResolvedValue({
    managementToken: 'managementToken',
    activeSpaceId: 'spaceId'
  })
  const stubArgv = {
    context: {
      managementToken: 'managementToken',
      activeSpaceId: 'spaceId'
    },
    environmentId: 'test'
  }
  await environmentUse(stubArgv)
  expect(setContext.mock.calls[0][0]).toEqual({ activeEnvironmentId: 'test' })
})

test('it prompts for an environment when no id is passed', async () => {
  const { prompt } = jest.requireMock('../../../../../lib/utils/actions')
  const { success } = jest.requireMock('../../../../../lib/utils/log')
  const getEnvironments = jest.fn().mockResolvedValue({
    items: [
      { name: 'staging', sys: { id: 'staging' } },
      { name: 'dev', sys: { id: 'dev' } }
    ],
    total: 2
  })
  createManagementClient.mockResolvedValueOnce({
    getSpace: jest.fn().mockResolvedValue({
      sys: { id: 'mocked' },
      name: 'mocked',
      getEnvironment,
      getEnvironments
    })
  })
  prompt.mockResolvedValueOnce({ environmentId: 'test' })

  const result = await environmentUse({
    context: { managementToken: 'managementToken', activeSpaceId: 'spaceId' }
  })

  const [[question], options] = prompt.mock.calls[0]
  expect(question.choices.slice(0, 2)).toEqual([
    { name: 'dev (dev)', value: 'dev' },
    { name: 'staging (staging)', value: 'staging' }
  ])
  expect(question.choices[2].type).toBe('separator')
  expect(options.hint).toContain('--environment-id')
  expect(getEnvironment).toHaveBeenCalledWith('test')
  expect(setContext).toHaveBeenCalledWith({ activeEnvironmentId: 'test' })
  expect(storeRuntimeConfig).toHaveBeenCalled()
  expect(success.mock.calls.at(-1)[0]).toContain('Now using Environment test')
  expect(result).toEqual({ sys: { id: 'test' }, name: 'test' })
})
