import { cursorPaginate } from '../../../lib/utils/cursor-pagninate'

test('returns the first page when there is no next page', async () => {
  const queryPage = jest.fn().mockResolvedValue({ items: [1, 2] })
  await expect(cursorPaginate({ queryPage })).resolves.toEqual([1, 2])
  expect(queryPage).toHaveBeenCalledTimes(1)
  expect(queryPage).toHaveBeenCalledWith()
})

test('follows next page urls until exhausted', async () => {
  const queryPage = jest
    .fn()
    .mockResolvedValueOnce({ items: [1], pages: { next: '/page2' } })
    .mockResolvedValueOnce({ items: [2], pages: { next: '/page3' } })
    .mockResolvedValueOnce({ items: [3] })
  await expect(cursorPaginate({ queryPage })).resolves.toEqual([1, 2, 3])
  expect(queryPage.mock.calls).toEqual([[], ['/page2'], ['/page3']])
})
