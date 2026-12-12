const {
  isAppInstalled,
  installApp,
  checkAndInstallAppInEnvironments
} = require('../../../lib/utils/app-installation')

jest.mock('../../../lib/utils/actions')
jest.mock('../../../lib/utils/log')

const spaceId = 'SPACE_ID'
const environmentId = 'ENV_ID'
const appId = 'APP_ID'

const client = {
  appInstallation: {
    get: jest.fn()
  },
  raw: {
    put: jest.fn()
  }
}

describe('app installation utils', () => {
  beforeEach(() => {
    jest.resetAllMocks()
  })

  test('uses the right call parameters', async () => {
    await isAppInstalled(client, {
      spaceId,
      environmentId,
      appId
    })

    expect(client.appInstallation.get).toHaveBeenCalledTimes(1)
    expect(client.appInstallation.get).toHaveBeenCalledWith({
      spaceId,
      environmentId,
      appDefinitionId: appId
    })
  })

  test('properly handles a truthy check', async () => {
    const isInstalled = await isAppInstalled(client, {
      spaceId,
      environmentId,
      appId
    })

    expect(isInstalled).toBeTruthy()
  })

  test('properly handles a faulty check', async () => {
    client.appInstallation.get = jest.fn().mockImplementationOnce(async () => {
      throw { name: 'NotFound' }
    })

    const isInstalled = await isAppInstalled(client, {
      spaceId,
      environmentId,
      appId
    })

    expect(isInstalled).toBeFalsy()
  })

  test('can install an app in an environment', async () => {
    await installApp(client, {
      spaceId,
      environmentId,
      appId
    })

    expect(client.raw.put).toHaveBeenCalledTimes(1)
  })

  test('can handle arrays when installing apps', async () => {
    await installApp(client, {
      spaceId,
      environmentId: [environmentId, environmentId],
      appId
    })

    expect(client.raw.put).toHaveBeenCalledTimes(2)
  })
})

describe('isAppInstalled errors', () => {
  test('rethrows errors other than NotFound', async () => {
    const boom = { name: 'AccessDenied' }
    const failingClient = {
      appInstallation: { get: jest.fn().mockRejectedValue(boom) }
    }
    await expect(
      isAppInstalled(failingClient, { spaceId, environmentId, appId })
    ).rejects.toBe(boom)
  })
})

describe('checkAndInstallAppInEnvironments', () => {
  const { confirmation } = require('../../../lib/utils/actions')
  const { warning } = require('../../../lib/utils/log')
  const environmentIds = ['source', 'target']
  const hint = { hint: 'Pass --yes to install the Merge app without a prompt.' }

  function clientWith({ source, target }) {
    const installed = { source, target }
    return {
      appInstallation: {
        get: jest.fn(async ({ environmentId }) => {
          if (!installed[environmentId]) throw { name: 'NotFound' }
        })
      },
      raw: { put: jest.fn() }
    }
  }
  const putPaths = c => c.raw.put.mock.calls.map(call => call[0])
  const path = env =>
    `/spaces/${spaceId}/environments/${env}/app_installations/${appId}`

  beforeEach(() => {
    confirmation.mockReset()
    warning.mockReset()
  })

  test('returns true without changes when installed in both', async () => {
    const c = clientWith({ source: true, target: true })
    await expect(
      checkAndInstallAppInEnvironments(c, spaceId, environmentIds, appId, false)
    ).resolves.toBe(true)
    expect(c.raw.put).not.toHaveBeenCalled()
    expect(confirmation).not.toHaveBeenCalled()
  })

  test('installs in both without prompting when --yes is passed', async () => {
    const c = clientWith({ source: false, target: true })
    await expect(
      checkAndInstallAppInEnvironments(c, spaceId, environmentIds, appId, true)
    ).resolves.toBe(true)
    expect(putPaths(c)).toEqual([path('source'), path('target')])
    expect(confirmation).not.toHaveBeenCalled()
  })

  test('asks once and installs in both when missing everywhere', async () => {
    confirmation.mockResolvedValue(true)
    const c = clientWith({ source: false, target: false })
    await expect(
      checkAndInstallAppInEnvironments(c, spaceId, environmentIds, appId, false)
    ).resolves.toBe(true)
    expect(warning).toHaveBeenCalledWith(
      'The Merge app is not installed in any of the environments. Environment ids: source, target'
    )
    expect(confirmation).toHaveBeenCalledWith(
      'Do you want to install the Merge app in both environments?',
      hint
    )
    expect(putPaths(c)).toEqual([path('source'), path('target')])
  })

  test('returns false when the user declines installing in both', async () => {
    confirmation.mockResolvedValue(false)
    const c = clientWith({ source: false, target: false })
    await expect(
      checkAndInstallAppInEnvironments(c, spaceId, environmentIds, appId, false)
    ).resolves.toBe(false)
    expect(c.raw.put).not.toHaveBeenCalled()
  })

  test('asks for the one missing environment and installs there', async () => {
    confirmation.mockResolvedValue(true)
    const c = clientWith({ source: true, target: false })
    await expect(
      checkAndInstallAppInEnvironments(c, spaceId, environmentIds, appId, false)
    ).resolves.toBe(true)
    expect(warning).toHaveBeenCalledWith(
      'The Merge app is not installed in the environment with id: target'
    )
    expect(confirmation).toHaveBeenCalledWith(
      'Do you want to install the Merge app in the environment with id: target',
      hint
    )
    expect(putPaths(c)).toEqual([path('target')])
  })

  test('returns false when the user declines the missing environment', async () => {
    confirmation.mockResolvedValue(false)
    const c = clientWith({ source: false, target: true })
    await expect(
      checkAndInstallAppInEnvironments(c, spaceId, environmentIds, appId, false)
    ).resolves.toBe(false)
    expect(c.raw.put).not.toHaveBeenCalled()
  })
})
