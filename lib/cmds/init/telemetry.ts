import type { CliInvocation } from '../../utils/telemetry'

type InitStep = 'sign_in' | 'space_select' | 'space_create' | 'standard_setup'
type StepStatus = 'started' | 'completed'
type FailureCategory = 'access_denied' | 'unexpected_error'

export type InitProgress = (step: InitStep, status: StepStatus) => void

type InitEvent =
  | { type: 'progress'; step: InitStep; status: StepStatus }
  | { type: 'completed'; flow: 'standard'; outcome: 'ok' }
  | {
      type: 'failed'
      step: InitStep | 'init'
      outcome: 'interrupted'
    }
  | {
      type: 'failed'
      step: InitStep | 'init'
      outcome: 'error'
      failure_category: FailureCategory
    }

function failureCategory(error: unknown): FailureCategory {
  // The CMA SDK uses sys.id as the error name, or the status followed by its text.
  if (
    error instanceof Error &&
    (['AccessDenied', 'Unauthorized', 'InvalidAccessToken'].includes(
      error.name
    ) ||
      /^(401|403) /.test(error.name))
  ) {
    return 'access_denied'
  }
  return 'unexpected_error'
}

export function createInitTelemetry(invocation?: CliInvocation) {
  let step: InitStep | 'init' = 'init'

  function enqueue({ type, ...properties }: InitEvent) {
    if (!invocation) return

    const timestamp = new Date()
    const duration =
      type === 'progress'
        ? {}
        : {
            duration_ms: Math.max(
              0,
              timestamp.getTime() - invocation.startedAt.getTime()
            )
          }

    // The sender resolves after it queues the invocation event. Register each
    // event before the command returns so the existing flush drains it too.
    void invocation.sender
      .then(sender =>
        sender?.track({
          event: `contentful_cli_command_${type}`,
          anonymousId: invocation.invocationId,
          timestamp,
          properties: {
            command: 'init',
            invocation_id: invocation.invocationId,
            ...properties,
            ...duration
          }
        })
      )
      .catch(() => undefined)
  }

  const progress: InitProgress = (nextStep, status) => {
    step = nextStep
    enqueue({ type: 'progress', step, status })
  }

  return {
    progress,
    complete: () =>
      enqueue({ type: 'completed', flow: 'standard', outcome: 'ok' }),
    interrupt: () => enqueue({ type: 'failed', step, outcome: 'interrupted' }),
    fail: (error: unknown) =>
      enqueue({
        type: 'failed',
        step,
        outcome: 'error',
        failure_category: failureCategory(error)
      })
  }
}
