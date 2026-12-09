const {
  accessTokenCreate
} = require('../../../../../lib/cmds/space_cmds/accesstoken_cmds/create')
const { getContext } = require('../../../../../lib/context')
const {
  createManagementClient
} = require('../../../../../lib/utils/contentful-clients')

jest.mock('../../../../../lib/context')
jest.mock('../../../../../lib/utils/contentful-clients')
jest.mock('../../../../../lib/utils/log')

const { success } = require('../../../../../lib/utils/log')

const mockedAccessTokenData = {
  name: 'access token name',
  description: 'some example description'
}
const createApiKeyStub = jest.fn().mockResolvedValue(mockedAccessTokenData)
const getApiKeysStub = jest.fn()

const fakeClient = {
  getSpace: async () => ({
    createApiKey: createApiKeyStub,
    getApiKeys: getApiKeysStub
  })
}
createManagementClient.mockResolvedValue(fakeClient)

getContext.mockResolvedValue({
  managementToken: 'mockedToken'
})

afterEach(() => {
  createApiKeyStub.mockClear()
  getApiKeysStub.mockClear()
  createManagementClient.mockClear()
  success.mockClear()
})

test('create new access token', async () => {
  getApiKeysStub.mockResolvedValue({
    items: []
  })
  const result = await accessTokenCreate({
    ...mockedAccessTokenData,
    context: {
      activeSpaceId: 'some-space-id'
    }
  })
  expect(result).toBeTruthy()
  expect(createManagementClient).toHaveBeenCalledTimes(1)
  expect(createApiKeyStub).toHaveBeenCalledTimes(1)
  expect(createApiKeyStub.mock.calls[0][0]).toEqual(mockedAccessTokenData)
})

test('create new access token with specified environment', async () => {
  const specificEnvironmentAccessToken = {
    name: 'access token name',
    description: 'some example description',
    environments: [
      {
        sys: {
          id: 'test-env',
          linkType: 'Environment',
          type: 'Link'
        }
      }
    ]
  }

  getApiKeysStub.mockResolvedValue({
    items: []
  })
  const result = await accessTokenCreate({
    ...mockedAccessTokenData,
    environment: 'test-env',
    context: {
      activeSpaceId: 'some-space-id'
    }
  })
  expect(result).toBeTruthy()
  expect(createManagementClient).toHaveBeenCalledTimes(1)
  expect(createApiKeyStub).toHaveBeenCalledTimes(1)
  expect(createApiKeyStub.mock.calls[0][0]).toEqual(
    specificEnvironmentAccessToken
  )
})

test('return existing access token', async () => {
  getApiKeysStub.mockResolvedValue({
    items: [mockedAccessTokenData]
  })
  const result = await accessTokenCreate({
    ...mockedAccessTokenData,
    context: {
      activeSpaceId: 'some-space-id'
    }
  })
  expect(result).toBeTruthy()
  expect(createManagementClient).toHaveBeenCalledTimes(1)
  expect(createApiKeyStub).not.toHaveBeenCalled()
})

test('create access token - throws error when sth goes wrong', async () => {
  const errorMessage = 'Unable to create access token because of reasons'
  getApiKeysStub.mockRejectedValueOnce(new Error(errorMessage))
  await expect(
    accessTokenCreate({
      context: {
        activeSpaceId: 'some-space-id'
      }
    })
  ).rejects.toThrow(errorMessage)
  expect(createManagementClient).toHaveBeenCalledTimes(1)
  expect(createApiKeyStub).not.toHaveBeenCalled()
})

test('create new access token silently', async () => {
  getApiKeysStub.mockResolvedValue({ items: [] })
  const result = await accessTokenCreate({
    ...mockedAccessTokenData,
    silent: true,
    context: { activeSpaceId: 'some-space-id' }
  })
  expect(result).toEqual(mockedAccessTokenData)
  expect(createApiKeyStub).toHaveBeenCalledTimes(1)
  expect(success).not.toHaveBeenCalled()
})

test('return existing access token silently', async () => {
  getApiKeysStub.mockResolvedValue({ items: [mockedAccessTokenData] })
  const result = await accessTokenCreate({
    ...mockedAccessTokenData,
    silent: true,
    context: { activeSpaceId: 'some-space-id' }
  })
  expect(result).toEqual(mockedAccessTokenData)
  expect(createApiKeyStub).not.toHaveBeenCalled()
  expect(success).not.toHaveBeenCalled()
})

test('logs success when not silent', async () => {
  getApiKeysStub.mockResolvedValue({ items: [mockedAccessTokenData] })
  await accessTokenCreate({
    ...mockedAccessTokenData,
    context: { activeSpaceId: 'some-space-id' }
  })
  expect(success).toHaveBeenCalledTimes(1)
  expect(success.mock.calls[0][0]).toContain('already existing access token')
})
