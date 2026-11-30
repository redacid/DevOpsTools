import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: { getVersion: () => '0.5.0', isPackaged: true },
  BrowserWindow: { getAllWindows: () => [] }
}))
vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
vi.mock('./installer', () => ({}))
const sys = { supportsDeb: true, supportsRpm: false }
vi.mock('./sysinfo', () => ({ systemInfo: () => sys }))

const { compareVersions, installKind } = await import('./selfupdate')

describe('compareVersions', () => {
  it.each([
    ['0.5.1', '0.5.0', 1],
    ['0.5.0', '0.5.0', 0],
    ['v0.10.0', '0.9.9', 1],
    ['1.0.0-rc.1', '1.0.0', -1],
    ['1.0.0-rc.2', '1.0.0-rc.10', -1],
    ['1.0', '1.0.0', 0],
    ['0.4.9', '0.5.0', -1]
  ])('%s vs %s', (a, b, r) => expect(compareVersions(a, b)).toBe(r))
})

describe('installKind', () => {
  it('detects AppImage, deb and rpm', () => {
    process.env.APPIMAGE = '/home/me/Apps/devopstools.AppImage'
    expect(installKind()).toBe('appimage')
    delete process.env.APPIMAGE
    expect(installKind()).toBe('deb')
    sys.supportsDeb = false
    sys.supportsRpm = true
    expect(installKind()).toBe('rpm')
  })
})
