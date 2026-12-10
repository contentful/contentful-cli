const { handler } = require('../../../../lib/cmds/content-type_cmds/get')
const { log } = require('../../../../lib/utils/log')
const {
  createManagementClient
} = require('../../../../lib/utils/contentful-clients')

jest.mock('../../../../lib/utils/log')
jest.mock('../../../../lib/utils/contentful-clients')

const getContentType = jest.fn().mockResolvedValue({
  sys: { id: 'blogPost' },
  name: 'Blog Post',
  displayField: 'title',
  fields: [
    { id: 'title', name: 'Title', type: 'Symbol', required: true },
    { id: 'body', name: 'Body', type: 'Text', required: false }
  ]
})
const getEnvironment = jest.fn().mockResolvedValue({ getContentType })
const getSpace = jest.fn().mockResolvedValue({ getEnvironment })
createManagementClient.mockResolvedValue({ getSpace })

test('shows content type properties and fields', async () => {
  await handler({
    _: ['content-type', 'get'],
    id: 'blogPost',
    header: 'X-Foo: bar',
    context: {
      managementToken: 'token',
      activeSpaceId: 'space',
      activeEnvironmentId: 'env'
    }
  })

  expect(createManagementClient).toHaveBeenCalledWith({
    accessToken: 'token',
    feature: 'content_type-get',
    headers: { 'X-Foo': 'bar' }
  })
  expect(getSpace).toHaveBeenCalledWith('space')
  expect(getEnvironment).toHaveBeenCalledWith('env')
  expect(getContentType).toHaveBeenCalledWith('blogPost')

  const [[props], [fields]] = log.mock.calls
  expect(props).toContain('Blog Post')
  expect(props).toContain('title')
  expect(fields).toMatch(/\*.*title.*Title.*Symbol.*true/)
  expect(fields).toMatch(/body.*Body.*Text.*false/)
})
