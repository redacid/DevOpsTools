import YAML from 'yaml'

export interface SecretEntry {
  key: string
  /** Decoded UTF-8 text, or undefined when the value is binary */
  text?: string
  base64: string
  size: number
  source: 'data' | 'stringData'
}

export interface DecodedSecret {
  name: string
  namespace?: string
  type: string
  entries: SecretEntry[]
}

const toB64 = (s: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(s)))

function fromB64(b64: string): { bytes: Uint8Array; text?: string } {
  let bytes: Uint8Array
  try {
    bytes = Uint8Array.from(atob(b64.replace(/\s+/g, '')), (c) => c.charCodeAt(0))
  } catch {
    throw new Error('is not valid base64')
  }
  try {
    return { bytes, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  } catch {
    return { bytes }
  }
}

/** Secret objects in YAML or JSON: several documents, a v1 List, or `kubectl get -o yaml` output. */
export function decodeSecrets(text: string): DecodedSecret[] {
  const docs = YAML.parseAllDocuments(text)
  const err = docs.flatMap((d) => d.errors)[0]
  if (err) throw new Error(err.message.split('\n')[0])
  const objects = docs
    .map((d) => d.toJS() as Record<string, unknown> | null)
    .flatMap((o) => (o && Array.isArray(o.items) ? (o.items as Record<string, unknown>[]) : [o]))
    .filter((o): o is Record<string, unknown> => !!o && o.kind === 'Secret')
  if (!objects.length) throw new Error('No object with kind: Secret found')
  return objects.map((o) => {
    const meta = (o.metadata ?? {}) as { name?: string; namespace?: string }
    const name = meta.name ?? '(unnamed)'
    const entries: SecretEntry[] = []
    for (const [key, v] of Object.entries((o.data ?? {}) as Record<string, string>)) {
      try {
        const { bytes, text: t } = fromB64(String(v ?? ''))
        entries.push({ key, text: t, base64: String(v), size: bytes.length, source: 'data' })
      } catch (e) {
        throw new Error(`${name}: data.${key} ${(e as Error).message}`, { cause: e })
      }
    }
    for (const [key, v] of Object.entries((o.stringData ?? {}) as Record<string, string>)) {
      const t = String(v ?? '')
      entries.push({
        key,
        text: t,
        base64: toB64(t),
        size: new TextEncoder().encode(t).length,
        source: 'stringData'
      })
    }
    return { name, namespace: meta.namespace, type: String(o.type ?? 'Opaque'), entries }
  })
}

export interface SecretSpec {
  name: string
  namespace: string
  type: string
  entries: { key: string; value: string }[]
}

const KEY = /^[-._a-zA-Z0-9]+$/

/** Secret manifest with base64 `data`, as `kubectl create secret generic --dry-run=client -o yaml`. */
export function buildSecret(s: SecretSpec): string {
  if (!s.name.trim()) throw new Error('Name is required')
  const data: Record<string, string> = {}
  for (const { key, value } of s.entries) {
    if (!key && !value) continue
    if (!KEY.test(key))
      throw new Error(`Key "${key}" may only contain letters, digits, "-", "_" and "."`)
    if (key in data) throw new Error(`Duplicate key "${key}"`)
    data[key] = toB64(value)
  }
  return YAML.stringify({
    apiVersion: 'v1',
    kind: 'Secret',
    metadata: {
      name: s.name.trim(),
      ...(s.namespace.trim() ? { namespace: s.namespace.trim() } : {})
    },
    type: s.type || 'Opaque',
    data
  })
}
