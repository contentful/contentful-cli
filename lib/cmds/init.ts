import { Argv } from 'yargs'
import { log } from '../utils/log'
import { handleAsyncError as handle } from '../utils/async'
import { getContext } from '../context'
import { login } from './login'
import chalk from 'chalk'
import { prompt } from '../utils/actions'

export const command = 'init'

export const desc = 'Get started with Contentful'

export const builder = (yargs: Argv) => {
  return yargs
    .usage('Start a new project or see how to interact with an existing one!')
    .epilog('Your Contentful Guide: https://contentful.com/developers')
}

export const init = async () => {
  const { default: greetings } = await import('./init/greetings')
  const { default: success } = await import('./init/success')
  const { getPreviewApiKey } = await import('./init/apikey')
  const { getSpace } = await import('./init/space')

  greetings()

  const context = await getContext()

  if (!context.managementToken) {
    context.managementToken = await login({ context })
  }

  if (!context.managementToken)
    return log(
      chalk.red("We couldn't find your access token, please login again!")
    )

  const space = await getSpace(context)

  const environmentId =
    (await space.getEnvironments()).items[0].sys.id || 'master'
  const apiKey = await getPreviewApiKey(space, environmentId)

  const { connectionType } = await prompt({
    type: 'list',
    name: 'connectionType',
    prefix: '👓',
    message: 'How would you like to consume content in your code?',
    choices: [
      {
        name: `${chalk.blue('React')}`,
        value: 'React'
      },
      {
        name: `${chalk.magenta('GraphQL')}`,
        value: 'GraphQL'
      },
      {
        name: `${chalk.yellow('JS Client')}`,
        value: 'Contentful.js'
      },
      {
        name: 'REST API',
        value: 'REST API'
      }
    ]
  })

  success({
    accessToken: apiKey,
    connectionType,
    spaceId: space.sys.id,
    environmentId
  })
}

export const handler = handle(init)
