import path from 'path'
import { readContentFile } from '../../../../../lib/cmds/organization_cmds/utils/read-content-file'
import { readFileP } from '../../../../../lib/utils/fs'

jest.mock('../../../../../lib/utils/fs')

test('reads and parses the content file relative to cwd', async () => {
  ;(readFileP as unknown as jest.Mock).mockResolvedValue('{"taxonomy":{}}')

  await expect(readContentFile('content.json')).resolves.toEqual({
    taxonomy: {}
  })
  expect(readFileP).toHaveBeenCalledWith(
    path.resolve(process.cwd(), 'content.json'),
    'utf8'
  )
})
