const {
  assertExtensionValuesProvided
} = require('../../../../../lib/cmds/extension_cmds/utils/assertions')

test('update requires an id', async () => {
  await expect(
    assertExtensionValuesProvided(
      { extension: { name: 'Widget', src: 'https://x' } },
      'update'
    )
  ).rejects.toThrow('Missing required properties: id')
})

test('update passes with id, name and one source', async () => {
  await expect(
    assertExtensionValuesProvided(
      { id: 'x', extension: { name: 'Widget', src: 'https://x' } },
      'update'
    )
  ).resolves.toBeUndefined()
})
