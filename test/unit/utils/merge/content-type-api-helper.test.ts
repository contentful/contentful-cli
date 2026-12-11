import { ContentTypeApiHelper } from '../../../../lib/utils/merge/content-type-api-helper'

test('getAll pages through all content types of an environment', async () => {
  const get = jest
    .fn()
    .mockResolvedValueOnce({
      items: [{ sys: { id: 'a' } }],
      total: 2,
      skip: 0,
      limit: 1
    })
    .mockResolvedValueOnce({
      items: [{ sys: { id: 'b' } }],
      total: 2,
      skip: 1,
      limit: 1
    })
  const client = { raw: { get } }

  const result = await ContentTypeApiHelper.getAll({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    client: client as any,
    spaceId: 'space',
    environmentId: 'master'
  })

  expect(result.map(ct => ct.sys.id)).toEqual(['a', 'b'])
  expect(get).toHaveBeenCalledWith(
    '/spaces/space/environments/master/content_types',
    { params: { limit: 100, skip: 0 } }
  )
  expect(get).toHaveBeenLastCalledWith(
    '/spaces/space/environments/master/content_types',
    { params: { limit: 100, skip: 1 } }
  )
})
