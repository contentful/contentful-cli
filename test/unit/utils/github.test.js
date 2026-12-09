const { EventEmitter } = require('events')
const axios = require('axios')
const Listr = require('listr')
const tar = require('tar')
const { mkdirp } = require('mkdirp')
const { getLatestGitHubRelease } = require('../../../lib/utils/github')

jest.mock('axios')
jest.mock('listr')
jest.mock('tar')
jest.mock('mkdirp')

const tasksOf = () => Listr.mock.calls[0][0]

function fakeTarball(unpacker) {
  const unzipped = { pipe: jest.fn().mockReturnValue(unpacker) }
  return { pipe: jest.fn().mockReturnValue(unzipped), unzipped }
}

beforeEach(() => {
  jest.clearAllMocks()
  getLatestGitHubRelease('owner/repo', '/tmp/dest')
})

test('defines fetch, download and unpack tasks for the repo', () => {
  expect(tasksOf().map(task => task.title)).toEqual([
    'Fetching release information of owner/repo',
    'Downloading latest release of owner/repo',
    'Unpacking latest release of owner/repo'
  ])
})

test('fetches the latest release info and downloads its tarball', async () => {
  const [fetchTask, downloadTask] = tasksOf()
  const ctx = {}
  axios
    .mockResolvedValueOnce({ data: { tarball_url: 'https://tarball' } })
    .mockResolvedValueOnce({ data: 'stream' })

  await fetchTask.task(ctx)
  await downloadTask.task(ctx)

  expect(axios).toHaveBeenNthCalledWith(1, {
    url: 'https://api.github.com/repos/owner/repo/releases/latest'
  })
  expect(axios).toHaveBeenNthCalledWith(2, {
    url: 'https://tarball',
    responseType: 'stream'
  })
  expect(ctx).toEqual({
    latestReleaseInfo: { tarball_url: 'https://tarball' },
    latestReleaseZipLocation: '/tmp/dest/latest-release.tar.gz',
    latestReleaseTarballStream: 'stream'
  })
})

describe('unpack task', () => {
  let unpacker

  beforeEach(() => {
    unpacker = new EventEmitter()
    tar.Unpack.mockImplementation(() => unpacker)
  })

  test('unzips into the destination and resolves on close', async () => {
    const tarball = fakeTarball(unpacker)
    const done = tasksOf()[2].task({ latestReleaseTarballStream: tarball })
    await new Promise(setImmediate)
    unpacker.emit('close')

    await expect(done).resolves.toBeUndefined()
    expect(mkdirp).toHaveBeenCalledWith('/tmp/dest')
    expect(tar.Unpack).toHaveBeenCalledWith({ cwd: '/tmp/dest', strip: 1 })
    expect(tarball.unzipped.pipe).toHaveBeenCalledWith(unpacker)
  })

  test('rejects when unpacking emits an error', async () => {
    const done = tasksOf()[2].task({
      latestReleaseTarballStream: fakeTarball(unpacker)
    })
    await new Promise(setImmediate)
    unpacker.emit('error', new Error('bad archive'))

    await expect(done).rejects.toThrow('bad archive')
  })

  test('rejects when piping throws', async () => {
    const tarball = {
      pipe: jest.fn(() => {
        throw new Error('not a stream')
      })
    }

    await expect(
      tasksOf()[2].task({ latestReleaseTarballStream: tarball })
    ).rejects.toThrow('not a stream')
  })
})
