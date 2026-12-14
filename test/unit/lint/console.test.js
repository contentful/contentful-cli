// LNT-002: only lib/utils/log.js may use console
const { ESLint } = require('eslint')

const eslint = new ESLint()

const lint = async (code, filePath) => {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages.filter(m => m.ruleId === 'no-restricted-syntax')
}

test('flags console calls in command code', async () => {
  const messages = await lint("console.log('x')\n", 'lib/cmds/fake.ts')
  expect(messages).toHaveLength(1)
  expect(messages[0].severity).toBe(2)
  expect(messages[0].message).toMatch(/^LNT-002: /)
})

test('flags console references, not just calls', async () => {
  const messages = await lint('p.catch(console.error)\n', 'lib/cmds/fake.ts')
  expect(messages).toHaveLength(1)
})

test('flags console in bin', async () => {
  expect(await lint("console.error('x')\n", 'bin/fake.js')).toHaveLength(1)
})

test('allows console in log.js', async () => {
  expect(await lint("console.log('x')\n", 'lib/utils/log.js')).toHaveLength(0)
})

test('still flags process.exit in log.js', async () => {
  const messages = await lint('process.exit(1)\n', 'lib/utils/log.js')
  expect(messages).toHaveLength(1)
  expect(messages[0].message).toMatch(/^LNT-001: /)
})

test('still flags console in async.ts', async () => {
  expect(await lint("console.log('x')\n", 'lib/utils/async.ts')).toHaveLength(1)
})
