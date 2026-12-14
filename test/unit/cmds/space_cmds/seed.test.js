const { resolve } = require('path')
const { tmpdir } = require('os')
const { version } = require('../../../../package.json')

const { spaceSeed } = require('../../../../lib/cmds/space_cmds/seed')
const { confirmation } = require('../../../../lib/utils/actions')
const {
  createManagementClient
} = require('../../../../lib/utils/contentful-clients')
const { readFileP } = require('../../../../lib/utils/fs')
const { getLatestGitHubRelease } = require('../../../../lib/utils/github')
const { log, success } = require('../../../../lib/utils/log')
const spaceImport = require('contentful-import')

jest.mock('@vercel/detect-agent', () => ({
  determineAgent: jest
    .fn()
    .mockResolvedValue({ isAgent: true, agent: { name: 'claude' } })
}))

jest.mock('../../../../lib/utils/actions')
jest.mock('../../../../lib/utils/contentful-clients')
jest.mock('../../../../lib/utils/fs')
jest.mock('../../../../lib/utils/github')
jest.mock('../../../../lib/utils/log')
jest.mock('contentful-import', () => jest.fn())

const space = { name: 'My Space', sys: { id: 'spaceId' } }
const getSpace = jest.fn().mockResolvedValue(space)
const run = jest.fn().mockResolvedValue()

const context = {
  managementToken: 'token',
  activeSpaceId: 'spaceId',
  host: 'api.contentful.com',
  proxy: { host: 'proxy', port: 8080 },
  rawProxy: true
}

beforeEach(() => {
  jest.clearAllMocks()
  createManagementClient.mockResolvedValue({ getSpace })
  getLatestGitHubRelease.mockReturnValue({ run })
  readFileP.mockResolvedValue('{"contentTypes":[]}')
})

test('downloads the template and imports it without asking when --yes is passed', async () => {
  await spaceSeed({ context, yes: true, template: 'blog', header: 'a: b' })

  expect(createManagementClient).toHaveBeenCalledWith({
    accessToken: 'token',
    feature: 'space-seed',
    proxy: context.proxy,
    rawProxy: true,
    headers: { a: 'b' }
  })
  expect(confirmation).not.toHaveBeenCalled()
  const destination = resolve(tmpdir(), '.contentful', 'content-models')
  expect(getLatestGitHubRelease).toHaveBeenCalledWith(
    'contentful/content-models',
    destination
  )
  expect(run).toHaveBeenCalledTimes(1)
  expect(readFileP).toHaveBeenCalledWith(
    resolve(destination, 'blog', 'contentful-export.json'),
    'utf8'
  )
  expect(spaceImport).toHaveBeenCalledWith({
    content: { contentTypes: [] },
    spaceId: 'spaceId',
    host: 'api.contentful.com',
    managementToken: 'token',
    managementFeature: 'space-seed',
    managementApplication: `contentful.cli/${version}; ai-agent claude`
  })
  expect(success.mock.calls[0][0]).toContain('Content model was applied')
})

test('passes a custom feature through to the client and import', async () => {
  confirmation.mockResolvedValueOnce(true)

  await spaceSeed({ context, template: 'blog', feature: 'custom-feature' })

  expect(confirmation).toHaveBeenCalledWith(
    'Do you want to apply the changes to your Space now?',
    { hint: 'Pass --yes to skip this confirmation.' }
  )
  expect(createManagementClient.mock.calls[0][0].feature).toBe('custom-feature')
  expect(spaceImport.mock.calls[0][0].managementFeature).toBe('custom-feature')
})

test('falls back to the default import feature when feature is empty', async () => {
  await spaceSeed({ context, yes: true, template: 'blog', feature: null })

  expect(createManagementClient.mock.calls[0][0].feature).toBeNull()
  expect(spaceImport.mock.calls[0][0].managementFeature).toBe('space-seed')
})

test('aborts when confirmation is declined', async () => {
  confirmation.mockResolvedValueOnce(false)

  await spaceSeed({ context, template: 'blog' })

  expect(log.mock.calls[0][0]).toContain('My Space')
  expect(log).toHaveBeenLastCalledWith(
    expect.stringContaining('User aborted the population')
  )
  expect(getLatestGitHubRelease).not.toHaveBeenCalled()
  expect(spaceImport).not.toHaveBeenCalled()
})
