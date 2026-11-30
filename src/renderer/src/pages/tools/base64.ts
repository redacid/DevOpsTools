export function encode(text: string, urlSafe: boolean): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  // Chunked: String.fromCharCode(...bytes) overflows the call stack on large input.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  const b64 = btoa(bin)
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64
}

/** Accepts standard and URL-safe alphabets, missing padding and embedded whitespace. */
export function decode(input: string): string {
  let s = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error('Input contains characters outside Base64')
  s = s.replace(/=+$/, '')
  if (s.length % 4 === 1) throw new Error('Invalid Base64 length')
  s += '='.repeat((4 - (s.length % 4)) % 4)
  const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error(`Decoded ${bytes.length} bytes are binary, not UTF-8 text`)
  }
}
