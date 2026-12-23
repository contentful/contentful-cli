import { Argv } from 'yargs'
import { logError } from './log'
import { CliInvocation, cliInvocation } from './telemetry'

export const handleAsyncError =
  (asyncFn: (params: any) => Promise<unknown>, errorHandler = logError) =>
  (argv: Argv & { [cliInvocation]?: CliInvocation }) => {
    const invocation = argv?.[cliInvocation]
    return asyncFn(argv).then(
      async value => {
        if (invocation) await invocation.flush()
        return value
      },
      async (error: Error) => {
        errorHandler(error)
        if (invocation) await invocation.flush()
        // yargs 13 does not await rejected command promises.
        process.exit(1)
      }
    )
  }
