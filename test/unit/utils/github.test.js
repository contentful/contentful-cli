const fs = require('fs')
const os = require('os')
const path = require('path')
const { Readable } = require('stream')

const axios = require('axios')
const tar = require('tar')

const { getLatestGitHubRelease } = require('../../../lib/utils/github')

jest.mock('axios')

let workDir

beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'github-util-'))
})

afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true })
})

function mockRelease(tarballStream) {
  axios
    .mockResolvedValueOnce({ data: { tarball_url: 'https://example.test/t' } })
    .mockResolvedValueOnce({ data: tarballStream })
}

test('unpacks the release tarball without its top-level directory', async () => {
  const source = path.join(workDir, 'source')
  fs.mkdirSync(path.join(source, 'repo-abc123', 'blog'), { recursive: true })
  fs.writeFileSync(
    path.join(source, 'repo-abc123', 'blog', 'contentful-export.json'),
    '{"contentTypes":[]}'
  )
  const archive = path.join(workDir, 'release.tar.gz')
  await tar.create({ file: archive, cwd: source, gzip: true }, ['repo-abc123'])
  mockRelease(fs.createReadStream(archive))

  const destination = path.join(workDir, 'destination')
  await getLatestGitHubRelease('org/repo', destination).run()

  expect(
    fs.readFileSync(
      path.join(destination, 'blog', 'contentful-export.json'),
      'utf8'
    )
  ).toBe('{"contentTypes":[]}')
})

test('rejects when the downloaded body is not an archive', async () => {
  mockRelease(Readable.from([Buffer.from('<html>rate limited</html>')]))

  await expect(
    getLatestGitHubRelease('org/repo', path.join(workDir, 'destination')).run()
  ).rejects.toThrow('Unrecognized archive format')
})
