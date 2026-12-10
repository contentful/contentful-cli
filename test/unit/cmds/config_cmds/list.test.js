const { listHandler } = require('../../../../lib/cmds/config_cmds/list')
const { success } = require('../../../../lib/utils/log')

jest.mock('../../../../lib/utils/log')

test('config list prints every config, serializing the proxy', async () => {
  await listHandler({
    context: {
      managementToken: 'token',
      proxy: { host: 'host', port: 8080, auth: { username: 'user' } }
    }
  })
  const output = success.mock.calls[0][0]
  expect(output).toContain('managementToken: token')
  expect(output).toContain('proxy: http://user@host:8080')
})
