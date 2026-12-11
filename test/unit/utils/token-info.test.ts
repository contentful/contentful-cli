import { tokenInfo } from '../../../lib/utils/token-info'
import { getConfigPath, getContext } from '../../../lib/context'

jest.mock('../../../lib/context')

const mockedGetConfigPath = getConfigPath as jest.Mock
const mockedGetContext = getContext as jest.Mock

let logSpy: jest.SpyInstance
beforeEach(() => {
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined)
})
afterEach(() => {
  logSpy.mockRestore()
  jest.resetAllMocks()
})

test('prints the token and config path in a box', async () => {
  mockedGetConfigPath.mockResolvedValue('/home/me/.contentfulrc.json')
  mockedGetContext.mockResolvedValue({ managementToken: 'CFPAT-123' })
  await tokenInfo()
  expect(logSpy).toHaveBeenCalledTimes(1)
  const output = logSpy.mock.calls[0][0]
  expect(output).toContain('CFPAT-123')
  expect(output).toContain('/home/me/.contentfulrc.json')
})

test('prints nothing without a management token', async () => {
  mockedGetConfigPath.mockResolvedValue('/home/me/.contentfulrc.json')
  mockedGetContext.mockResolvedValue({})
  await tokenInfo()
  expect(logSpy).not.toHaveBeenCalled()
})

test('prints nothing without a config path', async () => {
  mockedGetConfigPath.mockResolvedValue(undefined)
  mockedGetContext.mockResolvedValue({ managementToken: 'CFPAT-123' })
  await tokenInfo()
  expect(logSpy).not.toHaveBeenCalled()
})
