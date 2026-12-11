import { Command, Flags } from '@oclif/core'
import { organizationList } from '../../../cmds/organization_cmds/list'
import { logError } from '../../../utils/log'
import { assertContext, buildContext } from '../../../utils/middlewares'

export default class OrganizationList extends Command {
  static description = 'List your organizations'

  static aliases = ['organization:ls']

  static enableJsonFlag = true

  static flags = {
    'management-token': Flags.string({
      aliases: ['mt'],
      env: 'CONTENTFUL_MANAGEMENT_TOKEN',
      description: 'Contentful management API token'
    }),
    header: Flags.string({
      char: 'H',
      multiple: true,
      description: 'Pass an additional HTTP Header'
    })
  }

  async run() {
    const { flags } = await this.parse(OrganizationList)
    const { context } = await buildContext({
      managementToken: flags['management-token']
    })
    await assertContext({ cmd: 'organization list', context })

    return organizationList({
      context,
      header: flags.header,
      json: this.jsonEnabled()
    })
  }

  // Same human error output as yargs commands (handleAsyncError); --json keeps oclif's error JSON
  async catch(error: Error) {
    if (this.jsonEnabled()) return super.catch(error)
    logError(error)
    this.exit(1)
  }
}
