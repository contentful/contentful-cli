import { Concept } from '../../../../../lib/cmds/organization_cmds/taxonomy/concept'

const link = (id: string) => ({
  sys: { id, type: 'Link', linkType: 'TaxonomyConcept' }
})

describe('Concept', () => {
  test('sets localized fields, uri and pref label', () => {
    const concept = new Concept('c1', { prefLabel: { 'en-US': 'old' } })
      .setUri('uri:c1')
      .setPrefLabel('Label')
      .setDefinition('definition')
      .setEditorialNote('editorial')
      .setHistoryNote('history')
      .setExample('example')
      .setNote('note')
      .setScopeNote('scope')

    expect(concept.toJson()).toEqual({
      sys: { id: 'c1' },
      uri: 'uri:c1',
      prefLabel: { 'en-US': 'Label' },
      definition: { 'en-US': 'definition' },
      editorialNote: { 'en-US': 'editorial' },
      historyNote: { 'en-US': 'history' },
      example: { 'en-US': 'example' },
      note: { 'en-US': 'note' },
      scopeNote: { 'en-US': 'scope' }
    })
  })

  test('creates the pref label map when missing', () => {
    const concept = new Concept('c1', { prefLabel: undefined as any })
    expect(concept.setPrefLabel('Label').toJson().prefLabel).toEqual({
      'en-US': 'Label'
    })
  })

  test('adds and removes labels and notations', () => {
    const concept = new Concept('c1', { prefLabel: { 'en-US': 'c1' } })
      .addAltLabel('alt1')
      .addAltLabel('alt2')
      .removeAltLabel('alt1')
      .addHiddenLabel('hidden1')
      .addHiddenLabel('hidden2')
      .removeHiddenLabel('hidden2')
      .addNotation('n1')
      .addNotation('n2')
      .removeNotation('n1')

    expect(concept.toJson()).toMatchObject({
      altLabels: { 'en-US': ['alt2'] },
      hiddenLabels: { 'en-US': ['hidden1'] },
      notations: ['n2']
    })
  })

  test('adds broader and related links once and removes them', () => {
    const concept = new Concept('c1', { prefLabel: { 'en-US': 'c1' } })
      .addBroader('b1')
      .addBroader('b1')
      .addBroader('b2')
      .removeBroader('b1')
      .addRelated('r1')
      .addRelated('r1')
      .addRelated('r2')
      .removeRelated('r2')

    expect(concept.toJson()).toMatchObject({
      broader: [link('b2')],
      related: [link('r1')]
    })
  })

  test('remove operations are no-ops on missing collections', () => {
    const concept = new Concept('c1', { prefLabel: { 'en-US': 'c1' } })
      .removeAltLabel('x')
      .removeHiddenLabel('x')
      .removeNotation('x')
      .removeBroader('x')
      .removeRelated('x')

    expect(concept.toJson()).toEqual({
      sys: { id: 'c1' },
      prefLabel: { 'en-US': 'c1' }
    })
  })

  test('toJson returns a copy', () => {
    const concept = new Concept('c1', { prefLabel: { 'en-US': 'c1' } })
    concept.toJson().prefLabel['en-US'] = 'mutated'
    expect(concept.toJson().prefLabel['en-US']).toBe('c1')
  })

  test('keeps other locales when localized field maps already exist', () => {
    const fields = [
      'definition',
      'editorialNote',
      'historyNote',
      'example',
      'note',
      'scopeNote'
    ] as const
    const init = Object.fromEntries(fields.map(f => [f, { de: f }]))
    const concept = new Concept('c1', {
      prefLabel: { 'en-US': 'c1' },
      ...init
    })
      .setDefinition('definition')
      .setEditorialNote('editorialNote')
      .setHistoryNote('historyNote')
      .setExample('example')
      .setNote('note')
      .setScopeNote('scopeNote')
    const json = concept.toJson()
    for (const f of fields) {
      expect(json[f]).toEqual({ de: f, 'en-US': f })
    }
  })
})
