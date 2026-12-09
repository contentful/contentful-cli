const { addHandler } = require('../../../../lib/cmds/config_cmds/add')
const { setContext, storeRuntimeConfig } = require('../../../../lib/context')
const { success } = require('../../../../lib/utils/log')
const { successEmoji } = require('../../../../lib/utils/emojis')

jest.mock('../../../../lib/context')
jest.mock('../../../../lib/utils/log')

storeRuntimeConfig.mockResolvedValue()

afterEach(() => {
  setContext.mockClear()
  storeRuntimeConfig.mockClear()
  success.mockClear()
})

test('config add command', async () => {
  await addHandler({ proxy: 'user:password@host:8080' })
  const expectedProxy = {
    host: 'host',
    port: 8080,
    isHttps: false,
    auth: {
      username: 'user',
      password: 'password'
    }
  }
  expect(setContext.mock.calls[0][0].proxy).toEqual(expectedProxy)
  expect(success).toHaveBeenCalledWith(
    `${successEmoji} config added successfully`
  )
})

test('config add stores options without proxy and drops null values', async () => {
  await addHandler({
    managementToken: 'token',
    host: null,
    unrelated: 'ignored',
    activeSpaceId: undefined
  })
  expect(setContext).toHaveBeenCalledWith({ managementToken: 'token' })
  expect(storeRuntimeConfig).toHaveBeenCalledTimes(1)
})

test('config add rejects when no option is given', async () => {
  await expect(addHandler({ unrelated: 'x' })).rejects.toThrow(
    'Make sure to specify at least one option'
  )
  expect(setContext).not.toHaveBeenCalled()
})

test('config add rejects a malformed proxy', async () => {
  await expect(addHandler({ proxy: 'not-a-proxy' })).rejects.toThrow(
    'Please provide the proxy config in the following format'
  )
  expect(setContext).not.toHaveBeenCalled()
})

test('config add builder fail handler logs the message and exits', () => {
  const { builder } = require('../../../../lib/cmds/config_cmds/add')
  const { error } = require('../../../../lib/utils/log')
  let failFn
  const yargs = new Proxy(
    {},
    {
      get: (_target, prop) => fn => {
        if (prop === 'fail') failFn = fn
        return yargs
      }
    }
  )
  builder(yargs)
  const exit = jest.spyOn(process, 'exit').mockImplementation(() => undefined)
  failFn('bad args')
  expect(error).toHaveBeenCalledWith('bad args')
  expect(exit).toHaveBeenCalledWith(1)
  exit.mockRestore()
})
