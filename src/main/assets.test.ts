import { describe, expect, it, vi } from 'vitest'
import type { Task } from '../shared/types'

// No Electron in tests: silence the logger and pin the system to Debian on amd64.
vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
vi.mock('./sysinfo', () => ({
  systemInfo: () => ({ osFamily: 'linux', arch: 'amd64', supportsDeb: true, supportsRpm: false })
}))

const { getFileType, parseLinksFromReleaseNotes, rankAssets, releaseAssets } =
  await import('./assets')

const task = (name: string, asset_type?: string): Task => ({
  name,
  description: '',
  binary_name: name,
  install_type: 'github',
  version_cmd: '--version',
  enabled: true,
  install_version: 'v1.0.0',
  github: { url: '', api_url: '', parse_release_notes: false, asset_type }
})

const asset = (name: string): { name: string; url: string } => ({
  name,
  url: `https://example.com/${name}`
})

describe('rankAssets', () => {
  const assets = [
    'tool_1.0.0_linux_amd64.tar.gz',
    'tool_1.0.0_amd64.deb',
    'tool_1.0.0_x86_64.rpm',
    'tool-linux-amd64',
    'tool_1.0.0_darwin_arm64.tar.gz',
    'tool_1.0.0_windows_amd64.zip',
    'checksums.txt'
  ].map(asset)

  it('keeps assets for this system, native packages first', () => {
    expect(rankAssets(task('tool'), assets).map((a) => a.name)).toEqual([
      'tool_1.0.0_amd64.deb',
      'tool_1.0.0_linux_amd64.tar.gz',
      'tool-linux-amd64'
    ])
  })

  it("prefers the task's saved asset type", () => {
    expect(rankAssets(task('tool', 'binary'), assets)[0].name).toBe('tool-linux-amd64')
  })

  it('only matches files named after the task', () => {
    expect(rankAssets(task('other'), assets)).toEqual([])
  })
})

describe('releaseAssets', () => {
  it('takes sha256 from the GitHub digest', () => {
    const [a] = releaseAssets(task('tool'), {
      tag_name: 'v1',
      assets: [{ name: 'a.deb', browser_download_url: 'https://x/a.deb', digest: 'sha256:ab12' }]
    } as never)
    expect(a).toEqual({ name: 'a.deb', url: 'https://x/a.deb', sha256: 'ab12' })
  })
})

describe('parseLinksFromReleaseNotes', () => {
  it('finds markdown and bare download links once each, named by file', () => {
    const body = `[Debian](https://dl.example.com/v1/tool_amd64.deb)
Also https://dl.example.com/download/tool-linux-amd64 and https://example.com/docs
Again https://dl.example.com/v1/tool_amd64.deb`
    expect(parseLinksFromReleaseNotes(body)).toEqual([
      { name: 'tool_amd64.deb', url: 'https://dl.example.com/v1/tool_amd64.deb' },
      { name: 'tool-linux-amd64', url: 'https://dl.example.com/download/tool-linux-amd64' }
    ])
  })

  // helm publishes binaries only as links in the notes: "- [Linux amd64](https://get.helm.sh/…)"
  it('lets helm release-note links match the install patterns', () => {
    const body = `## Installation and Upgrading

- [Linux amd64](https://get.helm.sh/helm-v4.3.2-linux-amd64.tar.gz) ([checksum](https://get.helm.sh/helm-v4.3.2-linux-amd64.tar.gz.sha256sum) / d1c0)
- [Linux arm64](https://get.helm.sh/helm-v4.3.2-linux-arm64.tar.gz) ([checksum](https://get.helm.sh/helm-v4.3.2-linux-arm64.tar.gz.sha256sum) / 0a1b)
- [macOS amd64](https://get.helm.sh/helm-v4.3.2-darwin-amd64.tar.gz)`
    const t = task('helm')
    t.github!.parse_release_notes = true
    const assets = rankAssets(t, releaseAssets(t, { tag_name: 'v4.3.2', body } as never))
    expect(assets.map((a) => a.name)).toEqual(['helm-v4.3.2-linux-amd64.tar.gz'])
    expect(assets[0].url).toBe('https://get.helm.sh/helm-v4.3.2-linux-amd64.tar.gz')
  })
})

describe('getFileType', () => {
  it.each([
    ['a.deb', 'deb_based'],
    ['a.rpm', 'rpm_based'],
    ['a.tar.gz', 'package'],
    ['a.zip', 'package'],
    ['a-linux-amd64', 'binary']
  ])('%s → %s', (f, t) => expect(getFileType(f)).toBe(t))
})
