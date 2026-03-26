/** Бесплатный API MyMemory (лимиты на сутки). Для продакшена лучше свой бэкенд или DeepL/Google с ключом. */

export type TranslateLocale = 'ru' | 'en' | 'ar' | 'be'

const MYMEMORY = 'https://api.mymemory.translated.net/get'

const PAIR: Record<TranslateLocale, string> = {
  ru: 'ru',
  en: 'en',
  ar: 'ar',
  be: 'be',
}

async function fetchMyMemory(text: string, from: TranslateLocale, to: TranslateLocale): Promise<string> {
  if (from === to) return text
  const trimmed = text.trim()
  if (!trimmed) return ''
  const chunk = text.length > 4500 ? `${text.slice(0, 4500)}…` : text
  const q = encodeURIComponent(chunk)
  const langpair = `${PAIR[from]}|${PAIR[to]}`
  const res = await fetch(`${MYMEMORY}?q=${q}&langpair=${langpair}`)
  const data = (await res.json()) as {
    responseStatus: number
    responseData?: { translatedText?: string; error?: string }
  }
  if (data.responseStatus === 200 && data.responseData?.translatedText) {
    return String(data.responseData.translatedText)
  }
  throw new Error('TRANSLATE_FAILED')
}

/**
 * Для белорусского MyMemory часто отдаёт тот же английский при паре en|be.
 * Идём через русский: from → ru → be (для from=ru — прямой ru|be).
 */
export async function translateText(text: string, from: TranslateLocale, to: TranslateLocale): Promise<string> {
  if (from === to) return text
  if (!text.trim()) return ''

  if (to === 'be') {
    if (from === 'ru') {
      return fetchMyMemory(text, 'ru', 'be')
    }
    const viaRu = await fetchMyMemory(text, from, 'ru')
    return fetchMyMemory(viaRu, 'ru', 'be')
  }

  return fetchMyMemory(text, from, to)
}
