const {
  PreconditionFailedError,
  InvalidConfigOptionsError,
  ValidationError
} = require('../../../lib/utils/error')

test.each([
  ['PreconditionFailedError', PreconditionFailedError],
  ['InvalidConfigOptionsError', InvalidConfigOptionsError],
  ['ValidationError', ValidationError]
])('%s is a named Error with message and stack', (name, ErrorType) => {
  const err = new ErrorType('boom')
  expect(err).toBeInstanceOf(Error)
  expect(err.name).toBe(name)
  expect(err.message).toBe('boom')
  expect(typeof err.stack).toBe('string')
})
