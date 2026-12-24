import yargs, { Arguments } from 'yargs'
import { log, error } from './utils/log'
import { copyright } from './utils/copyright'
import { buildContext, getCommand, assertContext } from './utils/middlewares'
import { telemetryCommands } from './config'
import { cliInvocation, startInvocation } from './utils/telemetry'
const { version } = require('../package.json')

function attachInvocation({
  cmd,
  context
}: Arguments & {
  cmd?: string
  context?: { proxy?: unknown }
}) {
  if (!cmd || telemetryCommands.includes(cmd)) return {}
  return { [cliInvocation]: startInvocation(cmd, context?.proxy) }
}

yargs
  .usage('\nUsage: contentful <cmd> [args]')
  .commandDir('cmds')
  .middleware([getCommand, buildContext, assertContext, attachInvocation])
  .scriptName('')
  .demandCommand(4, 'Please specify a command.')
  .help('h')
  .alias('h', 'help')
  .strict()
  .recommendCommands()
  .option('v', {
    alias: 'version',
    global: false,
    type: 'boolean',
    describe: 'Show current version',
    skipValidation: true
  })
  .version(false)
  .epilog(copyright)
  .fail(function (msg, err, yargs) {
    if (err) throw err
    error(yargs.help())
    error(msg)
    // eslint-disable-next-line no-restricted-syntax -- LNT-001 exception: yargs 13 runs the command handler if a custom .fail returns
    process.exit(1)
  })
  .parse(process.argv.slice(2), (_, argv, output) => {
    if (argv.version === true && !argv._.length) {
      log(version)
    } else {
      log(output)
    }
  })
