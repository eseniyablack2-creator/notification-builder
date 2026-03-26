/**
 * Пользовательские пресеты кнопок email (localStorage), подмешиваются к встроенным BUTTON_PRESETS.
 */

export type StoredCustomButtonPreset = {
  id: string
  name: string
  href: string
  text: { ru: string; en: string; ar: string; be: string }
}

const STORAGE_KEY = 'notification-builder-custom-button-presets-v1'

function isValidPreset(x: unknown): x is StoredCustomButtonPreset {
  if (!x || typeof x !== 'object') return false
  const o = x as Record<string, unknown>
  if (typeof o.id !== 'string' || !o.id.trim()) return false
  if (typeof o.name !== 'string') return false
  if (typeof o.href !== 'string') return false
  const t = o.text
  if (!t || typeof t !== 'object') return false
  const tm = t as Record<string, unknown>
  return ['ru', 'en', 'ar', 'be'].every((k) => typeof tm[k] === 'string')
}

export function loadCustomButtonPresets(): StoredCustomButtonPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isValidPreset)
  } catch {
    return []
  }
}

export function saveCustomButtonPresets(presets: StoredCustomButtonPreset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets))
  } catch {
    // quota / private mode
  }
}
