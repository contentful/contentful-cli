const { exportSpace } = require('../../../../lib/cmds/space_cmds/export')

const { version } = require('../../../../package.json')
const { getContext } = require('../../../../lib/context')
const contentfulExport = require('contentful-export')

jest.mock('@vercel/detect-agent', () => ({
  determineAgent: jest
    .fn()
    .mockResolvedValue({ isAgent: true, agent: { name: 'codex' } })
}))

jest.mock('../../../../lib/context')
jest.mock('contentful-export')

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
    managementApplication: `contentful.cli/${version}; is-agent=1`,
    environmentId: 'master',
    managementToken: 'managementToken',
    spaceId: 'spaceId',
    host: 'api.contentful.com',
    headers: {}
  }
  expect(contentfulExport.mock.calls[0][0]).toEqual(result)
  expect(contentfulExport).toHaveBeenCalledTimes(1)
})
