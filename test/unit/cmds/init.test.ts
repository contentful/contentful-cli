import { init } from '../../../lib/cmds/init'
import greetings from '../../../lib/cmds/init/greetings'
import success from '../../../lib/cmds/init/success'
import { getPreviewApiKey } from '../../../lib/cmds/init/apikey'
import { getSpace } from '../../../lib/cmds/init/space'
import { login } from '../../../lib/cmds/login'
import { getContext } from '../../../lib/context'
import { prompt } from '../../../lib/utils/actions'

jest.mock('../../../lib/cmds/init/greetings')
jest.mock('../../../lib/cmds/init/success')
jest.mock('../../../lib/cmds/init/apikey')
jest.mock('../../../lib/cmds/init/space')
jest.mock('../../../lib/cmds/login')
jest.mock('../../../lib/context')
jest.mock('../../../lib/utils/actions')

const mocks = {
  getContext: getContext as jest.Mock,
  login: login as jest.Mock,
  getSpace: getSpace as jest.Mock,
  getPreviewApiKey: getPreviewApiKey as jest.Mock,
  prompt: prompt as jest.Mock
}

const space = {
  sys: { id: 'space-id' },
  getEnvironments: jest.fn()
}

beforeEach(() => {
  jest.clearAllMocks()
  mocks.getContext.mockResolvedValue({ managementToken: 'token' })
  mocks.getSpace.mockResolvedValue(space)
  space.getEnvironments.mockResolvedValue({ items: [{ sys: { id: 'env' } }] })
  mocks.getPreviewApiKey.mockResolvedValue('preview-key')
  mocks.prompt.mockResolvedValue({ connectionType: 'GraphQL' })
})

test('guides a logged in user to their first request', async () => {
  await init()

  expect(greetings).toHaveBeenCalled()
  expect(login).not.toHaveBeenCalled()
  expect(getSpace).toHaveBeenCalledWith({ managementToken: 'token' })
  expect(getPreviewApiKey).toHaveBeenCalledWith(space, 'env')
  expect(prompt).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'connectionType' })
  )
  expect(success).toHaveBeenCalledWith({
    accessToken: 'preview-key',
    connectionType: 'GraphQL',
    spaceId: 'space-id',
    environmentId: 'env'
  })
})

test('falls back to master when the first environment has no id', async () => {
  space.getEnvironments.mockResolvedValue({ items: [{ sys: { id: '' } }] })

  await init()

  expect(getPreviewApiKey).toHaveBeenCalledWith(space, 'master')
  expect(success).toHaveBeenCalledWith(
    expect.objectContaining({ environmentId: 'master' })
  )
})

test('logs in first when there is no token', async () => {
  mocks.getContext.mockResolvedValue({})
  mocks.login.mockResolvedValue('new-token')

  await init()

  expect(login).toHaveBeenCalledWith({
    context: { managementToken: 'new-token' }
  })
  expect(getSpace).toHaveBeenCalledWith({ managementToken: 'new-token' })
})

test('stops when login yields no token', async () => {
  const consoleLog = jest.spyOn(console, 'log').mockReturnValue(undefined)
  mocks.getContext.mockResolvedValue({})
  mocks.login.mockResolvedValue(undefined)

  await init()

  expect(consoleLog).toHaveBeenCalledWith(
    expect.stringContaining("We couldn't find your access token")
  )
  expect(getSpace).not.toHaveBeenCalled()
  expect(success).not.toHaveBeenCalled()
  consoleLog.mockRestore()
})
