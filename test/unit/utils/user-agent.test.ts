import { determineAgent } from '@vercel/detect-agent'
import { version } from '../../../package.json'
import { getApplicationHeader } from '../../../lib/utils/user-agent'

jest.mock('@vercel/detect-agent', () => ({ determineAgent: jest.fn() }))

test.each([true, false])('formats agent detection result %s', async isAgent => {
  jest
    .mocked(determineAgent)
    .mockResolvedValue(
      isAgent
        ? { isAgent: true, agent: { name: 'codex' } }
        : { isAgent: false, agent: undefined }
    )

  expect(await getApplicationHeader()).toBe(
    `contentful.cli/${version}; is-agent=${isAgent ? 1 : 0}`
  )
})
