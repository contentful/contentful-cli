import { handleAsyncError as handle } from '../../utils/async'
import { log } from '../../utils/log'
import { setTelemetryPreference } from '../../utils/telemetry-preference'

export const command = 'enable'
export const desc = 'Save your preference to share anonymous usage data'

export const handler = handle(async () => {
  await setTelemetryPreference(true)
  log('Telemetry preference saved: on.')
})
