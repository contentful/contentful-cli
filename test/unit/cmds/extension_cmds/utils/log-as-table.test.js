const {
  logExtension
} = require('../../../../../lib/cmds/extension_cmds/utils/log-as-table')
const { log } = require('../../../../../lib/utils/log')

jest.mock('../../../../../lib/utils/log')

beforeEach(() => log.mockClear())

test('logs a sidebar srcdoc extension in a non-master environment', () => {
  logExtension(
    {
      sys: { id: 'ext', version: 2 },
      extension: {
        name: 'Widget',
        srcdoc: '<h1/>',
        sidebar: true,
        parameters: { instance: [{}], installation: [{}, {}] }
      },
      parameters: { a: 1 }
    },
    'space',
    'dev'
  )

  expect(log).toHaveBeenCalledWith('Environment: dev\n')
  expect(log).toHaveBeenCalledWith(
    'Your extension: https://app.contentful.com/spaces/space/environments/dev/settings/extensions/ext\n'
  )
  const table = log.mock.calls[3][0]
  expect(table).toContain('Sidebar')
  expect(table).toContain('[uses srcdoc]')
  expect(table).toContain('Installation: 2')
})

test('defaults to the master environment', () => {
  logExtension(
    { sys: { id: 'ext', version: 1 }, extension: { name: 'W', src: 's' } },
    'space'
  )
  expect(log).toHaveBeenCalledWith('Environment: master\n')
  expect(log).toHaveBeenCalledWith(
    'Your extension: https://app.contentful.com/spaces/space/settings/extensions/ext\n'
  )
  expect(log.mock.calls[3][0]).not.toContain('Sidebar')
})
