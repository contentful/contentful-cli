const {
  EventSystem,
  ERROR,
  MESSAGE,
  INTENT,
  error,
  message,
  intent
} = require('../../../../lib/core/events')

test('event creators build typed events with defaults', () => {
  expect(error('SCOPE', 'CODE')).toEqual({
    type: ERROR,
    scope: 'SCOPE',
    payload: { code: 'CODE' }
  })
  expect(message('SCOPE', 'CODE', { a: 1 })).toEqual({
    type: MESSAGE,
    scope: 'SCOPE',
    payload: { code: 'CODE', a: 1 }
  })
  expect(intent('SCOPE', 'CODE')).toEqual({
    type: INTENT,
    scope: 'SCOPE',
    payload: { code: 'CODE' }
  })
})

describe('EventSystem', () => {
  let system
  let received

  beforeEach(() => {
    system = new EventSystem()
    received = []
    system.attachSubsystem({
      connect: stream => stream.subscribe(msg => received.push(msg))
    })
  })

  test('dispatcher emits messages and errors in its scope', () => {
    const dispatcher = system.dispatcher('SCOPE')
    dispatcher.dispatch('DONE', { id: 1 })
    dispatcher.error('FAILED')
    dispatcher.dispatch('BARE')
    dispatcher.error('WITH_DATA', { reason: 'x' })
    expect(received).toEqual([
      message('SCOPE', 'DONE', { id: 1 }),
      error('SCOPE', 'FAILED'),
      message('SCOPE', 'BARE'),
      error('SCOPE', 'WITH_DATA', { reason: 'x' })
    ])
  })

  test('intents resolve with what the handler resolves', async () => {
    system.attachSubsystem({
      connect: stream =>
        stream.subscribe(msg => {
          if (msg.type === INTENT) msg.resolve(`handled ${msg.payload.code}`)
        })
    })
    const dispatcher = system.dispatcher('SCOPE')
    await expect(dispatcher.intent('ASK', { q: 1 })).resolves.toBe(
      'handled ASK'
    )
    expect(received[0]).toMatchObject(intent('SCOPE', 'ASK', { q: 1 }))
  })

  test('intents reject when the handler rejects', async () => {
    system.attachSubsystem({
      connect: stream => stream.subscribe(msg => msg.reject(new Error('no')))
    })
    await expect(system.dispatcher('SCOPE').intent('ASK')).rejects.toThrow('no')
  })
})
