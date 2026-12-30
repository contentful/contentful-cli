import { handleAsyncError as handle } from '../../utils/async'
import { log } from '../../utils/log'
import { getTelemetrySettings } from '../../utils/telemetry-preference'

export const command = 'status'
export const desc = 'Show whether the CLI can send usage data'

export const handler = handle(async () => {
  const { reason } = await getTelemetrySettings()
  log(reason ? `Telemetry is off: ${reason}.` : 'Telemetry is on.')
})
