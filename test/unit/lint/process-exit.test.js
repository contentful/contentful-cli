// LNT-001: only handleAsyncError (lib/utils/async.ts) may call process.exit
const { ESLint } = require('eslint')

const eslint = new ESLint()

const lnt001 = async filePath => {
  const [result] = await eslint.lintText('process.exit(1)\n', { filePath })
  return result.messages.filter(m => m.ruleId === 'no-restricted-syntax')
}

test('flags process.exit in command code', async () => {
  const messages = await lnt001('lib/cmds/space_cmds/fake.ts')
  expect(messages).toHaveLength(1)
  expect(messages[0].severity).toBe(2)
  expect(messages[0].message).toMatch(/^LNT-001: /)
})

test('flags process.exit in bin', async () => {
  expect(await lnt001('bin/fake.js')).toHaveLength(1)
})

test('allows process.exit in handleAsyncError', async () => {
  expect(await lnt001('lib/utils/async.ts')).toHaveLength(0)
})
