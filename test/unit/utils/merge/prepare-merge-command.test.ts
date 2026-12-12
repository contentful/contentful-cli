import { prepareMergeCommand } from '../../../../lib/utils/merge/prepare-merge-command'
import { checkAndInstallAppInEnvironments } from '../../../../lib/utils/app-installation'
import { createPlainClient } from '../../../../lib/utils/contentful-clients'
import { getAppDefinitionId } from '../../../../lib/utils/app-actions-config'

jest.mock('../../../../lib/utils/app-installation')
jest.mock('../../../../lib/utils/contentful-clients')

const mockedCheck = checkAndInstallAppInEnvironments as jest.Mock
const mockedCreatePlainClient = createPlainClient as jest.Mock

const client = { id: 'client' }
const context = {
  managementToken: 'token',
  activeSpaceId: 'space',
  host: 'api.flinkly.com' as const
}

beforeEach(() => {
  mockedCreatePlainClient.mockResolvedValue(client)
})
afterEach(() => jest.resetAllMocks())

test('returns the client and merge app id once the app is installed', async () => {
  mockedCheck.mockResolvedValue(true)
  const result = await prepareMergeCommand({
    context,
    sourceEnvironmentId: 'source',
    targetEnvironmentId: 'target',
    yes: true
  })
  const mergeAppId = getAppDefinitionId('api.flinkly.com')
  expect(result).toEqual({
    activeSpaceId: 'space',
    host: 'api.flinkly.com',
    client,
    mergeAppId
  })
  expect(mockedCreatePlainClient).toHaveBeenCalledWith({ accessToken: 'token' })
  expect(mockedCheck).toHaveBeenCalledWith(
    client,
    'space',
    ['source', 'target'],
    mergeAppId,
    true
  )
})

test('prompts (yes=false) when --yes is not passed', async () => {
  mockedCheck.mockResolvedValue(true)
  await prepareMergeCommand({
    context,
    sourceEnvironmentId: 'source',
    targetEnvironmentId: 'target'
  })
  expect(mockedCheck.mock.calls[0][4]).toBe(false)
})

test('rejects identical source and target environments', async () => {
  await expect(
    prepareMergeCommand({
      context,
      sourceEnvironmentId: 'same',
      targetEnvironmentId: 'same'
    })
  ).rejects.toThrow('Source and target environments cannot be the same.')
  expect(mockedCheck).not.toHaveBeenCalled()
})

test('throws when the app could not be installed', async () => {
  mockedCheck.mockResolvedValue(false)
  await expect(
    prepareMergeCommand({
      context,
      sourceEnvironmentId: 'source',
      targetEnvironmentId: 'target'
    })
  ).rejects.toThrow('Merge app could not be installed in the environments.')
})
