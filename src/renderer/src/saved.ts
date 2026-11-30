import { useEffect, useState } from 'react'

const PREFIX = 'devopstools:'

/**
 * useState that survives restarts (localStorage, per tool and field). Used for settings-like
 * inputs only: hosts, expressions, options. Pasted content that may hold secrets (bodies,
 * tokens, keys, passwords) is deliberately not saved.
 */
export function useSaved<T>(
  key: string,
  initial: T | (() => T)
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(PREFIX + key)
      if (raw !== null) return JSON.parse(raw) as T
    } catch {
      // unreadable or blocked storage: start from the default
    }
    return typeof initial === 'function' ? (initial as () => T)() : initial
  })
  useEffect(() => {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value))
    } catch {
      // full or blocked storage: the value just won't be remembered
    }
  }, [key, value])
  return [value, setValue]
}

/** Forgets every remembered tool input (Settings). Returns how many were removed. */
export function clearSaved(): number {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith(PREFIX))
  keys.forEach((k) => localStorage.removeItem(k))
  return keys.length
}
