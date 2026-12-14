import { spaceSeed } from '../../../../lib/cmds/space_cmds/seed'
import { createManagementClient } from '../../../../lib/utils/contentful-clients'
import { getLatestGitHubRelease } from '../../../../lib/utils/github'
import { readFileP } from '../../../../lib/utils/fs'
import contentfulImport from 'contentful-import'
import { version } from '../../../../package.json'

jest.mock('../../../../lib/utils/contentful-clients')
jest.mock('../../../../lib/utils/github')
jest.mock('../../../../lib/utils/fs')
jest.mock('../../../../lib/utils/log')
jest.mock('contentful-import')
jest.mock('@vercel/detect-agent', () => ({
  determineAgent: jest.fn().mockResolvedValue({
    isAgent: true,
    agent: { name: 'claude' }
  })
}))

test('passes agent attribution to the seed import', async () => {
  jest.mocked(createManagementClient).mockResolvedValue({
    getSpace: jest
      .fn()
      .mockResolvedValue({ sys: { id: 'spaceId' }, name: 'test' })
  })
  jest.mocked(getLatestGitHubRelease).mockReturnValue({
    run: jest.fn().mockResolvedValue(undefined)
  })
  jest.mocked(readFileP).mockResolvedValue('{}')

  await spaceSeed({
    context: {
      managementToken: 'managementToken',
      activeSpaceId: 'spaceId',
      host: 'api.contentful.com'
    },
    yes: true,
    template: 'blog'
  })

  expect(contentfulImport).toHaveBeenCalledWith(
    expect.objectContaining({
      managementApplication: `contentful.cli/${version}; ai-agent claude`,
      managementFeature: 'space-seed'
    })
  )
})
