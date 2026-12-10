const { resolve } = require('path')
const readSrcDocFile = require('../../../../../lib/cmds/extension_cmds/utils/read-srcdoc-file')
const { readFileP } = require('../../../../../lib/utils/fs')

jest.mock('../../../../../lib/utils/fs')

test('replaces srcdoc path with the file content', async () => {
  readFileP.mockResolvedValueOnce(Buffer.from('<h1>hi</h1>'))
  const extension = { srcdoc: 'bundle.html' }
  await readSrcDocFile(extension)
  expect(readFileP).toHaveBeenCalledWith(resolve('bundle.html'))
  expect(extension.srcdoc).toBe('<h1>hi</h1>')
})
