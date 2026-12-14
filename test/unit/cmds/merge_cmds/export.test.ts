import { PlainClientAPI } from 'contentful-management'

import * as appInstallUtils from '../../../../lib/utils/app-installation'
import * as appActionUtils from '../../../../lib/utils/app-actions'
import * as exportCmd from '../../../../lib/cmds/merge_cmds/export'
import { mergeErrors } from '../../../../lib/utils/merge/errors'
import { prepareMergeCommand } from '../../../../lib/utils/merge/prepare-merge-command'
import { ensureDir, getPath, writeFileP } from '../../../../lib/utils/fs'
import { error, logError, success } from '../../../../lib/utils/log'

jest.mock('../../../../lib/utils/merge/prepare-merge-command')
jest.mock('../../../../lib/utils/fs')
jest.mock('../../../../lib/utils/log')

const mockedClient = {
  appInstallation: {
    get: jest.fn()
  },
  raw: {
    put: jest.fn(),
    getDefaultParams: jest.fn()
  },
  environmentAlias: {
    getMany: jest.fn().mockResolvedValue({ items: [] })
  }
} as unknown as PlainClientAPI

describe('merge export command', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('stops early if both env have the app installed', async () => {
    const appInstalledInBothEnvs =
      await appInstallUtils.checkAndInstallAppInEnvironments(
        mockedClient,
        'space',
        ['source', 'target'],
        'app-id',
        false
      )

    expect(appInstalledInBothEnvs).toBe(true)
    expect(mockedClient.appInstallation.get).toHaveBeenCalledTimes(2)
  })

  it('installs app to both envs if none of them have it installed', async () => {
    mockedClient.appInstallation.get = jest.fn().mockImplementationOnce(() => {
      throw { name: 'NotFound' }
    })

    const appInstalledInBothEnvs =
      await appInstallUtils.checkAndInstallAppInEnvironments(
        mockedClient,
        'space',
        ['source', 'target'],
        'app-id',
        true
      )

    expect(appInstalledInBothEnvs).toBe(true)
    expect(mockedClient.appInstallation.get).toHaveBeenCalledTimes(2)
    expect(mockedClient.raw.put).toHaveBeenCalledTimes(2)
  })

  it('installs the app in the other env if only one has it installed', async () => {
    const appInstalledInBothEnvs =
      await appInstallUtils.checkAndInstallAppInEnvironments(
        mockedClient,
        'space',
        ['source', 'target'],
        'app-id',
        true
      )

    expect(appInstalledInBothEnvs).toBe(true)
    expect(mockedClient.appInstallation.get).toHaveBeenCalledTimes(2)
  })

  it('calls the create changeset and export migration actions', async () => {
    mockedClient.appActionCall = {
      create: jest
        .fn()
        .mockResolvedValueOnce({
          sys: {
            id: 'action-id-create-changeset'
          }
        })
        .mockResolvedValueOnce({
          sys: {
            id: 'action-id-export-migration'
          }
        }),
      getCallDetails: jest.fn().mockResolvedValueOnce({
        statusCode: 200,
        response: {
          body: '{"message": {"migration":"console.log(\'hello world\')"}}'
        }
      }),
      createWithResponse: jest.fn().mockResolvedValue({
        statusCode: 200,
        sys: {
          id: 'action-id-export-migration'
        },
        response: {
          body: '{"message": {"migration":"console.log(\'hello world\')"}}'
        }
      })
    }

    await exportCmd.callExportAppAction({
      api: mockedClient,
      appDefinitionId: 'app-id',
      exportActionId: 'action-id',
      createChangesetActionId: 'action-id',
      sourceEnvironmentId: 'source',
      targetEnvironmentId: 'target',
      spaceId: 'space'
    })

    expect(mockedClient.appActionCall.create).toHaveBeenCalledTimes(1)
    expect(mockedClient.appActionCall.createWithResponse).toHaveBeenCalledTimes(
      1
    )
  })
})

describe('merge export app action errors', () => {
  const run = () =>
    exportCmd.callExportAppAction({
      api: mockedClient,
      appDefinitionId: 'app-id',
      exportActionId: 'export-id',
      createChangesetActionId: 'changeset-id',
      sourceEnvironmentId: 'source',
      targetEnvironmentId: 'target',
      spaceId: 'space'
    })

  afterEach(() => jest.restoreAllMocks())

  it('reports a diff creation error when the changeset fails', async () => {
    jest
      .spyOn(appActionUtils, 'callCreateChangesetWithResponse')
      .mockRejectedValue(new Error('boom'))

    await expect(run()).rejects.toThrow(mergeErrors['ErrorInDiffCreation'])
  })

  it.each([
    ['PollTimeout', mergeErrors['ExportPollTimeout']],
    ['other', mergeErrors['MigrationCouldNotBeExported']]
  ])(
    'maps export failure %s to a readable error',
    async (message, expected) => {
      jest
        .spyOn(appActionUtils, 'callCreateChangesetWithResponse')
        .mockResolvedValue({ sys: { id: 'cs' } } as never)
      jest
        .spyOn(appActionUtils, 'getExportMigration')
        .mockRejectedValue(new Error(message))

      await expect(run()).rejects.toThrow(expected)
    }
  )

  it('passes the changeset reference to the export action', async () => {
    jest
      .spyOn(appActionUtils, 'callCreateChangesetWithResponse')
      .mockResolvedValue({ sys: { id: 'cs' } } as never)
    jest
      .spyOn(appActionUtils, 'getExportMigration')
      .mockResolvedValue({ migration: 'code' } as never)

    const ctx = await run()

    expect(appActionUtils.callCreateChangesetWithResponse).toHaveBeenCalledWith(
      {
        api: mockedClient,
        appDefinitionId: 'app-id',
        appActionId: 'changeset-id',
        parameters: {
          sourceEnvironmentId: 'source',
          targetEnvironmentId: 'target'
        },
        spaceId: 'space',
        environmentId: 'target'
      }
    )
    expect(appActionUtils.getExportMigration).toHaveBeenCalledWith({
      api: mockedClient,
      appDefinitionId: 'app-id',
      appActionId: 'export-id',
      changesetRef: 'cs',
      spaceId: 'space',
      targetEnvironmentId: 'target'
    })
    expect(ctx.migration).toBe('code')
  })
})

describe('merge export handler', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { handler } = require('../../../../lib/cmds/merge_cmds/export')
  const argv = {
    context: { managementToken: 'token', activeSpaceId: 'space' },
    sourceEnvironmentId: 'source',
    targetEnvironmentId: 'target'
  }
  let exit: jest.SpyInstance

  const mockMigration = (migration?: string) => {
    jest
      .spyOn(appActionUtils, 'callCreateChangesetWithResponse')
      .mockResolvedValue({ sys: { id: 'cs' } } as never)
    jest
      .spyOn(appActionUtils, 'getExportMigration')
      .mockResolvedValue({ migration } as never)
  }

  beforeEach(() => {
    jest.clearAllMocks()
    ;(prepareMergeCommand as jest.Mock).mockResolvedValue({
      activeSpaceId: 'space',
      host: 'api.contentful.com',
      client: mockedClient,
      mergeAppId: 'merge-app'
    })
    ;(getPath as jest.Mock).mockImplementation((p: string) => `/abs/${p}`)
    ;(ensureDir as jest.Mock).mockResolvedValue(undefined)
    ;(writeFileP as jest.Mock).mockResolvedValue(undefined)
    exit = jest
      .spyOn(process, 'exit')
      .mockImplementation(() => undefined as never)
  })

  afterEach(() => jest.restoreAllMocks())

  it('writes the migration to the given output file', async () => {
    mockMigration('code')

    await handler({ ...argv, outputFile: 'out/migration.js' })

    expect(prepareMergeCommand).toHaveBeenCalledWith({ ...argv, yes: false })
    expect(ensureDir).toHaveBeenCalledWith('/abs/out')
    expect(appActionUtils.getExportMigration).toHaveBeenCalledWith(
      expect.objectContaining({
        appDefinitionId: 'merge-app',
        appActionId: '2z5CsfaFfA26RrLSXPcQtS'
      })
    )
    expect(writeFileP).toHaveBeenCalledWith('/abs/out/migration.js', 'code')
    expect(success).toHaveBeenCalledWith(
      '✅ Migration exported to /abs/out/migration.js.'
    )
    expect(exit).not.toHaveBeenCalled()
  })

  it('defaults the output file to ./migrations/<timestamp>-<space>-<source>-<target>.js', async () => {
    mockMigration('code')

    await handler(argv)

    expect(getPath).toHaveBeenCalledWith(
      expect.stringMatching(/^migrations\/\d+-space-source-target\.js$/)
    )
  })

  it('logs an error when no migration is returned', async () => {
    mockMigration(undefined)

    await handler(argv)

    expect(writeFileP).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith('failed to save migration file!')
  })

  it('fails when the output directory cannot be created', async () => {
    ;(ensureDir as jest.Mock).mockRejectedValue(new Error('EACCES'))

    await handler(argv)

    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({
        message:
          'Something failed with the output file. Ensure the path exists and is writable.'
      })
    )
    expect(exit).toHaveBeenCalledWith(1)
  })
})
