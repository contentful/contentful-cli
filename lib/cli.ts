import yargs from 'yargs'
import { log } from './utils/log'
import { copyright } from './utils/copyright'
import { buildContext, getCommand, assertContext } from './utils/middlewares'
const { version } = require('../package.json')

yargs
  .usage('\nUsage: contentful <cmd> [args]')
  .commandDir('cmds')
  .middleware([getCommand, buildContext, assertContext])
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
    console.error(yargs.help())
    console.error(msg)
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
