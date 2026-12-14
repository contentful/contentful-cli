import OrganizationList from '../../../lib/oclif/commands/organization/list'
import { createManagementClient } from '../../../lib/utils/contentful-clients'
import { log, logError } from '../../../lib/utils/log'

jest.mock('../../../lib/context', () => ({
  getContext: jest.fn(async () => ({}))
}))
jest.mock('../../../lib/utils/contentful-clients')
jest.mock('../../../lib/utils/log')

const organizations = {
  items: [
    { sys: { id: 'org-b' }, name: 'B org' },
    { sys: { id: 'org-a' }, name: 'A org' }
  ]
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(createManagementClient as jest.Mock).mockResolvedValue({
    getOrganizations: async () => organizations
  })
})

test('--json returns sorted organizations and prints no table', async () => {
  const result = await OrganizationList.run([
    '--management-token',
    'token',
    '--json'
  ])

  expect(result).toEqual([
    { id: 'org-a', name: 'A org' },
    { id: 'org-b', name: 'B org' }
  ])
  expect(log).not.toHaveBeenCalled()
})

test('prints the table without --json', async () => {
  await OrganizationList.run(['--management-token', 'token'])

  const [table] = (log as jest.Mock).mock.calls[0]
  expect(table).toContain('A org')
  expect(table).toContain('org-b')
})

test('reads the token from CONTENTFUL_MANAGEMENT_TOKEN', async () => {
  process.env.CONTENTFUL_MANAGEMENT_TOKEN = 'env-token'
  try {
    await OrganizationList.run([])
  } finally {
    delete process.env.CONTENTFUL_MANAGEMENT_TOKEN
  }

  expect(createManagementClient).toHaveBeenCalledWith(
    expect.objectContaining({ accessToken: 'env-token' })
  )
})

test('API errors go through logError and exit 1', async () => {
  ;(createManagementClient as jest.Mock).mockRejectedValue(new Error('boom'))

  await expect(
    OrganizationList.run(['--management-token', 'token'])
  ).rejects.toMatchObject({ oclif: { exit: 1 } })
  expect(logError).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'boom' })
  )
})
