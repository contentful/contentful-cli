import path from 'path'

jest.mock('../../../../lib/utils/contentful-clients')
jest.mock('../../../../lib/utils/log')
jest.mock('../../../../lib/utils/fs', () => ({
  ...jest.requireActual('../../../../lib/utils/fs'),
  ensureDir: jest.fn(),
  writeFileP: jest.fn()
}))

const scriptPath = path.resolve(process.cwd(), 'transform-script.js')

const existingConcept = {
  sys: { id: 'existing' },
  prefLabel: { 'en-US': 'Existing' }
}
const existingScheme = {
  sys: { id: 'scheme' },
  prefLabel: { 'en-US': 'Scheme' }
}

// The command keeps its transform context in module state, so load a fresh
// copy (and fresh mocks) for every test.
function load(transform: (ctx: any) => Promise<void>) {
  jest.resetModules()
  jest.doMock(scriptPath, () => ({ __esModule: true, default: transform }), {
    virtual: true
  })
  const client = {
    concept: {
      getMany: jest.fn().mockResolvedValue({ items: [existingConcept] })
    },
    conceptScheme: {
      getMany: jest.fn().mockResolvedValue({ items: [existingScheme] })
    }
  }
  require('../../../../lib/utils/contentful-clients').createPlainClient.mockResolvedValue(
    client
  )
  return {
    client,
    taxonomyTransform:
      require('../../../../lib/cmds/organization_cmds/taxonomy-transform')
        .default,
    fs: require('../../../../lib/utils/fs'),
    log: require('../../../../lib/utils/log')
  }
}

const addConcept = async (ctx: any) => {
  ctx.taxonomy
    .addConcept('new', { prefLabel: { 'en-US': 'New' } })
    .addBroader('existing')
  ctx.taxonomy.getConceptScheme('scheme').addConcept('new')
}

const expectedResult = {
  taxonomy: {
    concepts: [
      {
        sys: { id: 'new' },
        prefLabel: { 'en-US': 'New' },
        broader: [
          { sys: { id: 'existing', type: 'Link', linkType: 'TaxonomyConcept' } }
        ]
      }
    ],
    conceptSchemes: [
      {
        ...existingScheme,
        concepts: [
          { sys: { id: 'new', type: 'Link', linkType: 'TaxonomyConcept' } }
        ],
        totalConcepts: 1
      }
    ]
  }
}

test('runs the transform script with existing taxonomy and saves the result', async () => {
  const transform = jest.fn(addConcept)
  const { client, taxonomyTransform, fs, log } = load(transform)

  await taxonomyTransform({
    context: { managementToken: 'token' },
    organizationId: 'org',
    transformScript: 'transform-script.js',
    outputFile: 'out/transformed.json',
    saveFile: true
  })

  expect(client.concept.getMany).toHaveBeenCalledWith({
    organizationId: 'org',
    query: { pageUrl: undefined }
  })
  expect(client.conceptScheme.getMany).toHaveBeenCalledWith({
    organizationId: 'org',
    query: { pageUrl: undefined }
  })
  const ctx = transform.mock.calls[0][0]
  expect(ctx.csv.parse).toEqual(expect.any(Function))
  expect(ctx.fs.readFile).toBe(fs.readFileP)
  const target = path.resolve(process.cwd(), 'out/transformed.json')
  expect(fs.ensureDir).toHaveBeenCalledWith(path.dirname(target))
  expect(fs.writeFileP).toHaveBeenCalledWith(
    target,
    JSON.stringify(expectedResult, null, 2)
  )
  expect(log.success).toHaveBeenCalledWith(
    `✅ Data transformed successfully and saved to ${target}`
  )
})

test('saves silently to the default file', async () => {
  const { taxonomyTransform, fs, log } = load(addConcept)

  await taxonomyTransform({
    context: { managementToken: 'token' },
    organizationId: 'org',
    transformScript: 'transform-script.js',
    saveFile: true,
    silent: true
  })

  expect(fs.writeFileP).toHaveBeenCalledWith(
    expect.stringMatching(/data[\\/]\d+-org-transformed\.json$/),
    JSON.stringify(expectedResult, null, 2)
  )
  expect(log.success).not.toHaveBeenCalled()
})

test('logs the result when not saving to a file', async () => {
  const { taxonomyTransform, fs, log } = load(addConcept)

  await taxonomyTransform({
    context: { managementToken: 'token' },
    organizationId: 'org',
    transformScript: 'transform-script.js',
    saveFile: false
  })

  expect(fs.writeFileP).not.toHaveBeenCalled()
  expect(log.log).toHaveBeenCalledWith(JSON.stringify(expectedResult, null, 2))
  expect(log.success).toHaveBeenCalledWith('✅ Data transformed successfully')
})

test('logs the result silently', async () => {
  const { taxonomyTransform, log } = load(async () => undefined)

  await taxonomyTransform({
    context: { managementToken: 'token' },
    organizationId: 'org',
    transformScript: 'transform-script.js',
    saveFile: false,
    silent: true
  })

  expect(log.log).toHaveBeenCalledWith(
    JSON.stringify({ taxonomy: { concepts: [], conceptSchemes: [] } }, null, 2)
  )
  expect(log.success).not.toHaveBeenCalled()
})
