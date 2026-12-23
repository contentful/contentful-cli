import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const preferencePath = () => join(homedir(), '.contentful-telemetry.json')

export async function setTelemetryPreference(enabled: boolean): Promise<void> {
  const path = preferencePath()
  const temporaryPath = path + '.' + randomUUID()
  try {
    await writeFile(temporaryPath, JSON.stringify({ enabled }) + '\n', {
      flag: 'wx',
      mode: 0o600
    })
    await rename(temporaryPath, path)
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => undefined)
    throw error
  }
}

export async function getTelemetrySettings(signal?: AbortSignal) {
  if (process.env.DISABLE_ANALYTICS) {
    return { reason: 'DISABLE_ANALYTICS is set' }
  }
  const writeKey = process.env.CONTENTFUL_CLI_SEGMENT_WRITE_KEY?.trim()
  if (!writeKey) {
    return { reason: 'no Segment write key is configured' }
  }

  try {
    const preference = JSON.parse(
      await readFile(preferencePath(), { encoding: 'utf8', signal })
    )
    return preference?.enabled === true
      ? { writeKey }
      : { reason: 'the saved preference is off' }
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT'
      ? { writeKey }
      : { reason: 'the preference could not be read' }
  }
}
