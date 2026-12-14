const { readdirSync } = require('fs')
const { join, sep } = require('path')
const yargs = require('yargs')

// Snapshots each command's help output, so a change to any option, alias or
// description (for example while moving commands to oclif) fails a test.

const cmdsDir = join(__dirname, '../../../lib/cmds')

function commandModules(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      return entry.name.endsWith('_cmds') ? commandModules(path) : []
    }
    return /\.[jt]s$/.test(entry.name) && !entry.name.endsWith('.d.ts')
      ? [path]
      : []
  })
}

function helpFor(mod) {
  const name = mod.command.split(' ')[0]
  const cli = yargs([]).wrap(100).scriptName('contentful')
  const commandDirs = []
  // Subcommands get their own snapshot; record the directory instead
  cli.commandDir = dir => {
    commandDirs.push(dir)
    return cli
  }
  return new Promise(resolve => {
    cli.command(mod).parse([name, '--help'], (err, argv, output) =>
      resolve({
        // lib/utils/copyright.ts uses the current year
        output: output.replace(/Copyright \d{4}/, 'Copyright YYYY'),
        commandDirs
      })
    )
  })
}

test.each(
  commandModules(cmdsDir)
    .map(path => [
      path
        .slice(cmdsDir.length + 1)
        .split(sep)
        .join('/'),
      require(path)
    ])
    .filter(([, mod]) => mod.command)
)('%s help', async (file, mod) => {
  expect({
    command: mod.command,
    aliases: mod.aliases,
    ...(await helpFor(mod))
  }).toMatchSnapshot()
})
