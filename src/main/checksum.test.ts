import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('./logger', () => ({ logger: { d: vi.fn(), i: vi.fn(), w: vi.fn(), e: vi.fn() } }))
vi.mock('./sysinfo', () => ({ systemInfo: () => ({}), commandExists: () => true }))
const { pickChecksum, resolveChecksum } = await import('./installer')

const A = 'a'.repeat(64)
const B = 'b'.repeat(64)

describe('checksums for package links', () => {
  it('takes a digest as is', async () => {
    expect(await resolveChecksum(A.toUpperCase(), 'x.tar.gz')).toBe(A)
    expect(await resolveChecksum('', 'x')).toBeUndefined()
  })

  it('rejects anything else that is not an https URL', async () => {
    await expect(resolveChecksum('http://example.com/x.sha256', 'x')).rejects.toThrow(/https/)
  })

  it('reads sha256sum files', () => {
    expect(pickChecksum(`${A}`, 'tool.tar.gz')).toBe(A)
    expect(pickChecksum(`${A}  tool.tar.gz\n`, 'tool.tar.gz')).toBe(A)
    expect(
      pickChecksum(
        `${A}  tool-linux-arm64.tar.gz\n${B} *tool-linux-amd64.tar.gz`,
        'tool-linux-amd64.tar.gz'
      )
    ).toBe(B)
    expect(() => pickChecksum(`${A}  one\n${B}  two`, 'three')).toThrow(/No sha256 for three/)
  })
})
