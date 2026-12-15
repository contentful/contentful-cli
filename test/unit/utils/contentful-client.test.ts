import {
  createManagementClient,
  createPlainClient
} from '../../../lib/utils/contentful-clients'
import { createClient } from 'contentful-management'
import { getContext } from '../../../lib/context'
import { agentFromProxy } from '../../../lib/utils/proxy'
import { getApplicationHeader } from '../../../lib/utils/user-agent'

jest.mock('contentful-management', () => ({ createClient: jest.fn() }))
jest.mock('../../../lib/utils/user-agent')
jest.mock('../../../lib/context')
jest.mock('../../../lib/utils/proxy')

const mockedCreateClient = createClient as jest.Mock
const mockedGetContext = getContext as jest.Mock
const mockedAgentFromProxy = agentFromProxy as jest.Mock
const httpsAgent = { agent: true }
const proxy = { host: 'proxy.local', port: 8080 }
const application = 'test-application'

let logSpy: jest.SpyInstance
beforeEach(() => {
  jest.mocked(getApplicationHeader).mockResolvedValue(application)
  mockedAgentFromProxy.mockReturnValue({ httpsAgent })
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined)
})
afterEach(() => {
  logSpy.mockRestore()
  jest.resetAllMocks()
})

describe('contentful-client', () => {
  test.each([
    ['management', createManagementClient],
    ['plain', createPlainClient]
  ])(
    'passes the application header to the %s client',
    async (_, createClientFactory) => {
      mockedGetContext.mockResolvedValue({})

      await createClientFactory({
        accessToken: 'accessToken',
        feature: 'test'
      })

      expect(mockedCreateClient).toHaveBeenCalledTimes(1)
      expect(mockedCreateClient.mock.calls[0][0]).toEqual(
        expect.objectContaining({ application, feature: 'test' })
      )
    }
  )
})

describe('createManagementClient', () => {
  test('uses an https agent built from the context proxy', async () => {
    mockedGetContext.mockResolvedValue({
      proxy,
      host: 'api.eu.contentful.com',
      insecure: true
    })
    await createManagementClient({ accessToken: 'token' })
    expect(mockedAgentFromProxy).toHaveBeenCalledWith(proxy)
    expect(mockedCreateClient).toHaveBeenCalledWith(
      {
        accessToken: 'token',
        application,
        httpsAgent,
        host: 'api.eu.contentful.com',
        insecure: true
      },
      { type: 'legacy' }
    )
  })

  test('passes the proxy through when rawProxy is set', async () => {
    mockedGetContext.mockResolvedValue({ proxy, rawProxy: true })
    await createManagementClient({ accessToken: 'token' })
    expect(mockedAgentFromProxy).not.toHaveBeenCalled()
    expect(mockedCreateClient.mock.calls[0][0]).toMatchObject({
      proxy,
      application
    })
    expect(mockedCreateClient.mock.calls[0][0]).not.toHaveProperty('httpsAgent')
  })
})

describe('createPlainClient', () => {
  test('defaults to api.contentful.com with an https agent', async () => {
    mockedGetContext.mockResolvedValue({ proxy })
    const defaults = { spaceId: 'space' }
    await createPlainClient({ accessToken: 'token' }, defaults)
    expect(mockedCreateClient).toHaveBeenCalledWith(
      {
        accessToken: 'token',
        httpsAgent,
        host: 'api.contentful.com',
        insecure: undefined,
        application
      },
      { type: 'plain', defaults }
    )
    expect(logSpy).not.toHaveBeenCalled()
  })

  test('uses the context host and passes the raw proxy through', async () => {
    mockedGetContext.mockResolvedValue({
      proxy,
      rawProxy: true,
      host: 'api.eu.contentful.com'
    })
    await createPlainClient({ accessToken: 'token' })
    expect(mockedCreateClient).toHaveBeenCalledWith(
      expect.objectContaining({ proxy, host: 'api.eu.contentful.com' }),
      { type: 'plain', defaults: {} }
    )
    expect(logSpy).toHaveBeenCalledWith(
      'Overriding default host with: api.eu.contentful.com'
    )
  })

  test('a host param wins over the context host', async () => {
    mockedGetContext.mockResolvedValue({ host: 'api.eu.contentful.com' })
    await createPlainClient({ accessToken: 'token', host: 'api.flinkly.com' })
    expect(mockedCreateClient.mock.calls[0][0].host).toBe('api.flinkly.com')
  })
})
