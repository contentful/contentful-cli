const { removeHandler } = require('../../../../lib/cmds/config_cmds/remove')
const {
  setContext,
  emptyContext,
  storeRuntimeConfig
} = require('../../../../lib/context')
const { success } = require('../../../../lib/utils/log')
const { successEmoji } = require('../../../../lib/utils/emojis')

jest.mock('../../../../lib/context')
jest.mock('../../../../lib/utils/log')

storeRuntimeConfig.mockResolvedValue()

test('config remove command', async () => {
  await removeHandler({
    context: { managementToken: 'managementToken' },
    proxy: true
  })
  expect(setContext.mock.calls[0][0]).toEqual({
    managementToken: 'managementToken'
  })
  expect(success).toHaveBeenCalledWith(
    `${successEmoji} config removed successfully`
  )
})

test('config remove --all clears every config', async () => {
  setContext.mockClear()
  await removeHandler({
    context: { managementToken: 'managementToken', host: 'h' },
    all: true
  })
  expect(emptyContext).toHaveBeenCalled()
  expect(setContext).toHaveBeenCalledWith({})
})
