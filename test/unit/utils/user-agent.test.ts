import { determineAgent } from '@vercel/detect-agent'
import { version } from '../../../package.json'
import { getApplicationHeader } from '../../../lib/utils/user-agent'

jest.mock('@vercel/detect-agent', () => ({ determineAgent: jest.fn() }))

test.each([
  [{ isAgent: true, agent: { name: 'claude' } }, 'claude'],
  [{ isAgent: true, agent: { name: 'codex' } }, 'codex'],
  [{ isAgent: false, agent: undefined }, 'none'],
  [{ isAgent: true, agent: undefined }, 'unknown'],
  [{ isAgent: true, agent: {} }, 'unknown'],
  [{ isAgent: true, agent: { name: '' } }, 'unknown']
])('formats agent detection result %j as %s', async (result, expected) => {
  jest.mocked(determineAgent).mockResolvedValue(
    // Exercise missing names even though the current package types require one.
    result as Awaited<ReturnType<typeof determineAgent>>
  )

  expect(await getApplicationHeader()).toBe(
    `contentful.cli/${version}; ai-agent ${expected}`
  )
})
