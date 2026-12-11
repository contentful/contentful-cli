const { migration } = require('../../../../lib/cmds/space_cmds/migration')

const { version } = require('../../../../package.json')
const { getContext } = require('../../../../lib/context')
const { runMigration } = require('contentful-migration/built/bin/cli')

jest.mock('@vercel/detect-agent', () => ({
  determineAgent: jest
    .fn()
    .mockResolvedValue({ isAgent: true, agent: { name: 'codex' } })
}))

jest.mock('../../../../lib/context')
jest.mock('contentful-migration/built/bin/cli')

getContext.mockResolvedValue({ managementToken: 'managementToken' })

test('it should pass all args to the migration', async () => {
  const stubArgv = {
    context: {
      managementToken: 'managementToken',
      activeEnvironmentId: 'master',
      activeSpaceId: 'spaceId'
    },
    managementFeature: 'space-migration'
  }
  await migration(stubArgv)
  const result = {
    ...stubArgv,
    managementApplication: `contentful.cli/${version}; is-agent=1`,
    spaceId: 'spaceId',
    environmentId: 'master',
    accessToken: 'managementToken',
    headers: {}
  }

  expect(runMigration.mock.calls[0][0]).toEqual(result)
  expect(runMigration).toHaveBeenCalledTimes(1)
})
