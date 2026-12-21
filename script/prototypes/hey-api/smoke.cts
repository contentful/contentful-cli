import assert = require('node:assert/strict')
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commands, run } from './cli.cjs'
import { createClient as createDestinationsClient } from './filtered-destinations/client'
import * as destinationsSdk from './filtered-destinations/sdk.gen'
import { createClient } from './filtered/client'
import { operations } from './filtered/cli-metadata.gen'
import * as experienceSdk from './filtered/sdk.gen'

const {
  experiencesDeleteExperience,
  experiencesGetExperience,
  experiencesListExperiences,
  experiencesUpsertExperience
} = experienceSdk

async function main() {
  const counts = {
    cma: 323,
    experience: 94,
    destinations: 21,
    scim: 11,
    'user-management': 38
  }
  for (const [api, count] of Object.entries(counts)) {
    assert.equal(commands.filter(command => command.api === api).length, count)
  }
  const names = commands.map(
    ({ api, group, action, request, parameters, path: route }) => {
      assert.equal(typeof request, 'function', `${api} ${group} ${action}`)
      const path: { path?: string[] } = parameters
      assert.deepEqual(
        [...(path.path ?? [])].sort(),
        [...route.matchAll(/\{([^}]+)\}/g)].map(match => match[1]).sort(),
        route
      )
      assert.ok(
        (path.path ?? []).every(
          name => !/^(headers|query|body[-_]file)$/i.test(name)
        ),
        action
      )
      return `${api} ${group} ${action}`
    }
  )
  assert.equal(new Set(names).size, names.length)
  const upsert = operations.find(
    operation => operation.id === 'experiencesUpsertExperience'
  )
  assert.ok(upsert)
  assert.equal(upsert.method, 'put')
  assert.equal(upsert.requiredBody, false)
  assert.deepEqual(upsert.parameters.path, ['spaceId', 'environmentId', 'id'])
  const listOperation = operations.find(
    operation => operation.id === 'experiencesListExperiences'
  )
  assert.ok(listOperation?.parameters.query?.includes('pageNext'))

  const requests: Request[] = []
  const client = createClient({
    baseUrl: 'https://example.invalid',
    auth: 'mock-token',
    throwOnError: true,
    fetch: async request => {
      assert.ok(request instanceof Request)
      requests.push(request)
      if (request.method === 'DELETE')
        return new Response(null, { status: 204 })
      if (new URL(request.url).pathname.endsWith('/missing')) {
        return Response.json({ message: 'missing' }, { status: 404 })
      }
      return Response.json(
        { ok: true },
        {
          headers: {
            'Content-Type': 'application/vnd.contentful.management.v1+json'
          }
        }
      )
    }
  })

  const path = { spaceId: 'space', environmentId: 'env' }
  const list = await experiencesListExperiences({
    client,
    path,
    query: { 'name[match]': 'some name', limit: 2, pageNext: 'cursor' }
  })
  assert.deepEqual(list.data, { ok: true })
  const listUrl = new URL(requests[0].url)
  assert.equal(listUrl.pathname, '/spaces/space/environments/env/experiences')
  assert.equal(listUrl.searchParams.get('name[match]'), 'some name')
  assert.equal(listUrl.searchParams.get('limit'), '2')
  assert.equal(listUrl.searchParams.get('pageNext'), 'cursor')
  assert.equal(requests[0].headers.get('Authorization'), 'Bearer mock-token')

  await experiencesGetExperience({ client, path: { ...path, id: 'one/two ?' } })
  assert.match(requests[1].url, /\/experiences\/one%2Ftwo%20%3F$/)

  const body = { name: 'Example', description: 'Example', designProperties: {} }
  await experiencesUpsertExperience({
    client,
    path: { ...path, id: 'example' },
    headers: { 'X-Contentful-Version': '3' },
    body
  })
  assert.equal(requests[2].method, 'PUT')
  assert.equal(requests[2].headers.get('X-Contentful-Version'), '3')
  assert.deepEqual(await requests[2].json(), body)

  await assert.rejects(
    experiencesGetExperience({ client, path: { ...path, id: 'missing' } }),
    {
      message: 'missing'
    }
  )
  const deleted = await experiencesDeleteExperience({
    client,
    path: { ...path, id: 'example' }
  })
  assert.equal(deleted.response?.status, 204)

  const destinationsClient = createDestinationsClient(client.getConfig())
  const channelBody = {
    name: 'Web',
    description: 'Website',
    properties: [],
    nodeProperties: []
  }
  await destinationsSdk.upsertChannel({
    client: destinationsClient,
    path: { organizationId: 'org', channelId: 'web' },
    headers: { 'X-Contentful-Version': '2' },
    body: channelBody
  })
  const channelRequest = requests.at(-1)
  assert.ok(channelRequest)
  assert.equal(channelRequest.method, 'PUT')
  assert.equal(
    new URL(channelRequest.url).pathname,
    '/organizations/org/channels/web'
  )
  assert.equal(channelRequest.headers.get('X-Contentful-Version'), '2')
  assert.equal(
    channelRequest.headers.get('Content-Type'),
    'application/vnd.contentful.management.v1+json'
  )
  assert.deepEqual(await channelRequest.json(), channelBody)

  await destinationsSdk.getDestinationNode({
    client: destinationsClient,
    path: { ...path, destinationId: 'website', nodeId: 'home' }
  })
  const nodeRequest = requests.at(-1)
  assert.ok(nodeRequest)
  assert.equal(
    new URL(nodeRequest.url).pathname,
    '/spaces/space/environments/env/destinations/website/nodes/home'
  )

  process.env.CONTENTFUL_MANAGEMENT_TOKEN = 'mock-token'
  globalThis.fetch = async request => {
    assert.ok(request instanceof Request)
    requests.push(request)
    return new Response(null, { status: 204 })
  }
  await run([
    'cma',
    'spaces',
    'get-spaces-by-space-id',
    '--space-id',
    'example/space'
  ])
  const cliRequest = requests.at(-1)
  assert.ok(cliRequest)
  assert.equal(
    cliRequest.url,
    'https://api.contentful.com/spaces/example%2Fspace'
  )
  assert.equal(cliRequest.headers.get('Authorization'), 'Bearer mock-token')
  await assert.rejects(
    run(['cma', 'spaces', 'get-spaces-by-space-id']),
    /Missing --space-id/
  )

  await run([
    'scim',
    'users',
    'get-organizations-by-org-id-users',
    '--org-id',
    'org'
  ])
  assert.equal(
    requests.at(-1)?.url,
    'https://api.contentful.com/scim/v2/organizations/org/Users'
  )

  const scratch = mkdtempSync(join(tmpdir(), 'hey-api-cli-'))
  try {
    const file = join(scratch, 'upload.bin')
    const payload = Buffer.from([0, 128, 255])
    writeFileSync(file, payload)
    await run([
      'cma',
      'uploads',
      'post-spaces-by-space-id-environments-by-environment-id-uploads',
      '--space-id',
      'space',
      '--environment-id',
      'env',
      '--body-file',
      file
    ])
    const upload = requests.at(-1)
    assert.ok(upload)
    assert.equal(upload.headers.get('Content-Type'), 'application/octet-stream')
    assert.deepEqual(Buffer.from(await upload.arrayBuffer()), payload)
  } finally {
    rmSync(scratch, { recursive: true })
  }

  console.log(`PASS: ${commands.length} generated commands and mock requests`)
}

main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
