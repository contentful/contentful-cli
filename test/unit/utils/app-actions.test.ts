import {
  callCreateChangeset,
  callCreateChangesetWithResponse,
  getExportMigration,
  toJSMigration
} from '../../../lib/utils/app-actions'
import { callAppAction } from '@contentful/app-action-utils'

jest.mock('@contentful/app-action-utils', () => ({
  ...jest.requireActual('@contentful/app-action-utils'),
  callAppAction: jest.fn()
}))

const mockedCallAppAction = callAppAction as jest.Mock

const parameters = {
  sourceEnvironmentId: 'source',
  targetEnvironmentId: 'target'
}

function makeApi() {
  return {
    appActionCall: {
      create: jest.fn().mockResolvedValue({ sys: { id: 'call-id' } }),
      createWithResponse: jest.fn().mockResolvedValue({ response: 'ok' })
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any
}

afterEach(() => jest.resetAllMocks())

test('toJSMigration strips the TypeScript annotations', () => {
  expect(
    toJSMigration('module.exports = function (migration: any, context: any) {}')
  ).toBe('module.exports = function (migration, context) {}')
})

describe('callCreateChangeset', () => {
  test('passes space and environment when given and returns the call id', async () => {
    const api = makeApi()
    const id = await callCreateChangeset({
      api,
      appDefinitionId: 'app',
      appActionId: 'action',
      parameters,
      environmentId: 'env',
      spaceId: 'space'
    })
    expect(id).toBe('call-id')
    expect(api.appActionCall.create).toHaveBeenCalledWith(
      {
        appDefinitionId: 'app',
        appActionId: 'action',
        environmentId: 'env',
        spaceId: 'space'
      },
      { parameters }
    )
  })

  test('omits space and environment when not given', async () => {
    const api = makeApi()
    await callCreateChangeset({
      api,
      appDefinitionId: 'app',
      appActionId: 'action',
      parameters
    })
    expect(api.appActionCall.create).toHaveBeenCalledWith(
      { appDefinitionId: 'app', appActionId: 'action' },
      { parameters }
    )
  })
})

describe('callCreateChangesetWithResponse', () => {
  test('passes space and environment when given and returns the response', async () => {
    const api = makeApi()
    const response = await callCreateChangesetWithResponse({
      api,
      appDefinitionId: 'app',
      appActionId: 'action',
      parameters,
      environmentId: 'env',
      spaceId: 'space'
    })
    expect(response).toEqual({ response: 'ok' })
    expect(api.appActionCall.createWithResponse).toHaveBeenCalledWith(
      {
        appDefinitionId: 'app',
        appActionId: 'action',
        environmentId: 'env',
        spaceId: 'space'
      },
      { parameters }
    )
  })

  test('omits space and environment when not given', async () => {
    const api = makeApi()
    await callCreateChangesetWithResponse({
      api,
      appDefinitionId: 'app',
      appActionId: 'action',
      parameters
    })
    expect(api.appActionCall.createWithResponse).toHaveBeenCalledWith(
      { appDefinitionId: 'app', appActionId: 'action' },
      { parameters }
    )
  })
})

describe('getExportMigration', () => {
  const baseParams = {
    api: makeApi(),
    appDefinitionId: 'app',
    appActionId: 'action',
    spaceId: 'space',
    targetEnvironmentId: 'target',
    changesetRef: 'ref'
  }

  test('returns the migration and joins the subset', async () => {
    mockedCallAppAction.mockResolvedValue({
      result: { message: { migration: 'migration code' } }
    })
    const abortSignal = new AbortController().signal
    await expect(
      getExportMigration({
        ...baseParams,
        subset: ['a', 'b'],
        abortSignal
      })
    ).resolves.toEqual({ migration: 'migration code' })
    expect(mockedCallAppAction).toHaveBeenCalledWith({
      api: baseParams.api,
      appDefinitionId: 'app',
      appActionId: 'action',
      parameters: {
        targetEnvironmentId: 'target',
        changesetRef: 'ref',
        subset: 'a,b'
      },
      abortSignal,
      additionalParameters: { environmentId: 'target', spaceId: 'space' }
    })
  })

  test('sends no subset when none is given', async () => {
    mockedCallAppAction.mockResolvedValue({
      result: { message: { migration: 'code' } }
    })
    await getExportMigration(baseParams)
    expect(mockedCallAppAction.mock.calls[0][0].parameters.subset).toBe(
      undefined
    )
  })

  test('throws the app action error message', async () => {
    mockedCallAppAction.mockResolvedValue({
      result: { errorMessage: 'export failed' }
    })
    await expect(getExportMigration(baseParams)).rejects.toThrow(
      'export failed'
    )
  })
})
