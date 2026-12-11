import open from 'open'
import { handler as loginHandler } from '../../../lib/cmds/login'
import { getContext, setContext } from '../../../lib/context'
import { confirmation, prompt } from '../../../lib/utils/actions'

jest.mock('open')
jest.mock('../../../lib/utils/actions')
jest.mock('../../../lib/context')

const mockedRcConfig = {
  managementToken: 'mockedToken'
}

const mocks = {
  prompt: prompt as jest.MockedFunction<any>,
  open: open as jest.MockedFunction<typeof open>,
  setContext: setContext as jest.MockedFunction<any>,
  getContext: getContext as jest.MockedFunction<any>,
  confirmation: confirmation as jest.MockedFunction<any>
}

mocks.prompt.mockResolvedValue(mockedRcConfig)
mocks.setContext.mockResolvedValue(true)
mocks.getContext.mockResolvedValue({ managementToken: false })
mocks.confirmation.mockResolvedValue(true)

afterEach(() => {
  mocks.prompt.mockClear()
  mocks.open.mockClear()
  mocks.confirmation.mockClear()
  mocks.setContext.mockClear()
  mocks.getContext.mockClear()
})

test('login - without error', async () => {
  const result = await loginHandler({ context: {} })

  if (['win32', 'darwin'].includes(process.platform)) {
    expect(open).toHaveBeenCalled()
    expect(mocks.open.mock.calls[0][0].includes('action=cli')).toBeTruthy()
  }
  expect(confirmation).toHaveBeenCalledTimes(1)
  expect(prompt).toHaveBeenCalledTimes(1)
  expect(setContext).toHaveBeenCalledTimes(1)
  expect(mocks.setContext.mock.calls[0][0]).toEqual(mockedRcConfig)
  expect(result).toBe(mockedRcConfig.managementToken)
})

test('login - uses host from config', async () => {
  await loginHandler({
    context: {
      host: 'api.eu.contentful.com'
    }
  })

  if (['win32', 'darwin'].includes(process.platform)) {
    expect(open).toHaveBeenCalled()
    expect(
      mocks.open.mock.calls[0][0].includes(
        'https://be.eu.contentful.com/oauth/'
      )
    ).toBeTruthy()
  }
})

test('login - uses default host without host in config', async () => {
  await loginHandler({
    context: {}
  })

  if (['win32', 'darwin'].includes(process.platform)) {
    expect(open).toHaveBeenCalled()
    expect(
      mocks.open.mock.calls[0][0].includes('https://be.contentful.com/oauth')
    ).toBeTruthy()
  }
})

test('login - user abort', async () => {
  mocks.confirmation.mockResolvedValueOnce(false)

  await loginHandler({ context: {} })

  expect(confirmation).toHaveBeenCalled()
  if (['win32', 'darwin'].includes(process.platform)) {
    expect(open).not.toHaveBeenCalled()
  }
  expect(setContext).not.toHaveBeenCalled()
  expect(prompt).not.toHaveBeenCalled()
})

test('login - already logged in', async () => {
  mocks.getContext.mockResolvedValueOnce({ managementToken: 'alreadyLoggedIn' })

  await loginHandler({ context: { managementToken: 'token' } })

  expect(open).not.toHaveBeenCalled()
  expect(setContext).not.toHaveBeenCalled()
  expect(prompt).not.toHaveBeenCalled()
})

test('login - with management-token flag', async () => {
  const result = await loginHandler({
    context: { managementToken: 'token' },
    ...mockedRcConfig
  })

  expect(setContext).toHaveBeenCalledTimes(1)
  expect(mocks.setContext.mock.calls[0][0]).toEqual(mockedRcConfig)
  expect(result).toBe(mockedRcConfig.managementToken)
  expect(prompt).not.toHaveBeenCalled()
})

test('login - prints the OAuth URL instead of opening a browser on linux', async () => {
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  Object.defineProperty(process, 'platform', { value: 'linux' })
  const log = jest.spyOn(console, 'log').mockImplementation(() => undefined)
  try {
    await loginHandler({ context: {} })
  } finally {
    Object.defineProperty(process, 'platform', platform)
  }

  expect(open).not.toHaveBeenCalled()
  expect(
    log.mock.calls.some(([msg]) =>
      String(msg).includes('Unable to open your browser automatically')
    )
  ).toBe(true)
  log.mockRestore()
})

test('login - opens the OAuth URL in the browser on macOS', async () => {
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  Object.defineProperty(process, 'platform', { value: 'darwin' })
  try {
    await loginHandler({ context: {} })
  } finally {
    Object.defineProperty(process, 'platform', platform)
  }

  expect(open).toHaveBeenCalledWith(expect.stringContaining('action=cli'), {
    wait: false
  })
})

test('login - token prompt validates the token format', async () => {
  await loginHandler({ context: {} })

  const [[{ validate }]] = mocks.prompt.mock.calls[0]
  expect(validate('a'.repeat(43))).toBe(true)
  expect(validate(` ${'A_-9'.repeat(16)} `)).toBe(true)
  expect(validate('a'.repeat(42))).toBe(false)
  expect(validate('a'.repeat(65))).toBe(false)
  expect(validate('a'.repeat(42) + '!')).toBe(false)
})
