const paginate = require('../../../lib/utils/pagination')

test('paginates over multi page api results', async () => {
  const exampleMethod = jest.fn()
  exampleMethod.mockReturnValueOnce({
    items: [
      {
        id: 'item 1'
      }
    ],
    skip: 0,
    limit: 1,
    total: 2
  })
  exampleMethod.mockReturnValueOnce({
    items: [
      {
        id: 'item 2'
      }
    ],
    skip: 1,
    limit: 1,
    total: 2
  })
  const client = {
    exampleMethod
  }
  const result = await paginate({ client, method: 'exampleMethod', limit: 1 })

  expect(result.items[0].id).toBe('item 1')
  expect(result.items[1].id).toBe('item 2')
  expect(result.items.length).toBe(2)
  expect(exampleMethod).toHaveBeenCalledTimes(2)
})

test('does not paginate over single page api results', async () => {
  const exampleMethod = jest.fn()
  exampleMethod.mockReturnValue({
    items: [
      {
        id: 'item 1'
      }
    ],
    skip: 0,
    limit: 1,
    total: 1
  })
  const client = {
    exampleMethod
  }
  const result = await paginate({ client, method: 'exampleMethod', limit: 1 })

  expect(result.items[0].id).toBe('item 1')
  expect(result.items.length).toBe(1)
  expect(exampleMethod).toHaveBeenCalledTimes(1)
})

test('passes the query and default order to the client', async () => {
  const exampleMethod = jest.fn().mockResolvedValue({ items: [], total: 0 })
  await paginate({
    client: { exampleMethod },
    method: 'exampleMethod',
    query: { 'sys.id': 'x' }
  })
  expect(exampleMethod).toHaveBeenCalledWith({
    limit: 100,
    skip: 0,
    order: 'sys.createdAt,sys.id',
    'sys.id': 'x'
  })
})

test('returns an empty collection for an empty response', async () => {
  const exampleMethod = jest.fn().mockResolvedValue('')
  await expect(
    paginate({ client: { exampleMethod }, method: 'exampleMethod' })
  ).resolves.toEqual({ items: [] })
})
