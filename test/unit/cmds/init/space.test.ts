import { getSpace } from '../../../../lib/cmds/init/space'
import { spaceCreate } from '../../../../lib/cmds/space_cmds/create'
import { importSpace } from '../../../../lib/cmds/space_cmds/import'
import { spaceUse } from '../../../../lib/cmds/space_cmds/use'
import { prompt } from '../../../../lib/utils/actions'
import initialContent from '../../../../lib/cmds/init/content.json'

jest.mock('../../../../lib/cmds/space_cmds/create')
jest.mock('../../../../lib/cmds/space_cmds/import')
jest.mock('../../../../lib/cmds/space_cmds/use')
jest.mock('../../../../lib/utils/actions')

const mocks = {
  prompt: prompt as jest.Mock,
  spaceCreate: spaceCreate as jest.Mock,
  spaceUse: spaceUse as jest.Mock
}

const context = { managementToken: 'token' }
const promptHint = 'Run `contentful init` in an interactive terminal.'
const space = { sys: { id: 'space-id' } }

beforeEach(() => {
  jest.clearAllMocks()
  mocks.spaceCreate.mockResolvedValue(space)
  mocks.spaceUse.mockResolvedValue(space)
})

test('uses an existing space', async () => {
  mocks.prompt.mockResolvedValueOnce({ newSpace: false })

  const progress = jest.fn()
  const result = await getSpace(context, progress)

  expect(progress.mock.calls).toEqual([
    ['space_select', 'started'],
    ['space_select', 'completed']
  ])
  expect(spaceUse).toHaveBeenCalledWith({
    context,
    successMsg: false,
    promptHint
  })
  expect(spaceCreate).not.toHaveBeenCalled()
  expect(result).toBe(space)
})

test('creates a new space with example content', async () => {
  mocks.prompt
    .mockResolvedValueOnce({ newSpace: true })
    .mockResolvedValueOnce({ spaceName: 'New', content: true })

  const progress = jest.fn()
  const result = await getSpace(context, progress)

  expect(progress.mock.calls).toEqual([
    ['space_select', 'started'],
    ['space_select', 'completed'],
    ['space_create', 'started'],
    ['space_create', 'completed']
  ])
  expect(spaceCreate).toHaveBeenCalledWith({ context, name: 'New', promptHint })
  expect(importSpace).toHaveBeenCalledWith({
    context: { ...context, activeSpaceId: 'space-id' },
    content: initialContent
  })
  expect(result).toBe(space)
})

test('creates a new space without example content', async () => {
  mocks.prompt
    .mockResolvedValueOnce({ newSpace: true })
    .mockResolvedValueOnce({ spaceName: 'New', content: false })

  await getSpace(context)

  expect(spaceCreate).toHaveBeenCalled()
  expect(importSpace).not.toHaveBeenCalled()
})

test('new space questions validate the name and mention it', async () => {
  mocks.prompt
    .mockResolvedValueOnce({ newSpace: true })
    .mockResolvedValueOnce({ spaceName: 'New', content: false })

  await getSpace(context)

  const [nameQuestion, contentQuestion] = mocks.prompt.mock.calls[1][0]
  expect(nameQuestion.validate('')).toBe('Space name is required')
  expect(nameQuestion.validate('New')).toBe(true)
  expect(contentQuestion.message({ spaceName: 'New' })).toBe(
    'Do you want to have example content in New?'
  )
})

test('keeps space creation open if sample content import fails', async () => {
  const progress = jest.fn()
  const error = new Error('import failed')
  mocks.prompt
    .mockResolvedValueOnce({ newSpace: true })
    .mockResolvedValueOnce({ spaceName: 'New', content: true })
  jest.mocked(importSpace).mockRejectedValueOnce(error)

  await expect(getSpace(context, progress)).rejects.toBe(error)
  expect(progress.mock.calls).toEqual([
    ['space_select', 'started'],
    ['space_select', 'completed'],
    ['space_create', 'started']
  ])
})
