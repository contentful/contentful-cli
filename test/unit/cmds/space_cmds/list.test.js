const { handler } = require('../../../../lib/cmds/space_cmds/list')
const {
  createManagementClient
} = require('../../../../lib/utils/contentful-clients')
const { log } = require('../../../../lib/utils/log')

jest.mock('../../../../lib/utils/contentful-clients')
jest.mock('../../../../lib/utils/log')

const getSpaces = jest.fn().mockResolvedValue({
  items: [
    { name: 'Zeta', sys: { id: 'zetaId' } },
    { name: 'Alpha', sys: { id: 'alphaId' } }
  ],
  total: 2
})
createManagementClient.mockResolvedValue({ getSpaces })

test('lists spaces sorted by name and marks the active one', async () => {
  await handler({
    context: { managementToken: 'token', activeSpaceId: 'zetaId' }
  })

  expect(createManagementClient).toHaveBeenCalledWith({
    accessToken: 'token',
    feature: 'space-list',
    headers: {}
  })
  expect(getSpaces).toHaveBeenCalledTimes(1)
  const table = log.mock.calls[0][0]
  expect(table).toContain('Zeta [active]')
  expect(table).toContain('zetaId')
  expect(table).not.toContain('Alpha [active]')
  expect(table.indexOf('Alpha')).toBeLessThan(table.indexOf('Zeta'))
})
