import {
  createManagementClient,
  createPlainClient
} from '../../../lib/utils/contentful-clients'
import { createClient } from 'contentful-management'
import { version } from '../../../package.json'
import { determineAgent } from '@vercel/detect-agent'

jest.mock('contentful-management', () => ({ createClient: jest.fn() }))
jest.mock('@vercel/detect-agent', () => ({ determineAgent: jest.fn() }))

describe('contentful-client', () => {
  beforeEach(() => jest.clearAllMocks())

  describe.each([
    ['management', createManagementClient],
    ['plain', createPlainClient]
  ])('%s client', (_, createClientFactory) => {
    test.each([true, false])(
      'tracks agent detection result %s',
      async isAgent => {
        jest
          .mocked(determineAgent)
          .mockResolvedValue(
            isAgent
              ? { isAgent: true, agent: { name: 'codex' } }
              : { isAgent: false, agent: undefined }
          )

        await createClientFactory({
          accessToken: 'accessToken',
          feature: 'test'
        })

        expect(createClient).toHaveBeenCalledTimes(1)
        expect(createClient.mock.calls[0][0]).toEqual(
          expect.objectContaining({
            application: `contentful.cli/${version}; is-agent=${
              isAgent ? 1 : 0
            }`,
            feature: 'test'
          })
        )
      }
    )
  })
})
