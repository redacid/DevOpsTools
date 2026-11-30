import { describe, expect, it } from 'vitest'
import type { Task } from '../../shared/types'
import { hasUpdate, versionCore } from './updates'

const T = { enabled: true, install_type: 'github' } as Task

describe('versionCore', () => {
  it('ignores prefixes', () => {
    expect(versionCore('v1.2.3')).toBe('1.2.3')
    expect(versionCore('jq-1.7.1')).toBe('1.7.1')
  })
})

describe('hasUpdate', () => {
  it('compares installed with latest', () => {
    expect(hasUpdate(T, '0.31.0', 'v0.33.0')).toBe(true)
    expect(hasUpdate(T, 'v0.33.0', '0.33.0')).toBe(false)
  })

  it('ignores status strings, disabled and non-GitHub packages', () => {
    expect(hasUpdate(T, 'Not installed', 'v1.0.0')).toBe(false)
    expect(hasUpdate(T, 'Check error: boom', 'v1.0.0')).toBe(false)
    expect(hasUpdate(T, '1.0.0', '')).toBe(false)
    expect(hasUpdate({ ...T, enabled: false }, '0.1.0', 'v1.0.0')).toBe(false)
    expect(hasUpdate({ ...T, install_type: 'package' }, '0.1.0', 'v1.0.0')).toBe(false)
  })
})
