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

test.each([
  ['Node CLI', process.execPath, [join(__dirname, '../../bin/contentful.js')]],
  ['standalone CLI', binary, []]
])(
  '%s sends the agent facet with the existing header fields',
  async (_, cmd, args) => {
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
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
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
        env: { CONTENTFUL_CONFIG_FILE: configFile, AI_AGENT: 'codex' }
      })

      expect(headers.length).toBeGreaterThan(0)
      for (const header of headers) {
        expect(
          header.split('; ').filter(part => part.startsWith('is-agent='))
        ).toEqual(['is-agent=1'])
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
