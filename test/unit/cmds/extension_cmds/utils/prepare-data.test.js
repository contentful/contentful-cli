const fs = require('fs')
const prepareData = require('../../../../../lib/cmds/extension_cmds/utils/prepare-data')
const { readFileP } = require('../../../../../lib/utils/fs')

jest.mock('../../../../../lib/utils/fs')

afterEach(() => jest.restoreAllMocks())

test('throws when the descriptor is not valid JSON', async () => {
  readFileP.mockResolvedValueOnce('{ not json')
  await expect(prepareData({ descriptor: 'bad.json' })).rejects.toThrow(
    'Error parsing descriptor file'
  )
  expect(readFileP).toHaveBeenCalledWith('bad.json', 'utf8')
})

test('reads ./extension.json by default when it exists', async () => {
  jest.spyOn(fs, 'existsSync').mockReturnValue(true)
  readFileP.mockResolvedValueOnce(
    JSON.stringify({ id: 'from-file', name: 'Widget', src: 'https://x' })
  )
  await expect(prepareData({})).resolves.toEqual({
    id: 'from-file',
    extension: { name: 'Widget', src: 'https://x' }
  })
  expect(readFileP).toHaveBeenCalledWith('./extension.json', 'utf8')
})
