import { describe, expect, it } from 'vitest'
import YAML from 'yaml'
import { buildSecret, decodeSecrets } from './k8ssecret'

const SECRET = `apiVersion: v1
kind: Secret
metadata:
  name: db
  namespace: prod
type: Opaque
data:
  user: YWRtaW4=
  pass: cMOkc3N3w7ZyZA==
  blob: //79
stringData:
  host: db.internal
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: other`

describe('decodeSecrets', () => {
  it('decodes data and stringData, skipping other kinds', () => {
    const [s] = decodeSecrets(SECRET)
    expect(s).toMatchObject({ name: 'db', namespace: 'prod', type: 'Opaque' })
    const e = Object.fromEntries(s.entries.map((x) => [x.key, x]))
    expect(e.user.text).toBe('admin')
    expect(e.pass.text).toBe('pässwörd')
    expect(e.blob.text).toBeUndefined()
    expect(e.blob.size).toBe(3)
    expect(e.host).toMatchObject({
      text: 'db.internal',
      source: 'stringData',
      base64: 'ZGIuaW50ZXJuYWw='
    })
  })

  it('reads kubectl List JSON', () => {
    const list = JSON.stringify({
      kind: 'List',
      items: [{ kind: 'Secret', metadata: { name: 'a' }, data: { k: 'dg==' } }]
    })
    expect(decodeSecrets(list)[0].entries[0].text).toBe('v')
  })

  it('explains bad input', () => {
    expect(() => decodeSecrets('kind: ConfigMap')).toThrow(/No object with kind: Secret/)
    expect(() => decodeSecrets('kind: Secret\nmetadata: {name: x}\ndata:\n  k: "@@@"')).toThrow(
      /x: data.k is not valid base64/
    )
  })
})

describe('buildSecret', () => {
  it('round-trips through decodeSecrets', () => {
    const yaml = buildSecret({
      name: 'app',
      namespace: 'dev',
      type: 'Opaque',
      entries: [
        { key: 'TOKEN', value: 'секрет' },
        { key: '', value: '' }
      ]
    })
    expect(YAML.parse(yaml).data).toEqual({ TOKEN: '0YHQtdC60YDQtdGC' })
    expect(decodeSecrets(yaml)[0].entries[0].text).toBe('секрет')
  })

  it('validates keys', () => {
    const spec = {
      name: 'a',
      namespace: '',
      type: 'Opaque',
      entries: [{ key: 'bad key', value: 'x' }]
    }
    expect(() => buildSecret(spec)).toThrow(/may only contain/)
    expect(() => buildSecret({ ...spec, name: '' })).toThrow(/Name/)
  })
})
