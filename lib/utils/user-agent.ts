import { version } from '../../package.json'

export async function getApplicationHeader(): Promise<string> {
  const { determineAgent } = require('@vercel/detect-agent')
  const { isAgent } = await determineAgent()

  // shortcut: the SDK preserves application delimiters, use a dedicated facet API if it adds one.
  return `contentful.cli/${version}; is-agent=${isAgent ? 1 : 0}`
}
