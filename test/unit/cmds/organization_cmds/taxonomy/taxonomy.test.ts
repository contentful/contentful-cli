// taxonomy-transform must load first: taxonomy.ts -> concept.ts -> taxonomy-transform.ts
// -> taxonomy.ts is circular and crashes when taxonomy.ts is the entry point.
import '../../../../../lib/cmds/organization_cmds/taxonomy-transform'
import { Taxonomy } from '../../../../../lib/cmds/organization_cmds/taxonomy/taxonomy'
import { buildTree } from '../../../../../lib/cmds/organization_cmds/taxonomy/buildTree'

const existingConcept = {
  sys: { id: 'existing-concept' },
  prefLabel: { 'en-US': 'Existing concept' }
} as any
const existingScheme = {
  sys: { id: 'existing-scheme' },
  prefLabel: { 'en-US': 'Existing scheme' }
} as any

const newTaxonomy = () => {
  const taxonomy = new Taxonomy()
  taxonomy.setExistingConcepts([existingConcept])
  taxonomy.setExistingConceptSchemes([existingScheme])
  return taxonomy
}

describe('Taxonomy', () => {
  test('starts empty', () => {
    expect(new Taxonomy().toJson()).toEqual({
      taxonomy: { concepts: [], conceptSchemes: [] }
    })
  })

  test('adds new concepts and rejects existing or duplicate ids', () => {
    const taxonomy = newTaxonomy()
    const label = { prefLabel: { 'en-US': 'New' } }

    expect(taxonomy.addConcept('new', label)).not.toBeNull()
    expect(taxonomy.addConcept('new', label)).toBeNull()
    expect(taxonomy.addConcept('existing-concept', label)).toBeNull()
    expect(taxonomy.toJson().taxonomy.concepts).toEqual([
      { sys: { id: 'new' }, prefLabel: { 'en-US': 'New' } }
    ])
  })

  test('getConcept returns added, existing (marking it for upsert) or null', () => {
    const taxonomy = newTaxonomy()
    const added = taxonomy.addConcept('new', {
      prefLabel: { 'en-US': 'New' }
    })

    expect(taxonomy.getConcept('new')).toBe(added)
    expect(taxonomy.getConcept('missing')).toBeNull()
    const existing = taxonomy.getConcept('existing-concept')
    expect(existing?.toJson()).toEqual(existingConcept)
    expect(taxonomy.getConcept('existing-concept')).toBe(existing)
    expect(taxonomy.toJson().taxonomy.concepts.map(c => c.sys.id)).toEqual([
      'new',
      'existing-concept'
    ])
  })

  test('adds new concept schemes and rejects existing or duplicate ids', () => {
    const taxonomy = newTaxonomy()
    const label = { prefLabel: { 'en-US': 'New' } }

    expect(taxonomy.addConceptScheme('new', label)).not.toBeNull()
    expect(taxonomy.addConceptScheme('new', label)).toBeNull()
    expect(taxonomy.addConceptScheme('existing-scheme', label)).toBeNull()
    expect(taxonomy.toJson().taxonomy.conceptSchemes).toEqual([
      { sys: { id: 'new' }, prefLabel: { 'en-US': 'New' } }
    ])
  })

  test('getConceptScheme returns added, existing (marking it for upsert) or null', () => {
    const taxonomy = newTaxonomy()
    const added = taxonomy.addConceptScheme('new', {
      prefLabel: { 'en-US': 'New' }
    })

    expect(taxonomy.getConceptScheme('new')).toBe(added)
    expect(taxonomy.getConceptScheme('missing')).toBeNull()
    const existing = taxonomy.getConceptScheme('existing-scheme')
    expect(existing?.toJson()).toEqual(existingScheme)
    expect(taxonomy.getConceptScheme('existing-scheme')).toBe(existing)
    expect(
      taxonomy.toJson().taxonomy.conceptSchemes.map(c => c.sys.id)
    ).toEqual(['new', 'existing-scheme'])
  })

  test('buildTree drops items whose parent is unknown', () => {
    const items = [
      { id: 'root-child', parents: [null] },
      { id: 'child', parents: ['root-child', 'missing'] },
      { id: 'orphan', parents: ['missing'] }
    ]
    const roots = buildTree(items, {
      getItemId: i => i.id,
      getParentIds: i => i.parents
    })
    expect(roots.map(r => r.id)).toEqual(['root-child'])
    expect(roots[0].children.map(c => c.id)).toEqual(['child'])
    expect(roots[0].children[0].children).toEqual([])
  })
})
