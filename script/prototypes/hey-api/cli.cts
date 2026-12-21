import { readFileSync } from 'node:fs'
import { parseArgs, type ParseArgsConfig } from 'node:util'
import { operations as cma } from './filtered-cma/cli-metadata.gen'
import * as cmaSdk from './filtered-cma/sdk.gen'
import { operations as destinations } from './filtered-destinations/cli-metadata.gen'
import * as destinationsSdk from './filtered-destinations/sdk.gen'
import { operations as experiences } from './filtered/cli-metadata.gen'
import * as experiencesSdk from './filtered/sdk.gen'
import { operations as scim } from './filtered-scim/cli-metadata.gen'
import * as scimSdk from './filtered-scim/sdk.gen'
import { operations as users } from './filtered-user-management/cli-metadata.gen'
import * as usersSdk from './filtered-user-management/sdk.gen'

const specs = [
  ['cma', cma, cmaSdk],
  ['experience', experiences, experiencesSdk],
  ['destinations', destinations, destinationsSdk],
  ['scim', scim, scimSdk],
  ['user-management', users, usersSdk]
] as const

function kebab(name: string) {
  return name
    .replace(/([a-z\d])([A-Z])/g, '$1-$2')
    .replace(/[^a-z\d]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
}

export const commands = specs.flatMap(([api, operations, sdk]) =>
  operations.map(operation => {
    const group = kebab(operation.group)
    const id = kebab(operation.id)
    return {
      ...operation,
      api,
      group,
      action: id.startsWith(`${group}-`) ? id.slice(group.length + 1) : id,
      request: Reflect.get(sdk, operation.id) as (options: object) => Promise<{
        data?: unknown
        error?: unknown
        response?: Response
      }>
    }
  })
)

const inputOptions = {
  query: { type: 'string' },
  headers: { type: 'string' },
  'body-file': { type: 'string' }
} as const

function jsonObject(value: string | undefined, flag: string) {
  if (value === undefined) return undefined
  const parsed: unknown = JSON.parse(value)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${flag} takes a JSON object.`)
  }
  return parsed
}

export async function run(args: string[]) {
  const [api, group, action, ...flags] = args
  const available = commands.filter(
    command =>
      (!api || api === '--help' || command.api === api) &&
      (!group || group === '--help' || command.group === group)
  )

  if (available.length === 0)
    throw new Error('Unknown API or group. Run with --help.')

  if (!action || action === '--help') {
    if (group && group !== '--help') {
      for (const command of available) {
        console.log(
          `${command.action}\t${command.method.toUpperCase()} ${command.path}`
        )
      }
    } else if (api && api !== '--help') {
      console.log(
        [...new Set(available.map(command => command.group))].sort().join('\n')
      )
    } else {
      console.log('Usage: npm run api -- <api> <group> <action> [flags]')
      console.log(specs.map(([name]) => name).join('\n'))
    }
    return
  }

  const command = available.find(candidate => candidate.action === action)
  if (!command)
    throw new Error(`Unknown action: ${action}. Run the group with --help.`)

  const parameters: { path?: string[]; query?: string[]; header?: string[] } =
    command.parameters
  const pathOptions = (parameters.path ?? []).map(
    name => [name, kebab(name)] as const
  )
  if (flags.includes('--help')) {
    console.log(
      `${command.method.toUpperCase()} ${command.path}\n${command.summary}`
    )
    for (const [, name] of pathOptions) console.log(`--${name} (required)`)
    if (parameters.query)
      console.log(`--query '<JSON object>': ${parameters.query.join(', ')}`)
    console.log(
      `--headers '<JSON object>'${
        parameters.header ? `: ${parameters.header.join(', ')}` : ''
      }`
    )
    if (command.mediaType) {
      console.log(
        `--body-file <file or ->: ${command.mediaType}${
          command.requiredBody ? ' (required)' : ''
        }`
      )
    }
    return
  }

  const options: ParseArgsConfig['options'] = { ...inputOptions }
  for (const [, name] of pathOptions) options[name] = { type: 'string' }
  const { values } = parseArgs({ args: flags, options })
  const path = Object.fromEntries(
    pathOptions.map(([name, flag]) => {
      if (!values[flag]) throw new Error(`Missing --${flag}.`)
      return [name, values[flag]]
    })
  )

  const auth = process.env.CONTENTFUL_MANAGEMENT_TOKEN
  if (!auth)
    throw new Error('Set CONTENTFUL_MANAGEMENT_TOKEN before making a request.')
  const file = values['body-file'] as string | undefined
  if (command.requiredBody && file === undefined)
    throw new Error('Missing --body-file.')
  const bytes =
    file === undefined ? undefined : readFileSync(file === '-' ? 0 : file)
  const body =
    bytes === undefined
      ? undefined
      : command.mediaType === 'application/octet-stream'
      ? bytes
      : JSON.parse(bytes.toString('utf8'))
  const result = await command.request({
    auth,
    path,
    query: jsonObject(values.query as string | undefined, '--query'),
    headers: jsonObject(values.headers as string | undefined, '--headers'),
    body
  })
  if (!result.response?.ok) {
    const detail =
      result.error instanceof Error
        ? result.error.message
        : JSON.stringify(result.error)
    throw new Error(
      `${result.response?.status ?? 'Request failed'}${
        detail ? `: ${detail}` : ''
      }`
    )
  }
  if (result.data instanceof Blob) {
    process.stdout.write(Buffer.from(await result.data.arrayBuffer()))
  } else if (result.response.status !== 204 && result.data !== undefined) {
    console.log(JSON.stringify(result.data, null, 2))
  }
}

if (require.main === module) {
  run(process.argv.slice(2)).catch((error: Error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
