import {
  createManagementClient,
  createPlainClient
} from '../../../lib/utils/contentful-clients'
import { createClient } from 'contentful-management'
import { version } from '../../../package.json'

jest.mock('contentful-management', () => ({ createClient: jest.fn() }))

describe('contentful-client', () => {
  beforeEach(() => createClient.mockClear())

  test.each([
    ['management client', createManagementClient],
    ['plain client', createPlainClient]
  ])(
    'sets the exact application version for a %s',
    async (_, createClientFactory) => {
      await createClientFactory({ accessToken: 'accessToken' })
      expect(createClient).toHaveBeenCalledTimes(1)
      expect(createClient.mock.calls[0][0].application).toBe(
        `contentful.cli/${version}`
      )
    }
  )
})
