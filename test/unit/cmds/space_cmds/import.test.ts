import { importSpace } from '../../../../lib/cmds/space_cmds/import'

import { version } from '../../../../package.json'
import { getContext } from '../../../../lib/context'
import contentfulImport from 'contentful-import'

jest.mock('@vercel/detect-agent', () => ({
  determineAgent: jest
    .fn()
    .mockResolvedValue({ isAgent: true, agent: { name: 'claude' } })
}))

jest.mock('../../../../lib/context')
jest.mock('contentful-import', () => jest.fn())
jest.mock('../../../../lib/utils/log')

const mocks = {
  getContext: getContext as jest.MockedFunction<any>
}

mocks.getContext.mockResolvedValue({ managementToken: 'managementToken' })

test('it should pass all args to contentful-import', async () => {
  const stubArgv = {
    context: {
      activeSpaceId: 'spaceId',
      managementToken: 'managementToken'
    },
    skipContentModel: false,
    skipLocales: false,
    host: 'api.contentful.com',
    skipContentPublishing: false,
    skipContentUpdates: true,
    skipAssetUpdates: true,
    managementFeature: 'space-import',
    uploadAssets: true,
    assetsDirectory: 'assets'
  }
  await importSpace(stubArgv)
  const result = {
    ...stubArgv,
    managementApplication: `contentful.cli/${version}; ai-agent claude`,
    managementToken: 'managementToken',
    spaceId: 'spaceId',
    environmentId: undefined,
    host: undefined,
    headers: {},
    skipContentUpdates: true,
    skipAssetUpdates: true,
    uploadAssets: true,
    assetsDirectory: 'assets'
  }
  expect(contentfulImport.mock.calls[0][0]).toEqual(result)
  expect(contentfulImport).toHaveBeenCalledTimes(1)
})

describe('options', () => {
  const runImport = contentfulImport as unknown as jest.Mock
  const { warning } = jest.requireMock('../../../../lib/utils/log')

  beforeEach(() => jest.clearAllMocks())

  test('warns that --update is deprecated', async () => {
    await importSpace({ context: {}, update: true as never })
    expect(warning).toHaveBeenCalledWith(
      'The --update option has been deprecated and will be ignored.'
    )
  })

  test('rejects --upload-assets without --assets-directory', async () => {
    await expect(
      importSpace({ context: {}, uploadAssets: 'true' })
    ).rejects.toThrow(
      'The --upload-assets option requires the --assets-directory option to be set.'
    )
    expect(runImport).not.toHaveBeenCalled()
  })

  test('serializes a proxy object to a string', async () => {
    await importSpace({
      context: {
        proxy: {
          host: 'proxy.local',
          port: 8080,
          isHttps: false,
          auth: { username: 'user', password: 'pass' }
        },
        rawProxy: 'raw'
      }
    })
    const options = runImport.mock.calls[0][0]
    expect(options.proxy).toBe('http://user:pass@proxy.local:8080')
    expect(options.rawProxy).toBe('raw')
    expect(warning).not.toHaveBeenCalled()
  })

  test('passes a proxy string through unchanged', async () => {
    await importSpace({
      context: { proxy: 'http://proxy.local:8080' },
      feature: 'custom-feature'
    })
    const options = runImport.mock.calls[0][0]
    expect(options.proxy).toBe('http://proxy.local:8080')
    expect(options.managementFeature).toBe('custom-feature')
  })
})
