import { generateKeyPairSync, sign } from 'crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { execFileSync } from 'child_process'
import { describe, expect, it } from 'vitest'
import { verifySums } from './signature'

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const PUB = publicKey.export({ type: 'spki', format: 'pem' }).toString()
const A = 'a'.repeat(64)
const SUMS = `# devopstools 1.0.0\n${A}  devopstools_1.0.0_amd64.deb\n${'b'.repeat(64)}  devopstools_1.0.0_x86_64.AppImage\n`
const sig = (text: string): string => sign(null, Buffer.from(text), privateKey).toString('base64')

describe('verifySums', () => {
  it('accepts a good signature and maps files to sums', () => {
    const { version, files } = verifySums(SUMS, sig(SUMS), PUB)
    expect(version).toBe('1.0.0')
    expect(files.get('devopstools_1.0.0_amd64.deb')).toBe(A)
    expect(files.size).toBe(2)
  })

  it('rejects a tampered list or a foreign key', () => {
    const tampered = SUMS.replace(A, 'c'.repeat(64))
    expect(() => verifySums(tampered, sig(SUMS), PUB)).toThrow(/signature is invalid/)
    const other = generateKeyPairSync('ed25519')
      .publicKey.export({ type: 'spki', format: 'pem' })
      .toString()
    expect(() => verifySums(SUMS, sig(SUMS), other)).toThrow(/signature is invalid/)
  })

  it('verifies what scripts/sign-release.mjs produces', () => {
    const dir = mkdtempSync(join(tmpdir(), 'devopstools-sign-'))
    writeFileSync(join(dir, 'devopstools_9.9.9_amd64.deb'), 'deb')
    writeFileSync(join(dir, 'ignored.txt'), 'x')
    execFileSync('node', ['scripts/sign-release.mjs', dir], {
      env: {
        ...process.env,
        RELEASE_SIGNING_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
      },
      stdio: 'ignore'
    })
    const sums = readFileSync(join(dir, 'SHA256SUMS'), 'utf8')
    const { version, files } = verifySums(
      sums,
      readFileSync(join(dir, 'SHA256SUMS.sig'), 'utf8'),
      PUB
    )
    expect(version).toBe(JSON.parse(readFileSync('package.json', 'utf8')).version)
    expect([...files.keys()]).toEqual(['devopstools_9.9.9_amd64.deb'])
    rmSync(dir, { recursive: true })
  })
})
