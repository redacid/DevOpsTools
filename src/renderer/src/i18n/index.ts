import { uk } from './uk'

export type Language = 'auto' | 'en' | 'uk'

const KEY = 'devopstools:lang'
const DICTS: Record<string, Record<string, string>> = { uk }

export function savedLanguage(): Language {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'en' || v === 'uk') return v
  } catch {
    // storage blocked: follow the system
  }
  return 'auto'
}

/** Read once at load: switching language reloads the window, so module-level t() calls stay right. */
const lang = ((): string => {
  const saved = savedLanguage()
  if (saved !== 'auto') return saved
  return navigator.language.toLowerCase().startsWith('uk') ? 'uk' : 'en'
})()

export const currentLanguage = lang

/** UI text in the current language; the English text is the key and the fallback. */
export function t(text: string): string {
  return DICTS[lang]?.[text] ?? text
}

export function setLanguage(l: Language): void {
  try {
    if (l === 'auto') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, l)
  } catch {
    // can't persist: nothing to reload into
    return
  }
  location.reload()
}
