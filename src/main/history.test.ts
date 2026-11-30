import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it, vi } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'devopstools-history-'))
vi.mock('./settings', () => ({ CONFIG_DIR: dir }))
vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
const { artifactPath, forgetInstalls, listInstalls, recordInstall } = await import('./history')

afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('install history', () => {
  it('keeps the last 3 installs, newest first, with their files', async () => {
    const bin = join(dir, 'kubectl')
    for (const v of ['v1.0.0', 'v1.1.0', 'v1.2.0', 'v1.3.0']) {
      writeFileSync(bin, `binary ${v}`)
      recordInstall('kubectl', v, 'binary', bin, { target: '/usr/local/bin/kubectl' })
      await new Promise((r) => setTimeout(r, 5))
    }
    const list = listInstalls('kubectl')
    expect(list.map((r) => r.version)).toEqual(['v1.3.0', 'v1.2.0', 'v1.1.0'])
    expect(list[0].target).toBe('/usr/local/bin/kubectl')
    expect(readFileSync(artifactPath(list[2]), 'utf8')).toBe('binary v1.1.0')
  })

  it('replaces a reinstall of the same version and can forget a package', () => {
    const deb = join(dir, 'tool_1.0_amd64.deb')
    writeFileSync(deb, 'deb')
    recordInstall('tool', '1.0', 'deb_based', deb, { packageName: 'tool' })
    recordInstall('tool', '1.0', 'deb_based', deb, { packageName: 'tool' })
    expect(listInstalls('tool')).toHaveLength(1)
    forgetInstalls('tool')
    expect(listInstalls('tool')).toEqual([])
  })

  it('does not throw when the artifact is missing', () => {
    expect(() => recordInstall('x', '1', 'binary', join(dir, 'missing'), {})).not.toThrow()
    expect(listInstalls('x')).toEqual([])
  })
})
