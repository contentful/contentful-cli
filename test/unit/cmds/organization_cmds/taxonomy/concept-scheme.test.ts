import { ConceptScheme } from '../../../../../lib/cmds/organization_cmds/taxonomy/concept-scheme'

const link = (id: string) => ({
  sys: { id, type: 'Link', linkType: 'TaxonomyConcept' }
})

const newScheme = () =>
  new ConceptScheme('s1', { prefLabel: { 'en-US': 'Scheme' } })

describe('ConceptScheme', () => {
  test('sets uri, definition and pref label', () => {
    expect(
      newScheme()
        .setUri('uri:s1')
        .setDefinition('definition')
        .setPrefLabel('Renamed')
        .toJson()
    ).toEqual({
      sys: { id: 's1' },
      uri: 'uri:s1',
      prefLabel: { 'en-US': 'Renamed' },
      definition: { 'en-US': 'definition' }
    })
  })

  test('creates the pref label map when missing', () => {
    const scheme = new ConceptScheme('s1', { prefLabel: undefined as any })
    expect(scheme.setPrefLabel('Label').toJson().prefLabel).toEqual({
      'en-US': 'Label'
    })
  })

  test('adds top concepts and concepts once, counting them', () => {
    const json = newScheme()
      .addTopConcept('t1')
      .addTopConcept('t1')
      .addConcept('c1')
      .addConcept('c1')
      .toJson()

    expect(json.topConcepts).toEqual([link('t1')])
    expect(json.concepts).toEqual([link('c1')])
    expect(json.totalConcepts).toBe(2)
  })

  test('removes a top concept from both lists and decrements the count', () => {
    const json = newScheme()
      .addTopConcept('t1')
      .addConcept('t1')
      .addConcept('c2')
      .removeTopConcept('t1')
      .toJson()

    expect(json.topConcepts).toEqual([])
    expect(json.concepts).toEqual([link('c2')])
    expect(json.totalConcepts).toBe(2)
  })

  test('removing a top concept from an empty scheme keeps the count at 0', () => {
    const json = newScheme().removeTopConcept('t1').toJson()
    expect(json.topConcepts).toBeUndefined()
    expect(json.concepts).toBeUndefined()
    expect(json.totalConcepts).toBe(0)
  })

  test('removes a concept and decrements the count', () => {
    const json = newScheme().addConcept('c1').removeConcept('c1').toJson()
    expect(json.concepts).toEqual([])
    expect(json.totalConcepts).toBe(0)
  })

  test('removing a concept without a count keeps it at 0', () => {
    const scheme = new ConceptScheme('s1', {
      prefLabel: { 'en-US': 'Scheme' },
      concepts: [link('c1')] as any
    })
    expect(scheme.removeConcept('c1').toJson().totalConcepts).toBe(0)
  })

  test('throws when removing an unknown concept', () => {
    expect(() => newScheme().addConcept('c1').removeConcept('nope')).toThrow(
      'Concept with id nope does not exist in Concept Scheme'
    )
  })

  test('removing a concept from a scheme without concepts is a no-op', () => {
    expect(newScheme().removeConcept('c1').toJson()).toEqual({
      sys: { id: 's1' },
      prefLabel: { 'en-US': 'Scheme' }
    })
  })

  test('keeps other locales when the definition map already exists', () => {
    const scheme = new ConceptScheme('s1', {
      prefLabel: { 'en-US': 'Scheme' },
      definition: { de: 'Definition' }
    })
    expect(scheme.setDefinition('definition').toJson().definition).toEqual({
      de: 'Definition',
      'en-US': 'definition'
    })
  })
})
