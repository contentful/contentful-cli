const { exportSpace } = require('../../../../lib/cmds/space_cmds/export')

const { version } = require('../../../../package.json')
const { getContext } = require('../../../../lib/context')
const contentfulExport = require('contentful-export')

jest.mock('@vercel/detect-agent', () => ({
  determineAgent: jest
    .fn()
    .mockResolvedValue({ isAgent: true, agent: { name: 'claude' } })
}))

jest.mock('../../../../lib/context')
jest.mock('contentful-export', () => jest.fn())
jest.mock('../../../../lib/utils/log')
jest.mock('../../../../lib/cmds/feedback')

getContext.mockResolvedValue({ managementToken: 'managementToken' })

test('it should pass all args to contentful-export', async () => {
  const stubArgv = {
    context: {
      activeSpaceId: 'spaceId',
      activeEnvironmentId: 'master',
      host: 'api.contentful.com',
      managementToken: 'managementToken'
    },
    deliveryToken: 'deliveryToken',
    includeDrafts: false,
    includeArchived: false,
    skipRoles: false,
    skipContentModel: false,
    skipContent: false,
    skipTags: false,
    skipWebhooks: false,
    stripTags: false,
    maxAllowedLimit: 1000,
    saveFile: true,
    useVerboseRenderer: false,
    managementFeature: 'space-export'
  }
  await exportSpace(stubArgv)
  const result = {
    ...stubArgv,
    managementApplication: `contentful.cli/${version}; ai-agent claude`,
    environmentId: 'master',
    managementToken: 'managementToken',
    spaceId: 'spaceId',
    host: 'api.contentful.com',
    headers: {}
  }
  expect(contentfulExport.mock.calls[0][0]).toEqual(result)
  expect(contentfulExport).toHaveBeenCalledTimes(1)
})

describe('proxy', () => {
  beforeEach(() => contentfulExport.mockClear())

  test('serializes a proxy object to a string', async () => {
    await exportSpace({
      context: {
        proxy: { host: 'proxy.local', port: 8080, isHttps: false },
        rawProxy: true
      }
    })
    const options = contentfulExport.mock.calls[0][0]
    expect(options.proxy).toBe('http://proxy.local:8080')
    expect(options.rawProxy).toBe(true)
  })

  test('passes a proxy string through unchanged', async () => {
    contentfulExport.mockResolvedValueOnce({ entries: [] })
    const result = await exportSpace({
      context: { proxy: 'http://proxy.local:8080', rawProxy: false },
      feature: 'custom-feature',
      header: 'a: b'
    })
    const options = contentfulExport.mock.calls[0][0]
    expect(options.proxy).toBe('http://proxy.local:8080')
    expect(options.rawProxy).toBe(false)
    expect(options.managementFeature).toBe('custom-feature')
    expect(options.headers).toEqual({ a: 'b' })
    expect(result).toEqual({ entries: [] })
    expect(
      jest.requireMock('../../../../lib/utils/log').success
    ).toHaveBeenCalledWith(expect.stringContaining('Done'))
  })
})
