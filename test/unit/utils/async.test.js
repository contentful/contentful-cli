const { handleAsyncError } = require('../../../lib/utils/async')
const { cliInvocation } = require('../../../lib/utils/telemetry')

const exitStub = jest.fn()
let originalExit = null

beforeAll(() => {
  originalExit = global.process.exit
  global.process.exit = exitStub
})

afterAll(() => {
  global.process.exit = originalExit
})

test('handleAsyncError (success)', async () => {
  const asyncFn = jest.fn().mockResolvedValue('value')
  const errorHandler = jest.fn()

  const handlerFn = handleAsyncError(asyncFn, errorHandler)
  expect(typeof handlerFn).toBe('function')

  const handlerValue = handlerFn({ value: 'foo' })

  const returnValue = await handlerValue
  expect(returnValue).toBe('value')

  expect(errorHandler).not.toHaveBeenCalled()
})

test('handleAsyncError (failure)', async () => {
  const error = new Error('error message')
  const asyncFn = jest.fn().mockRejectedValue(error)
  const errorHandler = jest.fn()

  const handlerFn = handleAsyncError(asyncFn, errorHandler)
  expect(typeof handlerFn).toBe('function')

  const handlerValue = handlerFn({ value: 'foo' })

  await handlerValue

  expect(errorHandler).toHaveBeenCalled()
  expect(errorHandler).toHaveBeenCalledWith(error)

  expect(exitStub).toHaveBeenCalled()
  expect(exitStub).toHaveBeenCalledWith(1)
})

test('flushes an invocation after a command completes', async () => {
  const events = []
  const invocation = {
    flush: async () => {
      events.push('flushed')
    }
  }
  const handler = handleAsyncError(async () => {
    events.push('command')
    return 'result'
  })

  await expect(handler({ [cliInvocation]: invocation })).resolves.toBe('result')
  expect(events).toEqual(['command', 'flushed'])
})

test('reports the original error and finishes telemetry before exiting', async () => {
  exitStub.mockClear()
  const error = new Error('command failed')
  const report = jest.fn()
  let finish
  const invocation = {
    flush: () =>
      new Promise(resolve => {
        finish = resolve
      })
  }
  const handler = handleAsyncError(async () => {
    throw error
  }, report)

  const done = handler({ [cliInvocation]: invocation })
  await Promise.resolve()
  expect(report).toHaveBeenCalledWith(error)
  expect(exitStub).not.toHaveBeenCalled()
  finish()
  await done
  expect(exitStub).toHaveBeenCalledWith(1)
})

test('keeps non-CLI wrappers working without an argv object', async () => {
  await expect(handleAsyncError(async () => 'value')()).resolves.toBe('value')
})
