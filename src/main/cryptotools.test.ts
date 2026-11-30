import { execFileSync } from 'child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { generateSshKey, hashFile, hashText } from './cryptotools'

const hasSshKeygen = (() => {
  try {
    execFileSync('ssh-keygen', ['-?'], { stdio: 'ignore' })
    return true
  } catch (err) {
    return (err as { status?: number }).status !== undefined
  }
})()

describe('hashes', () => {
  it('hashes text', () => {
    const h = hashText('abc')
    expect(h.md5).toBe('900150983cd24fb0d6963f7d28e17f72')
    expect(h.sha256).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('computes HMACs with a key', () => {
    expect(hashText('The quick brown fox jumps over the lazy dog', 'key').sha256).toBe(
      'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8'
    )
  })

  it('hashes files like the text', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'devopstools-hash-'))
    const f = join(dir, 'a.txt')
    writeFileSync(f, 'abc')
    const r = await hashFile(f)
    expect(r.size).toBe(3)
    expect(r.digests).toEqual(hashText('abc'))
    rmSync(dir, { recursive: true })
  })
})

describe('generateSshKey', () => {
  it('formats the public key and fingerprint', () => {
    const k = generateSshKey('me@host')
    expect(k.publicKey).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI[\w+/]+ me@host$/)
    expect(k.fingerprint).toMatch(/^SHA256:[\w+/]{43}$/)
    expect(k.privateKey).toMatch(/^-----BEGIN OPENSSH PRIVATE KEY-----\n/)
  })

  it.runIf(hasSshKeygen)('is accepted by ssh-keygen', () => {
    const k = generateSshKey('me@host')
    const dir = mkdtempSync(join(tmpdir(), 'devopstools-ssh-'))
    const f = join(dir, 'id_ed25519')
    writeFileSync(f, k.privateKey)
    chmodSync(f, 0o600)
    const pub = execFileSync('ssh-keygen', ['-y', '-f', f], { encoding: 'utf8' }).trim()
    const fp = execFileSync('ssh-keygen', ['-l', '-f', f], { encoding: 'utf8' })
    rmSync(dir, { recursive: true })
    expect(pub).toBe(k.publicKey)
    expect(fp).toContain(k.fingerprint)
  })
})
