const {
  getFieldType,
  getDisplayName
} = require('../../../../../lib/cmds/extension_cmds/utils/convert-field-type')

test.each([
  ['Assets', { type: 'Array', items: { type: 'Link', linkType: 'Asset' } }],
  ['Entries', { type: 'Array', items: { type: 'Link', linkType: 'Entry' } }],
  ['Symbols', { type: 'Array', items: { type: 'Symbol' } }],
  ['Asset', { type: 'Link', linkType: 'Asset' }],
  ['Entry', { type: 'Link', linkType: 'Entry' }],
  ['Number', { type: 'Number' }]
])('getFieldType(%s) and back', (name, fieldType) => {
  expect(getFieldType(name)).toEqual(fieldType)
  expect(getDisplayName(fieldType)).toBe(name)
})
