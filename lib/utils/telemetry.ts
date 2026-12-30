import type { Analytics, HTTPClient } from '@segment/analytics-node'
import { determineAgent } from '@vercel/detect-agent'
import { randomUUID } from 'node:crypto'
import { request } from 'node:https'
import { version } from '../../package.json'
import { proxyObjectToString } from './proxy'
import { getTelemetrySettings } from './telemetry-preference'

const flushTimeout = 2000

export const cliInvocation = Symbol('cliInvocation')

export interface CliInvocation {
  invocationId: string
  startedAt: Date
  sender: Promise<Analytics | undefined>
  flush: () => Promise<void>
}

async function getAgentDetection() {
  let timer: NodeJS.Timeout | undefined
  try {
    const result = await Promise.race([
      determineAgent(),
      new Promise<undefined>(resolve => {
        timer = setTimeout(() => resolve(undefined), 100).unref()
      })
    ])
    if (!result) return 'unknown'
    return result.isAgent ? 'detected' : 'not_detected'
  } catch {
    return 'unknown'
  } finally {
    clearTimeout(timer)
  }
}

function getProxyUrl(proxy: unknown): URL | undefined {
  if (proxy == null) return
  const address = typeof proxy === 'string' ? proxy : proxyObjectToString(proxy)
  const url = new URL(address.includes('://') ? address : `http://${address}`)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Unsupported telemetry proxy protocol.')
  }
  return url
}

function segmentHttpClient(
  proxy: URL | undefined,
  signal: AbortSignal
): HTTPClient {
  return {
    async makeRequest({ url, method, headers, body, httpRequestTimeout }) {
      const requestSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(httpRequestTimeout)
      ])
      // Pass the signal to the agent as well so it cancels a stalled CONNECT.
      const agent = proxy
        ? new (await import('https-proxy-agent')).HttpsProxyAgent(proxy, {
            signal: requestSignal
          })
        : false

      return new Promise((resolve, reject) => {
        const req = request(
          url,
          { method, headers, agent, signal: requestSignal },
          res => {
            res.once('error', reject)
            res.once('end', () =>
              resolve({
                status: res.statusCode ?? 0,
                statusText: res.statusMessage ?? '',
                headers: res.headers
              })
            )
            res.resume()
          }
        )
        req.once('error', reject)
        req.end(body)
      })
    }
  }
}

async function closeInvocation(
  sender: CliInvocation['sender'],
  controller: AbortController
) {
  const deadline = performance.now() + flushTimeout
  let timer: NodeJS.Timeout | undefined
  try {
    await Promise.race([
      new Promise<void>(resolve => {
        timer = setTimeout(resolve, flushTimeout)
      }),
      sender.then(async client => {
        if (client && !controller.signal.aborted) {
          await client.closeAndFlush({
            timeout: Math.max(1, Math.floor(deadline - performance.now()))
          })
        }
      })
    ])
  } catch {
    // Delivery failures must not reach the command.
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
}

export function startInvocation(
  command: string,
  proxy?: unknown
): CliInvocation {
  const invocationId = randomUUID()
  const startedAt = new Date()
  const controller = new AbortController()
  const { signal } = controller

  const sender = (async () => {
    const { writeKey } = await getTelemetrySettings(signal)
    if (!writeKey || signal.aborted) return
    const proxyUrl = getProxyUrl(proxy)
    const agentDetection = await getAgentDetection()
    const { Analytics } = await import('@segment/analytics-node')
    if (signal.aborted) return

    const analytics = new Analytics({
      writeKey,
      flushAt: 1,
      maxRetries: 0,
      httpRequestTimeout: flushTimeout,
      httpClient: segmentHttpClient(proxyUrl, signal)
    })
    analytics.on('error', () => undefined)
    analytics.track({
      event: 'contentful_cli_command_invoked',
      timestamp: startedAt,
      anonymousId: invocationId,
      properties: {
        command,
        cli_version: version,
        invocation_id: invocationId,
        agent_detection: agentDetection
      }
    })
    return analytics
  })().catch(() => undefined)

  let flush: Promise<void> | undefined
  return {
    invocationId,
    startedAt,
    sender,
    flush: () => (flush ??= closeInvocation(sender, controller))
  }
}
