import type { Arguments, Argv } from 'yargs'
import { readFileSync } from 'fs'
import { confirmation } from './actions'
import { handleAsyncError } from './async'
import { createPlainClient } from './contentful-clients'
import { copyright } from './copyright'
import { getHeadersFromOption } from './headers'
import { log, success } from './log'

// The shape of the files script/generate-commands writes to lib/generated/.

export interface GeneratedParam {
  name: string
  in: 'path' | 'query' | 'header'
  /** A path parameter the CLI context fills, instead of a flag. */
  context?: 'activeSpaceId' | 'activeEnvironmentId'
  flag?: string
  type?: 'string' | 'number' | 'boolean'
  required?: boolean
  positional?: boolean
  description?: string
  choices?: string[]
}

export interface GeneratedCommand {
  command: string
  desc: string
  operationId: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  path: string
  effect: 'read' | 'write' | 'destructive'
  params: GeneratedParam[]
  /** Whether the operation takes filter-style query parameters through --filter key=value. */
  filter: boolean
  body?: { required: boolean }
}

export interface GeneratedGroup {
  name: string
  source: string
  headers: Record<string, string>
  commands: GeneratedCommand[]
}

type Argument = Record<string, unknown> & {
  context?: {
    managementToken?: string
    activeSpaceId?: string
    activeEnvironmentId?: string
  }
}

function builderFor(group: GeneratedGroup, cmd: GeneratedCommand) {
  return (yargs: Argv) => {
    const positional = cmd.params.find(p => p.positional)
    yargs.usage(
      `Usage: contentful ${group.name} ${cmd.command}${
        positional ? ` <${positional.flag}>` : ''
      } [options]`
    )
    for (const p of cmd.params) {
      if (p.context || !p.flag) continue
      if (p.positional) {
        yargs.positional(p.flag, { describe: p.description, type: p.type })
      } else {
        yargs.option(p.flag, {
          // Listed, not enforced: a newer API may accept values the pinned spec doesn't know yet.
          describe: p.choices
            ? `${p.description} One of: ${p.choices.join(', ')}.`
            : p.description,
          type: p.type,
          demandOption: p.required
        })
      }
    }
    if (cmd.filter) {
      yargs.option('filter', {
        type: 'string',
        describe:
          'An extra query parameter as key=value, such as sys.id[in]=a,b. Repeat it for more.'
      })
    }
    if (cmd.body) {
      yargs.option('body', {
        type: 'string',
        describe: 'The request body, as JSON'
      })
      yargs.option('body-file', {
        type: 'string',
        describe: 'A file with the request body, as JSON'
      })
    }
    if (cmd.effect === 'destructive') {
      yargs.option('yes', {
        type: 'boolean',
        describe: 'Skip the confirmation prompt'
      })
    }
    const context = cmd.params.map(p => p.context)
    if (context.includes('activeSpaceId')) {
      yargs.option('space-id', {
        alias: 's',
        type: 'string',
        describe: 'Space id'
      })
    }
    if (context.includes('activeEnvironmentId')) {
      yargs.option('environment-id', {
        alias: 'e',
        type: 'string',
        describe:
          'Environment ID you want to interact with. Defaults to the current active environment.'
      })
    }
    yargs.option('management-token', {
      alias: 'mt',
      type: 'string',
      describe: 'Contentful management API token'
    })
    yargs.option('header', {
      alias: 'H',
      type: 'string',
      describe: 'Pass an additional HTTP Header'
    })
    return yargs.epilog(
      [
        `Calls ${cmd.method} ${cmd.path}.`,
        `Generated from ${group.source}.`,
        copyright
      ].join('\n')
    )
  }
}

function readBody(argv: Argument): unknown {
  const file = argv['body-file'] as string | undefined
  const text = file
    ? readFileSync(file, 'utf8')
    : (argv.body as string | undefined)
  if (text === undefined) return undefined
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(
      `The request body${file ? ` in ${file}` : ''} is not valid JSON.`
    )
  }
}

/** Sends one generated command's request and prints the response as JSON. */
export async function callOperation(
  group: GeneratedGroup,
  cmd: GeneratedCommand,
  argv: Argument
) {
  const context = argv.context || {}
  const url = cmd.path.replace(/\{([^}]+)\}/g, (_: string, name: string) => {
    const p = cmd.params.find(
      param => param.in === 'path' && param.name === name
    )
    // Every parameter that isn't filled from the context has a flag.
    const value = p && (p.context ? context[p.context] : argv[p.flag as string])
    if (value === undefined || value === '')
      throw new Error(`Missing a value for ${name}.`)
    return encodeURIComponent(String(value))
  })
  const params: Record<string, unknown> = {}
  const headers: Record<string, string> = {
    ...group.headers,
    ...getHeadersFromOption(argv.header)
  }
  for (const p of cmd.params) {
    if (p.in === 'path') continue
    const value = argv[p.flag as string]
    if (value === undefined) continue
    if (p.in === 'query') params[p.name] = value
    else headers[p.name] = String(value)
  }
  for (const pair of ([] as unknown[]).concat(argv.filter ?? [])) {
    const at = String(pair).indexOf('=')
    if (at < 1) throw new Error(`--filter takes key=value, not "${pair}".`)
    params[String(pair).slice(0, at)] = String(pair).slice(at + 1)
  }
  const body = readBody(argv)
  if (cmd.body && cmd.body.required && body === undefined) {
    throw new Error('Pass the request body with --body or --body-file.')
  }
  if (cmd.effect === 'destructive' && !argv.yes) {
    if (!(await confirmation(`${cmd.desc}: ${url}. Continue?`))) {
      log('Cancelled.')
      return
    }
  }
  const client = await createPlainClient({
    accessToken: context.managementToken,
    feature: `${group.name}-${cmd.command}`,
    headers
  })
  const config = { params }
  const result =
    cmd.method === 'GET'
      ? await client.raw.get(url, config)
      : cmd.method === 'DELETE'
      ? await client.raw.delete(url, config)
      : await client.raw[cmd.method.toLowerCase() as 'post' | 'put' | 'patch'](
          url,
          body,
          config
        )
  if (result === undefined || result === '') success(`${cmd.desc}: done.`)
  else log(JSON.stringify(result, null, 2))
}

/** Adds a generated group's commands to its yargs group command. */
export function registerGroup(yargs: Argv, group: GeneratedGroup): Argv {
  for (const cmd of group.commands) {
    const positional = cmd.params.find(p => p.positional)
    // Logs a failure and exits 1, like every other command.
    const run = handleAsyncError((argv: Argument) =>
      callOperation(group, cmd, argv)
    )
    yargs.command({
      command: positional ? `${cmd.command} <${positional.flag}>` : cmd.command,
      describe: cmd.desc,
      builder: builderFor(group, cmd),
      // handleAsyncError types its argument as Argv, but yargs passes the parsed Arguments.
      handler: (argv: Arguments) => run(argv as unknown as Argv)
    })
  }
  return yargs
}
