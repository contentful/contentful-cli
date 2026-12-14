import greetings from '../../../../lib/cmds/init/greetings'

test('prints the welcome box', () => {
  const consoleLog = jest.spyOn(console, 'log').mockReturnValue(undefined)

  greetings()

  expect(consoleLog).toHaveBeenCalledTimes(1)
  const output = consoleLog.mock.calls[0][0]
  expect(output).toContain('Welcome to')
  expect(output).toContain('Contentful')
  expect(output).toContain('Launch your projects faster')
  consoleLog.mockRestore()
})
