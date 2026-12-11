import path from 'path'
import { ConceptProps } from 'contentful-management'
import organizationExport from '../../../../lib/cmds/organization_cmds/export'
import { createPlainClient } from '../../../../lib/utils/contentful-clients'
import { ensureDir, writeFileP } from '../../../../lib/utils/fs'
import { log, success } from '../../../../lib/utils/log'

jest.mock('../../../../lib/context')
jest.mock('../../../../lib/utils/contentful-clients')
jest.mock('../../../../lib/utils/log')
jest.mock('../../../../lib/utils/fs', () => ({
  ...jest.requireActual('../../../../lib/utils/fs'),
  ensureDir: jest.fn(),
  writeFileP: jest.fn()
}))

const createTaxonomyConceptMock = (id: string): ConceptProps => ({
  sys: {
    id,
    type: 'TaxonomyConcept',
    createdAt: '2021-01-01T00:00:00.000Z',
    createdBy: {
      sys: {
        type: 'Link',
        linkType: 'User',
        id: 'userId'
      }
    },
    updatedBy: {
      sys: {
        type: 'Link',
        linkType: 'User',
        id: 'userId'
      }
    },
    updatedAt: '2021-01-01T00:00:00.000Z',
    version: 1
  },
  prefLabel: {
    en: 'prefLabel'
  },
  altLabels: {
    en: ['altLabel']
  },
  definition: {
    en: 'definition'
  },
  note: {
    en: 'notes'
  },
  scopeNote: {
    en: 'scopeNote'
  },
  editorialNote: {
    en: 'editorialNote'
  },
  historyNote: {
    en: 'historyNote'
  },
  hiddenLabels: {
    en: ['hiddenLabel']
  },
  uri: 'uri' + id,
  broader: [],
  related: [],
  example: {
    en: 'example'
  },
  notations: ['notation']
})

const conceptsData = {
  sys: {
    type: 'Array'
  },
  items: [createTaxonomyConceptMock('1'), createTaxonomyConceptMock('2')]
}

const fakeClient = {
  concept: {
    getMany: jest.fn().mockResolvedValue(conceptsData)
  },
  conceptScheme: {
    getMany: jest.fn().mockResolvedValue({ items: [] })
  }
}

const mockCreatePlainClient = (
  createPlainClient as unknown as jest.Mock
).mockResolvedValue(fakeClient)

afterEach(() => {
  jest.clearAllMocks()
})

test('initializes client', async () => {
  await organizationExport({
    context: {
      managementToken: 'managementToken'
    },
    organizationId: 'mockedOrganizationId'
  })

  expect(mockCreatePlainClient).toHaveBeenCalledTimes(1)
  expect(fakeClient.concept.getMany).toHaveBeenCalledTimes(1)
  expect(fakeClient.conceptScheme.getMany).toHaveBeenCalledTimes(1)
})

const expectedResult = {
  taxonomy: { concepts: conceptsData.items, conceptSchemes: [] }
}

test('logs the export when not saving to a file', async () => {
  await organizationExport({
    context: { managementToken: 'managementToken' },
    organizationId: 'mockedOrganizationId',
    saveFile: false,
    silent: true
  })

  expect(ensureDir).toHaveBeenCalledWith(expect.stringMatching(/data$/))
  expect(log).toHaveBeenCalledWith(JSON.stringify(expectedResult, null, 2))
  expect(writeFileP).not.toHaveBeenCalled()
  expect(success).not.toHaveBeenCalled()
})

test('saves the export to the output file and reports success', async () => {
  await organizationExport({
    context: { managementToken: 'managementToken' },
    organizationId: 'mockedOrganizationId',
    outputFile: 'out/export.json',
    saveFile: true
  })

  const target = path.resolve(process.cwd(), 'out/export.json')
  expect(writeFileP).toHaveBeenCalledWith(
    target,
    JSON.stringify(expectedResult, null, 2)
  )
  expect(success).toHaveBeenCalledWith(
    `✅ Organization data exported to ${target}`
  )
})

test('saves silently to the default file without reporting success', async () => {
  await organizationExport({
    context: { managementToken: 'managementToken' },
    organizationId: 'mockedOrganizationId',
    saveFile: true,
    silent: true
  })

  expect(writeFileP).toHaveBeenCalledWith(
    expect.stringMatching(/data[\\/]\d+-mockedOrganizationId\.json$/),
    expect.any(String)
  )
  expect(success).not.toHaveBeenCalled()
})
