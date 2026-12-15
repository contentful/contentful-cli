import { execFileSync } from 'child_process'
import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import type { Argv } from 'yargs'
import Yargs from 'yargs/yargs'
import { group as experience } from '../../../lib/generated/experience'
import { confirmation } from '../../../lib/utils/actions'
import { createPlainClient } from '../../../lib/utils/contentful-clients'
import {
  callOperation,
  GeneratedGroup,
  registerGroup
} from '../../../lib/utils/generated-command'
import { log, logError, success } from '../../../lib/utils/log'
import { slimSpec, writeSlim } from '../../../script/slim-spec'

jest.mock('../../../lib/utils/actions')
jest.mock('../../../lib/utils/contentful-clients')
jest.mock('../../../lib/utils/log')

const raw = {
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  patch: jest.fn(),
  delete: jest.fn()
}
const context = {
  managementToken: 'token',
  activeSpaceId: 'space1',
  activeEnvironmentId: 'master'
}
const base = '/spaces/space1/environments/master/experiences'

// A made-up group for what the experience commands don't use: a header and an
// enum parameter, a required body, PATCH, and a path outside a space.
const widgets: GeneratedGroup = {
  name: 'widget',
  source: 'a test',
  headers: {},
  commands: [
    {
      command: 'patch',
      desc: 'Patch a widget',
      operationId: 'widgets_patch',
      method: 'PATCH',
      path: '/organizations/{organizationId}/widgets/{widgetId}',
      effect: 'write',
      params: [
        {
          name: 'organizationId',
          in: 'path',
          flag: 'organization-id',
          type: 'string',
          required: true,
          description: 'The organization.'
        },
        {
          name: 'widgetId',
          in: 'path',
          flag: 'widget-id',
          type: 'string',
          required: true,
          positional: true,
          description: 'The widget.'
        },
        {
          name: 'X-Contentful-Version',
          in: 'header',
          flag: 'entity-version',
          type: 'number',
          required: true,
          description: 'The version to update.'
        },
        {
          name: 'mode',
          in: 'query',
          flag: 'mode',
          type: 'string',
          description: 'The mode.',
          choices: ['fast', 'safe']
        }
      ],
      filter: false,
      body: { required: true }
    },
    {
      command: 'broken',
      desc: 'A path with a placeholder that no parameter fills',
      operationId: 'widgets_broken',
      method: 'GET',
      path: '/widgets/{missing}',
      effect: 'read',
      params: [],
      filter: false
    }
  ]
}

const command = (group: GeneratedGroup, name: string) => {
  const found = group.commands.find(c => c.command === name)
  if (!found) throw new Error(`${group.name} has no ${name} command.`)
  return found
}

const cli = (group: GeneratedGroup) =>
  Yargs([]).command({
    command: group.name,
    describe: '',
    builder: (y: Argv) => registerGroup(y, group),
    handler: () => undefined
  })

// Parses a command line through a generated group, as the CLI does, and waits for the handler.
async function run(group: GeneratedGroup, args: string[]) {
  cli(group)
    // Like buildContext, which reads the config file: flags override the context.
    .middleware([
      (argv: { spaceId?: string }) => ({
        context: {
          ...context,
          ...(argv.spaceId && { activeSpaceId: argv.spaceId })
        }
      })
    ])
    .strict()
    .fail((message: string, error: Error) => {
      throw error || new Error(message)
    })
    .parse([group.name, ...args])
  await new Promise(resolve => setImmediate(resolve))
}

// The help a user sees for one generated command.
function helpFor(group: GeneratedGroup, name: string): Promise<string> {
  return new Promise(resolve => {
    cli(group)
      .wrap(100)
      .scriptName('contentful')
      .parse(
        [group.name, name, '--help'],
        (_: Error, __: unknown, output: string) =>
          // lib/utils/copyright.ts uses the current year, and
          // script/generate-commands --update changes the pinned spec's sha and date
          resolve(
            output
              .replace(/Copyright \d{4}/, 'Copyright YYYY')
              .replace(
                /sha256 [0-9a-f]{12}, fetched \d{4}-\d{2}-\d{2}/,
                'sha256 PIN, fetched DATE'
              )
          )
      )
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(createPlainClient).mockResolvedValue({ raw } as never)
  raw.get.mockResolvedValue({ items: [] })
  raw.post.mockResolvedValue({ sys: { id: 'new' } })
  raw.put.mockResolvedValue({ sys: { id: 'abc' } })
  raw.patch.mockResolvedValue(undefined)
  raw.delete.mockResolvedValue('')
})

describe('the experience commands', () => {
  test.each(experience.commands.map(c => c.command))('%s help', async name => {
    expect(await helpFor(experience, name)).toMatchSnapshot()
  })

  test('list fills the path from the context and sends flags and filters as query parameters', async () => {
    await run(experience, [
      'list',
      '--limit',
      '2',
      '--filter',
      'sys.id[in]=a,b',
      '--filter',
      'name[match]=home'
    ])
    expect(raw.get).toHaveBeenCalledWith(base, {
      params: { limit: 2, 'sys.id[in]': 'a,b', 'name[match]': 'home' }
    })
    expect(createPlainClient).toHaveBeenCalledWith({
      accessToken: 'token',
      feature: 'experience-list',
      headers: { 'X-Contentful-Enable-Alpha-Feature': 'new-exo-entity-types' }
    })
    expect(log).toHaveBeenCalledWith(JSON.stringify({ items: [] }, null, 2))
  })

  test('get takes the id as a positional and the space from --space-id', async () => {
    await run(experience, [
      'get',
      'abc',
      '--space-id',
      'space2',
      '--header',
      'X-Test: yes'
    ])
    expect(raw.get).toHaveBeenCalledWith(
      '/spaces/space2/environments/master/experiences/abc',
      { params: {} }
    )
    expect(jest.mocked(createPlainClient).mock.calls[0][0].headers).toEqual({
      'X-Contentful-Enable-Alpha-Feature': 'new-exo-entity-types',
      'X-Test': 'yes'
    })
  })

  test('create sends the --body JSON', async () => {
    await run(experience, ['create', '--body', '{"name":"Home"}'])
    expect(raw.post).toHaveBeenCalledWith(
      base,
      { name: 'Home' },
      { params: {} }
    )
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ sys: { id: 'new' } }, null, 2)
    )
  })

  test('update sends the JSON in --body-file', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'generated-')), 'body.json')
    writeFileSync(file, '{"name":"Home"}')
    await run(experience, ['update', 'abc', '--body-file', file])
    expect(raw.put).toHaveBeenCalledWith(
      `${base}/abc`,
      { name: 'Home' },
      { params: {} }
    )
  })

  test('publish needs no body', async () => {
    await run(experience, ['publish', 'abc'])
    expect(raw.put).toHaveBeenCalledWith(`${base}/abc/published`, undefined, {
      params: {}
    })
  })

  test('references is named after its path', async () => {
    await run(experience, ['references', 'abc'])
    expect(raw.get).toHaveBeenCalledWith(`${base}/abc/references`, {
      params: {}
    })
  })

  test('delete asks first, and does nothing when the answer is no', async () => {
    jest.mocked(confirmation).mockResolvedValueOnce(false)
    await run(experience, ['delete', 'abc'])
    expect(confirmation).toHaveBeenCalled()
    expect(raw.delete).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('Cancelled.')
  })

  test('delete goes ahead when the answer is yes', async () => {
    jest.mocked(confirmation).mockResolvedValueOnce(true)
    await run(experience, ['delete', 'abc'])
    expect(raw.delete).toHaveBeenCalledWith(`${base}/abc`, { params: {} })
    expect(success).toHaveBeenCalledWith('Delete an experience by ID: done.')
  })

  test('delete --yes skips the question', async () => {
    await run(experience, ['delete', 'abc', '--yes'])
    expect(confirmation).not.toHaveBeenCalled()
    expect(raw.delete).toHaveBeenCalledWith(`${base}/abc`, { params: {} })
  })

  test('a failed request goes through handleAsyncError: logged, then exit 1', async () => {
    const exit = jest
      .spyOn(process, 'exit')
      .mockImplementation((() => undefined) as never)
    const failure = new Error('The resource could not be found.')
    raw.get.mockRejectedValueOnce(failure)
    await run(experience, ['get', 'missing'])
    expect(logError).toHaveBeenCalledWith(failure)
    expect(exit).toHaveBeenCalledWith(1)
    exit.mockRestore()
  })

  test('a filter without = and a body that is not JSON are refused before any request', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'generated-')), 'body.json')
    writeFileSync(file, '{')
    await expect(
      callOperation(experience, command(experience, 'list'), {
        context,
        filter: 'sys.id'
      })
    ).rejects.toThrow('--filter takes key=value, not "sys.id".')
    await expect(
      callOperation(experience, command(experience, 'create'), {
        context,
        body: '{'
      })
    ).rejects.toThrow('The request body is not valid JSON.')
    await expect(
      callOperation(experience, command(experience, 'create'), {
        context,
        'body-file': file
      })
    ).rejects.toThrow(`The request body in ${file} is not valid JSON.`)
    expect(createPlainClient).not.toHaveBeenCalled()
  })
})

describe('what the experience commands do not use', () => {
  test('a header parameter, an unlisted enum value, PATCH, and a path outside a space', async () => {
    await run(widgets, [
      'patch',
      'w1',
      '--organization-id',
      'org1',
      '--entity-version',
      '3',
      '--mode',
      'other',
      '--body',
      '{"name":"Wide"}'
    ])
    expect(raw.patch).toHaveBeenCalledWith(
      '/organizations/org1/widgets/w1',
      { name: 'Wide' },
      { params: { mode: 'other' } }
    )
    expect(jest.mocked(createPlainClient).mock.calls[0][0].headers).toEqual({
      'X-Contentful-Version': '3'
    })
    expect(success).toHaveBeenCalledWith('Patch a widget: done.')
  })

  test('help lists the enum values and has no space or environment options', async () => {
    const help = await helpFor(widgets, 'patch')
    expect(help).toContain('The mode. One of: fast, safe.')
    expect(help).not.toContain('--space-id')
    expect(help).not.toContain('--environment-id')
  })

  test('a missing body, an empty path value and an unfilled placeholder are refused', async () => {
    const patch = command(widgets, 'patch')
    await expect(
      callOperation(widgets, patch, {
        'organization-id': 'org1',
        'widget-id': 'w1'
      })
    ).rejects.toThrow('Pass the request body with --body or --body-file.')
    await expect(
      callOperation(widgets, patch, {
        'organization-id': '',
        'widget-id': 'w1'
      })
    ).rejects.toThrow('Missing a value for organizationId.')
    await expect(
      callOperation(widgets, command(widgets, 'broken'), {})
    ).rejects.toThrow('Missing a value for missing.')
    expect(createPlainClient).not.toHaveBeenCalled()
  })
})

test('the generated files match the pinned spec', () => {
  // Throws if script/generate-commands --check exits non-zero.
  execFileSync(process.execPath, ['script/generate-commands', '--check'], {
    cwd: resolve(__dirname, '../../..'),
    stdio: 'pipe'
  })
})

test('the pinned copy of a spec resolves references, cuts cycles, keeps the 2xx response and opens a big schema', () => {
  const json = (schema: object) => ({ 'application/json': { schema } })
  const spec = {
    openapi: '3.1.0',
    info: { title: 'Widgets', version: '1' },
    paths: {
      '/widgets/{id}': {
        parameters: [{ $ref: '#/components/parameters/Id' }],
        put: {
          operationId: 'putWidget',
          summary: 'Update a widget',
          tags: ['widgets'],
          requestBody: {
            required: true,
            content: json({ $ref: '#/components/schemas/Node' })
          },
          responses: {
            404: { description: 'Missing' },
            200: {
              description: 'Updated',
              content: json({ $ref: '#/components/schemas/Big' })
            }
          }
        }
      }
    },
    components: {
      parameters: {
        Id: {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' }
        }
      },
      schemas: {
        Node: {
          type: 'object',
          properties: { child: { $ref: '#/components/schemas/Node' } }
        },
        Big: { type: 'object', description: 'x'.repeat(200) }
      }
    }
  }
  const { slim, oversize, cycles } = slimSpec(spec, 100)
  expect(cycles).toBe(1)
  expect(oversize).toEqual(['putWidget response (234 bytes)'])
  expect(slim.paths['/widgets/{id}']).toEqual({
    put: {
      operationId: 'putWidget',
      summary: 'Update a widget',
      tags: ['widgets'],
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } }
      ],
      requestBody: {
        required: true,
        content: json({ type: 'object', properties: { child: {} } })
      },
      responses: {
        200: {
          description: 'Updated',
          content: json({
            type: 'object',
            additionalProperties: {},
            'x-ctfl-oversize': 234
          })
        }
      }
    }
  })
  // One path on each line, and the text reads back as the same document.
  const text = writeSlim(slim)
  expect(text.split('\n')).toHaveLength(4)
  expect(JSON.parse(text)).toEqual(slim)
})
