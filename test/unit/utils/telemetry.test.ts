import { Analytics } from '@segment/analytics-node'
import { determineAgent } from '@vercel/detect-agent'
import { EventEmitter } from 'node:events'
import { request } from 'node:https'
import { HttpsProxyAgent } from 'https-proxy-agent'
import { version } from '../../../package.json'
import { startInvocation } from '../../../lib/utils/telemetry'
import { getTelemetrySettings } from '../../../lib/utils/telemetry-preference'

jest.mock('@segment/analytics-node')
jest.mock('@vercel/detect-agent')
jest.mock('node:https')
jest.mock('https-proxy-agent')
jest.mock('../../../lib/utils/telemetry-preference')

const analytics = {
  on: jest.fn(),
  track: jest.fn(),
  closeAndFlush: jest.fn()
}
const settings = jest.mocked(getTelemetrySettings)
const detector = jest.mocked(determineAgent)
const Segment = jest.mocked(Analytics)

beforeEach(() => {
  jest.resetAllMocks()
  settings.mockResolvedValue({ writeKey: 'test-key' })
  detector.mockResolvedValue({ isAgent: false, agent: undefined })
  Segment.mockImplementation(() => analytics as unknown as Analytics)
  analytics.closeAndFlush.mockResolvedValue(undefined)
})

afterEach(() => jest.useRealTimers())

test('queues one invocation with only the approved fields and closes once', async () => {
  detector.mockResolvedValue({ isAgent: true, agent: { name: 'private-name' } })
  const run = startInvocation('config list')
  expect(await run.sender).toBe(analytics)
  expect(run.invocationId).toMatch(/^[a-f0-9-]{36}$/)
  expect(analytics.track).toHaveBeenCalledTimes(1)
  expect(analytics.track).toHaveBeenCalledWith({
    event: 'contentful_cli_command_invoked',
    timestamp: run.startedAt,
    anonymousId: run.invocationId,
    properties: {
      command: 'config list',
      cli_version: version,
      invocation_id: run.invocationId,
      agent_detection: 'detected'
    }
  })
  const [, ignoreError] = analytics.on.mock.calls[0]
  expect(ignoreError(new Error('ignored'))).toBeUndefined()
  const flush = run.flush()
  expect(run.flush()).toBe(flush)
  await flush
  expect(analytics.closeAndFlush).toHaveBeenCalledTimes(1)
  expect(analytics.closeAndFlush.mock.calls[0][0].timeout).toBeLessThanOrEqual(
    2000
  )
})

test.each([
  ['not_detected', async () => ({ isAgent: false, agent: undefined })],
  [
    'unknown',
    async () => {
      throw new Error('detector unavailable')
    }
  ]
])('sends %s when appropriate', async (agentDetection, detect) => {
  detector.mockImplementation(detect)
  await startInvocation('init').flush()
  expect(analytics.track).toHaveBeenCalledWith(
    expect.objectContaining({
      properties: expect.objectContaining({ agent_detection: agentDetection })
    })
  )
})

test('uses unknown when the detector does not settle', async () => {
  detector.mockImplementation(() => new Promise(() => undefined))
  await startInvocation('init').flush()
  expect(analytics.track).toHaveBeenCalledWith(
    expect.objectContaining({
      properties: expect.objectContaining({ agent_detection: 'unknown' })
    })
  )
})

test.each(['DISABLE_ANALYTICS is set', 'no Segment write key is configured'])(
  'keeps Segment and the detector idle when %s',
  async reason => {
    settings.mockResolvedValue({ reason })
    await startInvocation('init').flush()
    expect(Segment).not.toHaveBeenCalled()
    expect(detector).not.toHaveBeenCalled()
  }
)

test('ignores failures from setup or flush', async () => {
  Segment.mockImplementationOnce(() => {
    throw new Error('init failed')
  })
  await expect(startInvocation('init').flush()).resolves.toBeUndefined()
  expect(analytics.track).not.toHaveBeenCalled()

  analytics.closeAndFlush.mockRejectedValueOnce(new Error('flush failed'))
  await expect(startInvocation('init').flush()).resolves.toBeUndefined()
})

test('does not open a sender after the setup deadline', async () => {
  jest.useFakeTimers({ doNotFake: ['performance'] })
  let ready!: (settings: { writeKey: string }) => void
  settings.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        ready = resolve
      })
  )
  const run = startInvocation('init')
  const flush = run.flush()
  jest.advanceTimersByTime(2000)
  await flush
  ready({ writeKey: 'test-key' })
  await run.sender
  expect(Segment).not.toHaveBeenCalled()
})

test('skips the send if detection outlasts the shutdown deadline', async () => {
  jest.useFakeTimers({ doNotFake: ['performance'] })
  settings.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        setTimeout(() => resolve({ writeKey: 'test-key' }), 1950)
      })
  )
  detector.mockImplementation(() => new Promise(() => undefined))
  const run = startInvocation('init')
  const flush = run.flush()
  jest.advanceTimersByTime(1950)
  await Promise.resolve()
  jest.advanceTimersByTime(50)
  await flush
  jest.advanceTimersByTime(50)
  await run.sender
  expect(Segment).not.toHaveBeenCalled()
})

test.each(['socks://localhost:1234', 'https://'])(
  'skips delivery if the proxy cannot be applied (%s)',
  async proxy => {
    await startInvocation('init', proxy).flush()
    expect(Segment).not.toHaveBeenCalled()
    expect(request).not.toHaveBeenCalled()
  }
)

const upload = {
  url: 'https://api.segment.io/v1/batch',
  method: 'POST' as const,
  headers: { 'content-type': 'application/json' },
  body: '{}',
  httpRequestTimeout: 2000
}

test.each([
  [undefined, undefined],
  ['https://proxy.example:443', 'https://proxy.example/'],
  ['proxy.example:8080', 'http://proxy.example:8080/'],
  [{ host: 'proxy.example', port: 8080 }, 'http://proxy.example:8080/']
])(
  'sends through the configured transport (%s)',
  async (proxy, expectedUrl) => {
    const req = Object.assign(new EventEmitter(), { end: jest.fn() })
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200,
      statusMessage: 'OK',
      headers: {},
      resume: jest.fn()
    })
    jest.mocked(request).mockImplementation((url, options, callback) => {
      expect(url).toBe(upload.url)
      expect(options).toEqual(
        expect.objectContaining({
          method: 'POST',
          headers: upload.headers,
          agent: expectedUrl ? expect.anything() : false
        })
      )
      callback(res)
      return req
    })

    const run = startInvocation('init', proxy)
    await run.sender
    const { httpClient } = Segment.mock.calls[0][0]
    const response = httpClient.makeRequest(upload)
    await Promise.resolve()
    await Promise.resolve()
    res.emit('end')
    await expect(response).resolves.toEqual({
      status: 200,
      statusText: 'OK',
      headers: {}
    })
    expect(req.end).toHaveBeenCalledWith('{}')
    if (expectedUrl) {
      expect(HttpsProxyAgent).toHaveBeenCalledWith(new URL(expectedUrl), {
        signal: expect.any(AbortSignal)
      })
    } else {
      expect(HttpsProxyAgent).not.toHaveBeenCalled()
    }
    await run.flush()
  }
)

test('cancels pending I/O after two seconds even if the SDK never closes', async () => {
  jest.useFakeTimers({ doNotFake: ['performance'] })
  analytics.closeAndFlush.mockImplementationOnce(
    () => new Promise(() => undefined)
  )
  const req = Object.assign(new EventEmitter(), { end: jest.fn() })
  jest.mocked(request).mockReturnValue(req)
  const run = startInvocation('init')
  await run.sender
  const { httpClient } = Segment.mock.calls[0][0]
  void httpClient.makeRequest(upload)
  const signal = jest.mocked(request).mock.calls[0][1].signal
  const flush = run.flush()
  jest.advanceTimersByTime(1999)
  expect(signal.aborted).toBe(false)
  jest.advanceTimersByTime(1)
  await flush
  expect(signal.aborted).toBe(true)
})

test('passes transport failures back to the SDK', async () => {
  const req = Object.assign(new EventEmitter(), { end: jest.fn() })
  jest.mocked(request).mockReturnValue(req)
  const run = startInvocation('init')
  await run.sender
  const { httpClient } = Segment.mock.calls[0][0]
  const response = httpClient.makeRequest(upload)
  req.emit('error', new Error('offline'))
  await expect(response).rejects.toThrow('offline')
  await run.flush()
})

test('uses empty status details if an incomplete response reaches the callback', async () => {
  const req = Object.assign(new EventEmitter(), { end: jest.fn() })
  const res = Object.assign(new EventEmitter(), {
    headers: {},
    resume: jest.fn()
  })
  jest.mocked(request).mockImplementation((_url, _options, callback) => {
    callback(res)
    return req
  })
  const run = startInvocation('init')
  await run.sender
  const { httpClient } = Segment.mock.calls[0][0]
  const response = httpClient.makeRequest(upload)
  res.emit('end')
  await expect(response).resolves.toEqual({
    status: 0,
    statusText: '',
    headers: {}
  })
  await run.flush()
})
