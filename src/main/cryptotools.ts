import { createHash, createHmac, generateKeyPairSync, randomBytes } from 'crypto'
import { createReadStream } from 'fs'
import { stat } from 'fs/promises'

export const HASHES = ['md5', 'sha1', 'sha256', 'sha384', 'sha512'] as const
export type HashAlg = (typeof HASHES)[number]

/** Hex digests of text (UTF-8); with a key they are HMACs. */
export function hashText(text: string, key?: string): Record<HashAlg, string> {
  return Object.fromEntries(
    HASHES.map((a) => [a, (key ? createHmac(a, key) : createHash(a)).update(text).digest('hex')])
  ) as Record<HashAlg, string>
}

/** Hex digests of a file, read once as a stream. */
export async function hashFile(
  path: string
): Promise<{ size: number; digests: Record<HashAlg, string> }> {
  const { size } = await stat(path)
  const hashes = HASHES.map((a) => createHash(a))
  await new Promise<void>((resolve, reject) => {
    createReadStream(path)
      .on('data', (chunk) => hashes.forEach((h) => h.update(chunk)))
      .on('error', reject)
      .on('end', resolve)
  })
  return {
    size,
    digests: Object.fromEntries(HASHES.map((a, i) => [a, hashes[i].digest('hex')])) as Record<
      HashAlg,
      string
    >
  }
}

// OpenSSH wire format: uint32 length-prefixed strings.
const u32 = (n: number): Buffer => {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
const str = (b: Buffer | string): Buffer => {
  const buf = Buffer.isBuffer(b) ? b : Buffer.from(b)
  return Buffer.concat([u32(buf.length), buf])
}

export interface SshKey {
  publicKey: string
  privateKey: string
  fingerprint: string
}

/**
 * New Ed25519 key pair in OpenSSH formats (as written by ssh-keygen -t ed25519 -N ''). The private
 * key is unencrypted; add a passphrase with ssh-keygen -p -f <file>.
 */
export function generateSshKey(comment: string): SshKey {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const pub = Buffer.from(publicKey.export({ format: 'jwk' }).x!, 'base64url')
  const seed = Buffer.from(privateKey.export({ format: 'jwk' }).d!, 'base64url')
  const blob = Buffer.concat([str('ssh-ed25519'), str(pub)])

  const check = randomBytes(4)
  let priv = Buffer.concat([
    check,
    check,
    str('ssh-ed25519'),
    str(pub),
    str(Buffer.concat([seed, pub])),
    str(comment)
  ])
  const pad = (8 - (priv.length % 8)) % 8
  priv = Buffer.concat([priv, Buffer.from(Array.from({ length: pad }, (_, i) => i + 1))])

  const body = Buffer.concat([
    Buffer.from('openssh-key-v1\0'),
    str('none'),
    str('none'),
    str(''),
    u32(1),
    str(blob),
    str(priv)
  ])
    .toString('base64')
    .replace(/.{70}/g, '$&\n')
    .trim()

  return {
    publicKey: `ssh-ed25519 ${blob.toString('base64')}${comment ? ` ${comment}` : ''}`,
    privateKey: `-----BEGIN OPENSSH PRIVATE KEY-----\n${body}\n-----END OPENSSH PRIVATE KEY-----\n`,
    fingerprint: `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/=+$/, '')}`
  }
}
