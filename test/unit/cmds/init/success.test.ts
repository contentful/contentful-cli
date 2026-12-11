import success, { ConnectionType } from '../../../../lib/cmds/init/success'

let consoleLog: jest.SpyInstance

beforeEach(() => {
  consoleLog = jest.spyOn(console, 'log').mockReturnValue(undefined)
})

afterEach(() => {
  consoleLog.mockRestore()
})

const output = () => consoleLog.mock.calls.flat().join('\n')

test.each<[ConnectionType, string, string]>([
  ['React', 'useContentfulQuery', 'GraphiQL'],
  [
    'GraphQL',
    'https://graphql.contentful.com/content/v1/spaces/sp/environments/env',
    'GraphiQL'
  ],
  ['Contentful.js', 'createClient', 'Content Delivery API JS'],
  [
    'REST API',
    'https://preview.contentful.com/spaces/sp/environments/env/entries?access_token=tok',
    'Learn more about Content Delivery API'
  ]
])(
  '%s prints its example and docs link',
  async (connectionType, example, docs) => {
    await success({
      accessToken: 'tok',
      connectionType,
      spaceId: 'sp',
      environmentId: 'env'
    })

    expect(output()).toContain(example)
    expect(output()).toContain(docs)
    expect(output()).toContain('tok')
    expect(output()).toContain('https://contentful.typeform.com/contentful-cli')
  }
)

test('uses placeholders when space and environment are not given', async () => {
  await success({ accessToken: 'tok', connectionType: 'REST API' })

  expect(output()).toContain(
    'https://preview.contentful.com/spaces/{space_id}/environments/{environment_id}/entries'
  )
})
