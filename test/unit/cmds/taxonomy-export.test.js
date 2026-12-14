const {
  buildTree
} = require('../../../lib/cmds/organization_cmds/taxonomy/buildTree')
const {
  findAllHierarchyAndMaxDepth
} = require('../../../lib/cmds/organization_cmds/taxonomy-export')

jest.mock('../../../lib/utils/contentful-clients')
jest.mock('../../../lib/utils/log')
jest.mock('../../../lib/utils/fs', () => ({
  ...jest.requireActual('../../../lib/utils/fs'),
  ensureDir: jest.fn(),
  writeFileP: jest.fn()
}))

// concept:1 -> concept:2 -> concept:4
//           -> concept:3

const sampleConcepts = [
  {
    uri: 'concept:1',
    prefLabel: {
      'en-US': 'concept1'
    },
    sys: {
      id: 'concept1'
    },
    broader: []
  },
  {
    uri: 'concept:2',
    prefLabel: {
      'en-US': 'concept2'
    },
    sys: {
      id: 'concept2'
    },
    broader: [
      {
        sys: { id: 'concept1' }
      }
    ]
  },
  {
    uri: 'concept:4',
    prefLabel: {
      'en-US': 'concept4'
    },
    sys: {
      id: 'concept4'
    },
    broader: [
      {
        sys: { id: 'concept2' }
      }
    ]
  },
  {
    uri: 'concept:3',
    prefLabel: {
      'en-US': 'concept3'
    },
    sys: {
      id: 'concept3'
    },
    broader: [
      {
        sys: { id: 'concept1' }
      }
    ]
  }
]

const sampleConceptSchemes = {
  uri: 'conceptScheme:1',
  prefLabel: {
    'en-US': 'conceptScheme:1'
  },
  sys: {
    id: 'conceptScheme1'
  },
  concepts: [{ sys: { id: 'concept1' } }, { sys: { id: 'concept2' } }]
}

const conceptInSchemeIds = sampleConceptSchemes.concepts.map(c => c.sys.id)
const tree = buildTree(sampleConcepts, {
  getItemId: c => c.sys.id,
  getParentIds: c => {
    const parentIds = []
    for (const b of c.broader) {
      if (conceptInSchemeIds.includes(b.sys.id)) {
        parentIds.push(b.sys.id)
      }
    }
    return parentIds.length ? parentIds : [null]
  }
})

test('buildTree results', async () => {
  expect(tree[0].children.length).toBe(2)
  expect(tree[0].children[0].sys.id).toBe('concept2')
  expect(tree[0].children[1].sys.id).toBe('concept3')
  expect(tree[0].sys.id).toBe('concept1')
  expect(tree[0].children[0].children.length).toBe(1)
  expect(tree[0].children[1].children.length).toBe(0)
  expect(tree[0].children[0].children[0].sys.id).toBe('concept4')
})

test('findAllHierarchyAndMaxDepth results', async () => {
  const exportsCsv = []

  const maxDepth = findAllHierarchyAndMaxDepth(tree, 0, exportsCsv)
  expect(maxDepth).toBe(2)
  expect(exportsCsv[0]).toBe(',,concept1,concept1')
  expect(exportsCsv[1]).toBe(',,,,concept2,concept2')
  expect(exportsCsv[3]).toBe(',,,,concept3,concept3')
})

describe('taxonomyExport', () => {
  const path = require('path')
  const {
    taxonomyExport
  } = require('../../../lib/cmds/organization_cmds/taxonomy-export')
  const { createPlainClient } = require('../../../lib/utils/contentful-clients')
  const { writeFileP } = require('../../../lib/utils/fs')
  const { log, success } = require('../../../lib/utils/log')

  const concept = (id, broaderIds = []) => ({
    sys: { id },
    prefLabel: { 'en-US': `Concept ${id}` },
    broader: broaderIds.map(b => ({ sys: { id: b } }))
  })
  const scheme = (id, conceptIds) => ({
    sys: { id },
    prefLabel: { 'en-US': `Scheme ${id}` },
    concepts: conceptIds.map(c => ({ sys: { id: c } }))
  })

  // c1 -> c2 -> c4, c1 -> c3; s2 only contains c4, so c4 is a root there
  const concepts = [
    concept('c1'),
    concept('c2', ['c1']),
    concept('c3', ['c1']),
    concept('c4', ['c2'])
  ]
  const conceptSchemes = [
    scheme('s1', ['c1', 'c2', 'c3']),
    scheme('s2', ['c4'])
  ]

  const expectedCsv = [
    'Concept scheme id,Concept scheme preferred label,' +
      'Concept level 1 id, Concept level 1 preferred label,' +
      'Concept level 2 id, Concept level 2 preferred label',
    's1,Scheme s1,',
    ',,c1,Concept c1',
    ',,,,c2,Concept c2',
    ',,,,c3,Concept c3',
    's2,Scheme s2,',
    ',,c4,Concept c4'
  ].join('\n')

  const client = {
    concept: {
      getMany: jest.fn().mockResolvedValue({ items: concepts })
    },
    conceptScheme: {
      getMany: jest.fn().mockResolvedValue({ items: conceptSchemes })
    }
  }

  const run = params =>
    taxonomyExport({
      context: { managementToken: 'token' },
      organizationId: 'org',
      silent: true,
      ...params
    })

  beforeEach(() => {
    jest.clearAllMocks()
    createPlainClient.mockResolvedValue(client)
  })

  test('fetches concepts and concept schemes of the organization', async () => {
    await run({ saveFile: false })

    expect(createPlainClient).toHaveBeenCalledWith(
      expect.objectContaining({
        accessToken: 'token',
        feature: 'organization-export'
      })
    )
    expect(client.concept.getMany).toHaveBeenCalledWith({
      organizationId: 'org',
      query: { pageUrl: undefined }
    })
    expect(client.conceptScheme.getMany).toHaveBeenCalledWith({
      organizationId: 'org',
      query: { pageUrl: undefined }
    })
  })

  test('logs JSON when not saving to a file', async () => {
    await run({ saveFile: false, format: 'json' })

    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ taxonomy: { concepts, conceptSchemes } }, null, 2)
    )
    expect(writeFileP).not.toHaveBeenCalled()
  })

  test('saves JSON to the default file and reports success', async () => {
    await run({ saveFile: true, silent: false })

    expect(writeFileP).toHaveBeenCalledWith(
      expect.stringMatching(/data[\\/]\d+-org\.json$/),
      JSON.stringify({ taxonomy: { concepts, conceptSchemes } }, null, 2)
    )
    const target = writeFileP.mock.calls[0][0]
    expect(success).toHaveBeenCalledWith(
      `✅ Taxonomy data exported to ${target}`
    )
  })

  test('logs the concept hierarchy per scheme as CSV', async () => {
    await run({ saveFile: false, format: 'csv' })

    expect(log).toHaveBeenCalledWith(expectedCsv)
    expect(success).not.toHaveBeenCalled()
  })

  test('saves CSV to the given output file', async () => {
    await run({ saveFile: true, format: 'csv', outputFile: 'out/tax.csv' })

    expect(writeFileP).toHaveBeenCalledWith(
      path.resolve(process.cwd(), 'out/tax.csv'),
      expectedCsv
    )
    expect(success).not.toHaveBeenCalled()
  })

  test('uses a .csv default file name for CSV exports', async () => {
    await run({ saveFile: true, format: 'csv' })

    expect(writeFileP).toHaveBeenCalledWith(
      expect.stringMatching(/data[\\/]\d+-org\.csv$/),
      expectedCsv
    )
  })
})
