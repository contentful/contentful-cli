import { createServer } from 'http'
import { mkdtemp, rm, writeFile } from 'fs/promises'
import { AddressInfo } from 'net'
import { join } from 'path'
import { platform, tmpdir } from 'os'
import execa from 'execa'
import { version } from '../../package.json'

jest.setTimeout(60000)

const binaries = {
  darwin: 'contentful-cli-macos',
  linux: 'contentful-cli-linux',
  win32: 'contentful-cli-win.exe'
}
const binary = join(__dirname, '../../build', binaries[platform()])

describe.each([
  ['Node CLI', process.execPath, [join(__dirname, '../../bin/contentful.js')]],
  ['standalone CLI', binary, []]
])('%s', (_, cmd, args) => {
  test.each(['codex', 'claude', 'none'])(
    'sends ai-agent %s with the existing header fields',
    async agentName => {
      const headers: string[] = []
      const server = createServer((request, response) => {
        headers.push(request.headers['x-contentful-user-agent'] as string)
        response.setHeader('Content-Type', 'application/json')
        response.end(
          JSON.stringify({
            sys: { type: 'Array' },
            items: [],
            total: 0,
            skip: 0,
            limit: 100
          })
        )
      })
      const directory = await mkdtemp(join(tmpdir(), 'contentful-agent-'))

      try {
        await new Promise<void>(resolve =>
          server.listen(0, '127.0.0.1', resolve)
        )
        const { port } = server.address() as AddressInfo
        const configFile = join(directory, '.contentfulrc.json')
        await writeFile(
          configFile,
          JSON.stringify({
            host: `127.0.0.1:${port}`,
            insecure: true,
            managementToken: 'test-token'
          })
        )

        await execa(cmd, [...args, 'space', 'list'], {
          extendEnv: false,
          env: {
            PATH: process.env.PATH,
            CONTENTFUL_CONFIG_FILE: configFile,
            AI_AGENT: agentName === 'none' ? '' : agentName
          }
        })

        expect(headers.length).toBeGreaterThan(0)
        for (const header of headers) {
          expect(
            header.split('; ').filter(part => part.startsWith('ai-agent '))
          ).toEqual([`ai-agent ${agentName}`])
          expect(header).toContain(`app contentful.cli/${version};`)
          expect(header).toContain('feature space-list;')
          expect(header).toMatch(/sdk contentful-management\.js\/[^;]+;/)
          expect(header).toContain('platform node.js/')
          expect(header).toContain('os ')
        }
      } finally {
        await new Promise<void>((resolve, reject) =>
          server.close(error => (error ? reject(error) : resolve()))
        )
        await rm(directory, { recursive: true, force: true })
      }
    }
  )
})
