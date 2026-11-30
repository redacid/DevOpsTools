import { createPublicKey, verify } from 'crypto'

// The release public key, if this build has one (resources/release-signing.pub.pem, made by
// `make signing-key`). Without it updates fall back to GitHub's own asset checksums.
const keys = import.meta.glob('../../resources/release-signing.pub.pem', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>
export const RELEASE_PUBLIC_KEY: string | undefined = Object.values(keys)[0]

/**
 * Checks the Ed25519 signature of a SHA256SUMS file and returns the signed version (from its
 * "# devopstools <version>" line) and its file → sha256 map.
 */
export function verifySums(
  sums: string,
  signatureB64: string,
  publicKeyPem: string
): { version?: string; files: Map<string, string> } {
  const ok = verify(
    null,
    Buffer.from(sums),
    createPublicKey(publicKeyPem),
    Buffer.from(signatureB64.trim(), 'base64')
  )
  if (!ok)
    throw new Error('Release signature is invalid: SHA256SUMS was not signed with the release key')
  const files = new Map<string, string>()
  let version: string | undefined
  for (const line of sums.split('\n')) {
    const v = line.match(/^# devopstools (\S+)$/)
    if (v) version = v[1]
    const m = line.match(/^([0-9a-f]{64})\s+\*?(\S+)$/i)
    if (m) files.set(m[2], m[1].toLowerCase())
  }
  return { version, files }
}
