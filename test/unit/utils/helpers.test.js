const { getId } = require('../../../lib/utils/helpers')

test('getId prefers the id option', () => {
  expect(getId({ id: 'from-option', _: ['cmd', 'positional'] })).toBe(
    'from-option'
  )
})

test('getId falls back to the last positional argument', () => {
  expect(getId({ _: ['cmd', 'sub', 'positional'] })).toBe('positional')
})
