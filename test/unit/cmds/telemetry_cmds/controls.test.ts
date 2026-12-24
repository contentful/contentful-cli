import { handler as enable } from '../../../../lib/cmds/telemetry_cmds/enable'
import { handler as disable } from '../../../../lib/cmds/telemetry_cmds/disable'
import { handler as status } from '../../../../lib/cmds/telemetry_cmds/status'
import { log } from '../../../../lib/utils/log'
import {
  getTelemetrySettings,
  setTelemetryPreference
} from '../../../../lib/utils/telemetry-preference'

jest.mock('../../../../lib/utils/log')
jest.mock('../../../../lib/utils/telemetry-preference')

const argv = {} as Parameters<typeof status>[0]

beforeEach(() => jest.clearAllMocks())

test('enable saves an on preference', async () => {
  await enable(argv)
  expect(setTelemetryPreference).toHaveBeenCalledWith(true)
  expect(log).toHaveBeenCalledWith('Telemetry preference saved: on.')
})

test('disable saves an off preference', async () => {
  await disable(argv)
  expect(setTelemetryPreference).toHaveBeenCalledWith(false)
  expect(log).toHaveBeenCalledWith('Telemetry preference saved: off.')
})

test('status shows when telemetry can send', async () => {
  jest.mocked(getTelemetrySettings).mockResolvedValue({ writeKey: 'test-key' })
  await status(argv)
  expect(log).toHaveBeenCalledWith('Telemetry is on.')
})

test('status explains when telemetry is off', async () => {
  jest
    .mocked(getTelemetrySettings)
    .mockResolvedValue({ reason: 'DISABLE_ANALYTICS is set' })
  await status(argv)
  expect(log).toHaveBeenCalledWith(
    'Telemetry is off: DISABLE_ANALYTICS is set.'
  )
})
