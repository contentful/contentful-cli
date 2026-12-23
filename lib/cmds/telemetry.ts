import { Argv } from 'yargs'

export const command = 'telemetry'
export const desc = 'Manage anonymous CLI usage tracking'

export const builder = (yargs: Argv) =>
  yargs
    .commandDir('telemetry_cmds')
    .demandCommand(1, 'Please specify a sub command.')
