import { useSyncExternalStore } from 'react'
export { hasUpdate, isRealVersion, versionCore } from '../../shared/versions'

// Number of packages with an update, shown as a badge in the menu. undefined until checked.
let count: number | undefined
const listeners = new Set<() => void>()

export function setUpdateCount(n: number): void {
  if (n === count) return
  count = n
  listeners.forEach((l) => l())
}

export const useUpdateCount = (): number | undefined =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => count
  )
