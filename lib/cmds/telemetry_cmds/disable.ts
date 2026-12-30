import { handleAsyncError as handle } from '../../utils/async'
import { log } from '../../utils/log'
import { setTelemetryPreference } from '../../utils/telemetry-preference'

export const command = 'disable'
export const desc = 'Turn off anonymous CLI usage tracking'

export const handler = handle(async () => {
  await setTelemetryPreference(false)
  log('Telemetry preference saved: off.')
})
