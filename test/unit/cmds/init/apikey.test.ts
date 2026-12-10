import { getPreviewApiKey } from '../../../../lib/cmds/init/apikey'

function makeSpace(previewKeys: { accessToken: string }[]) {
  return {
    name: 'My space',
    getPreviewApiKeys: jest.fn().mockResolvedValue({ items: previewKeys }),
    createApiKey: jest
      .fn()
      .mockResolvedValue({ preview_api_key: { sys: { id: 'preview-id' } } }),
    getPreviewApiKey: jest.fn().mockResolvedValue({ accessToken: 'created' })
  }
}

test('returns the first existing preview api key', async () => {
  const space = makeSpace([{ accessToken: 'existing' }, { accessToken: 'b' }])

  const result = await getPreviewApiKey(space as any, 'master')

  expect(result).toBe('existing')
  expect(space.createApiKey).not.toHaveBeenCalled()
})

test('creates an api key for the environment when none exist', async () => {
  const space = makeSpace([])

  const result = await getPreviewApiKey(space as any, 'env')

  expect(space.createApiKey).toHaveBeenCalledWith({
    name: 'My space',
    environments: [
      { sys: { type: 'Link', linkType: 'Environment', id: 'env' } }
    ]
  })
  expect(space.getPreviewApiKey).toHaveBeenCalledWith('preview-id')
  expect(result).toBe('created')
})
