import { spaceUse } from '../../../../lib/cmds/space_cmds/use'

import { setContext, storeRuntimeConfig } from '../../../../lib/context'
import { createManagementClient } from '../../../../lib/utils/contentful-clients'

jest.mock('../../../../lib/context')
jest.mock('../../../../lib/utils/contentful-clients')
jest.mock('../../../../lib/utils/actions')
jest.mock('../../../../lib/utils/log')

const mocks = {
  createManagementClient: createManagementClient as jest.MockedFunction<any>
}

const getSpaceStub = jest.fn().mockResolvedValue({
  sys: {
    id: 'test'
  },
  name: 'mocked'
})
const fakeClient = {
  getSpace: getSpaceStub
}
mocks.createManagementClient.mockResolvedValue(fakeClient)

test('it writes the enviroment id to contentfulrc.json', async () => {
  const stubArgv = {
    context: {
      managementToken: 'managementToken',
      activeEnvironmentId: 'master'
    },
    spaceId: 'test'
  }
  await spaceUse(stubArgv)
  expect(setContext).toHaveBeenCalledWith({
    activeEnvironmentId: 'master',
    activeSpaceId: 'test'
  })
})

describe('interactive selection', () => {
  const { prompt } = jest.requireMock('../../../../lib/utils/actions')
  const { success } = jest.requireMock('../../../../lib/utils/log')
  const getSpaces = jest.fn().mockResolvedValue({
    items: [
      { name: 'Zeta', sys: { id: 'zetaId' } },
      { name: 'Alpha', sys: { id: 'alphaId' } }
    ],
    total: 2
  })

  beforeEach(() => {
    jest.clearAllMocks()
    mocks.createManagementClient.mockResolvedValue({
      getSpace: getSpaceStub,
      getSpaces
    })
    prompt.mockResolvedValue({ spaceId: 'test' })
  })

  test('prompts for a space sorted by name and stores the selection', async () => {
    const space = await spaceUse({
      context: { managementToken: 'token', activeEnvironmentId: 'dev' },
      header: 'a: b'
    })

    expect(mocks.createManagementClient).toHaveBeenCalledWith({
      accessToken: 'token',
      feature: 'space-use',
      headers: { a: 'b' }
    })
    const [[question], options] = prompt.mock.calls[0]
    expect(options).toEqual({
      hint: 'Pass --space-id <id> to select a space non-interactively.'
    })
    expect(question.source(undefined)).toEqual([
      { name: 'Alpha (alphaId)', value: 'alphaId' },
      { name: 'Zeta (zetaId)', value: 'zetaId' }
    ])
    expect(question.source(undefined, 'Zet')).toEqual([
      { name: 'Zeta (zetaId)', value: 'zetaId' }
    ])
    expect(getSpaceStub).toHaveBeenCalledWith('test')
    expect(setContext).toHaveBeenCalledWith({
      activeSpaceId: 'test',
      activeEnvironmentId: 'dev'
    })
    expect(storeRuntimeConfig).toHaveBeenCalledTimes(1)
    expect(success.mock.calls[0][0]).toContain("'dev' Environment")
    expect(space).toEqual({ sys: { id: 'test' }, name: 'mocked' })
  })

  test('uses a custom hint and stays quiet when successMsg is false', async () => {
    await spaceUse({
      context: {},
      successMsg: false,
      promptHint: 'custom hint'
    })

    expect(prompt.mock.calls[0][1]).toEqual({ hint: 'custom hint' })
    expect(success).not.toHaveBeenCalled()
  })

  test('defaults to the master environment in the success message', async () => {
    await spaceUse({ context: {}, spaceId: 'test' })

    expect(success).toHaveBeenCalledTimes(1)
    expect(success.mock.calls[0][0]).toContain("'master' Environment")
  })

  test('stays quiet with --space-id when successMsg is false', async () => {
    await spaceUse({ context: {}, spaceId: 'test', successMsg: false })

    expect(prompt).not.toHaveBeenCalled()
    expect(success).not.toHaveBeenCalled()
  })
})
