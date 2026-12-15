import { determineAgent } from '@vercel/detect-agent'
import { version } from '../../package.json'

export async function getApplicationHeader(): Promise<string> {
  const { isAgent, agent } = await determineAgent()
  const agentName = isAgent ? agent?.name || 'unknown' : 'none'

  // shortcut: the SDK preserves application delimiters, use a dedicated facet API if it adds one.
  return `contentful.cli/${version}; ai-agent ${agentName}`
}
