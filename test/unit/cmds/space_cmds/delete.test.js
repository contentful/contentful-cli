const { spaceDelete } = require('../../../../lib/cmds/space_cmds/delete')
const { confirmation } = require('../../../../lib/utils/actions')
const {
  createManagementClient
} = require('../../../../lib/utils/contentful-clients')
const { log, success } = require('../../../../lib/utils/log')

jest.mock('../../../../lib/utils/actions')
jest.mock('../../../../lib/utils/contentful-clients')
jest.mock('../../../../lib/utils/log')

const deleteStub = jest.fn()
const space = { name: 'My Space', sys: { id: 'spaceId' }, delete: deleteStub }
const getSpace = jest.fn().mockResolvedValue(space)
createManagementClient.mockResolvedValue({ getSpace })

const context = { managementToken: 'token', activeSpaceId: 'spaceId' }

afterEach(() => jest.clearAllMocks())

test('deletes the space without asking when --yes is passed', async () => {
  await spaceDelete({ context, yes: true, header: 'x-test: 1' })

  expect(createManagementClient).toHaveBeenCalledWith({
    accessToken: 'token',
    headers: { 'x-test': '1' }
  })
  expect(getSpace).toHaveBeenCalledWith('spaceId')
  expect(confirmation).not.toHaveBeenCalled()
  expect(deleteStub).toHaveBeenCalledTimes(1)
  expect(success.mock.calls[0][0]).toContain('successfully deleted')
})

test('asks for confirmation and deletes on yes', async () => {
  confirmation.mockResolvedValueOnce(true)

  await spaceDelete({ context })

  expect(confirmation).toHaveBeenCalledWith(
    'Do you want to confirm the deletion?',
    { hint: 'Pass --yes to skip this confirmation.' }
  )
  expect(log.mock.calls[0][0]).toContain('My Space')
  expect(deleteStub).toHaveBeenCalledTimes(1)
})

test('aborts when confirmation is declined', async () => {
  confirmation.mockResolvedValueOnce(false)

  await spaceDelete({ context })

  expect(deleteStub).not.toHaveBeenCalled()
  expect(success).not.toHaveBeenCalled()
  expect(log).toHaveBeenLastCalledWith(
    expect.stringContaining('Space deletion aborted.')
  )
})
