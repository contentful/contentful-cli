import { log } from '../../lib/utils/log'
import {
  getCommand,
  buildContext,
  assertContext
} from '../../lib/utils/middlewares'
import { handler as logoutHandler } from '../../lib/cmds/logout'
const { version } = require('../../package.json')

jest.mock('../../lib/utils/log')
jest.mock('../../lib/utils/middlewares', () => ({
  getCommand: jest.fn(() => ({ cmd: 'logout' })),
  buildContext: jest.fn(() => ({ context: { managementToken: 'token' } })),
  assertContext: jest.fn()
}))
// yargs' commandDir only loads .js files under jest, so `logout` (logout.js)
// is the command used to exercise the router
jest.mock('../../lib/cmds/logout', () => ({
  command: 'logout',
  desc: 'Logout from Contentful',
  handler: jest.fn()
}))

const mocks = {
  log: log as jest.Mock,
  getCommand: getCommand as jest.Mock,
  buildContext: buildContext as jest.Mock,
  assertContext: assertContext as jest.Mock,
  logoutHandler: logoutHandler as jest.Mock
}

const originalArgv = process.argv
let exit: jest.SpyInstance
let consoleError: jest.SpyInstance

function runCli(...args: string[]) {
  process.argv = ['node', 'contentful', ...args]
  jest.isolateModules(() => {
    require('../../lib/cli')
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  exit = jest
    .spyOn(process, 'exit')
    .mockImplementation((() => undefined) as never)
  consoleError = jest.spyOn(console, 'error').mockReturnValue(undefined)
})

afterEach(() => {
  process.argv = originalArgv
  exit.mockRestore()
  consoleError.mockRestore()
})

test('runs the middlewares and the handler of a valid command', () => {
  runCli('logout')

  expect(mocks.getCommand).toHaveBeenCalled()
  expect(mocks.buildContext).toHaveBeenCalled()
  expect(mocks.assertContext).toHaveBeenCalled()
  expect(mocks.logoutHandler).toHaveBeenCalledWith(
    expect.objectContaining({
      _: ['logout'],
      context: { managementToken: 'token' }
    })
  )
  expect(exit).not.toHaveBeenCalled()
})

test('prints help and the message for an unknown command and exits 1', () => {
  runCli('nope')

  expect(consoleError).toHaveBeenCalledWith(
    expect.stringContaining('Usage: contentful <cmd> [args]')
  )
  expect(consoleError).toHaveBeenCalledWith(
    expect.stringContaining('Unknown argument: nope')
  )
  expect(exit).toHaveBeenCalledWith(1)
  expect(mocks.logoutHandler).not.toHaveBeenCalled()
})

test('prints help and the message without a command and exits 1', () => {
  runCli()

  expect(consoleError).toHaveBeenCalledWith('Please specify a command.')
  expect(exit).toHaveBeenCalledWith(1)
})

test('rethrows errors raised by a command handler', () => {
  mocks.logoutHandler.mockImplementationOnce(() => {
    throw new Error('handler failed')
  })

  expect(() => runCli('logout')).toThrow('handler failed')
  expect(exit).not.toHaveBeenCalled()
})

test('rethrows yargs errors passed to .fail instead of printing help', () => {
  mocks.logoutHandler.mockImplementationOnce(() => {
    // required at call time so it is the YError of the isolated yargs instance
    const YError = require('yargs/lib/yerror')
    throw new YError('yargs failed')
  })

  expect(() => runCli('logout')).toThrow('yargs failed')
  expect(consoleError).not.toHaveBeenCalled()
  expect(exit).not.toHaveBeenCalled()
})

test('-v without a command logs the package version', () => {
  runCli('-v')

  expect(mocks.log).toHaveBeenCalledWith(version)
  expect(exit).not.toHaveBeenCalled()
})
