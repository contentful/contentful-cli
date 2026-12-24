import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const userConfigPath = () =>
  join(homedir(), '.contentful', 'contentful-cli', 'config.json')

async function readUserConfig(path: string, signal?: AbortSignal) {
  const text = await readFile(path, { encoding: 'utf8', signal }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
    }
  )
  if (text === undefined) return

  const config: unknown = JSON.parse(text)
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('The CLI user configuration must be a JSON object.')
  }
  return config as Record<string, unknown>
}

export async function setTelemetryPreference(enabled: boolean): Promise<void> {
  const path = userConfigPath()
  const config = await readUserConfig(path)
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })

  const temporaryPath = path + '.' + randomUUID()
  try {
    await writeFile(
      temporaryPath,
      JSON.stringify({ ...config, telemetryEnabled: enabled }, null, 2) + '\n',
      { flag: 'wx', mode: 0o600 }
    )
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
    const config = await readUserConfig(userConfigPath(), signal)
    let enabled = config?.telemetryEnabled
    if (enabled === undefined) {
      // Keep the opt-out saved by draft builds until the user sets a preference here.
      const previous = await readUserConfig(
        join(homedir(), '.contentful-telemetry.json'),
        signal
      )
      enabled = previous ? previous.enabled : true
    }

    return enabled === true
      ? { writeKey }
      : { reason: 'the saved preference is off' }
  } catch {
    return { reason: 'the preference could not be read' }
  }
}
