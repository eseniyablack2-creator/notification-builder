/** Парсинг legacy index.html при импорте zip — заполнение topic/body/preheader без manualHtml. */

export function extractEmailFieldsFromImportedHtml(html: string): {
  topic: string
  body: string
  preheader: string
} {
  let topic = ''
  let preheader = ''
  const paragraphs: string[] = []

  try {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const preEl = doc.querySelector('.preheader, span.preheader')
    if (preEl) {
      preheader = (preEl.textContent || '')
        .replace(/[\u00a0\u200c]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    }

    const topicEl = doc.querySelector(
      'div[style*="font-size: 24px"], div[style*="font-size:24px"], td div[style*="line-height: 28px"]',
    )
    if (topicEl && !topicEl.closest('a')) {
      topic = (topicEl.textContent || '').replace(/\s+/g, ' ').trim()
    }

    const tds = doc.querySelectorAll('td[style*="padding-bottom"]')
    tds.forEach((td) => {
      const st = (td.getAttribute('style') || '').replace(/\s/g, '')
      if (!/padding-bottom:\s*12px/i.test(st) && !/padding-bottom:12px/i.test(st)) return
      const div = td.querySelector('div[style*="font-size: 16px"], div[style*="font-size:16px"]')
      if (!div) return
      const text = (div.textContent || '').replace(/\s+/g, ' ').trim()
      if (!text) return
      if (text.includes('[[FooterText]]') || text.includes('[[DoNotReplyText]]')) return
      if (/^Teal HR\s*[—–-]/i.test(text) && text.length < 80) return
      paragraphs.push(text)
    })
  } catch {
    return { topic: '', body: '', preheader: '' }
  }

  return {
    topic,
    body: paragraphs.join('\n\n'),
    preheader,
  }
}

export function stripFirstNameFromText(value: string): string {
  return value.replace(/\[\[FirstName\]\],?\s*/g, '').replace(/\[\[FirstName\]\]/g, '')
}

/** Кнопки из таблицы письма (ссылки-плейсхолдеры). */
export function extractButtonsFromImportedHtml(html: string): Array<{ href: string; text: string }> {
  const out: Array<{ href: string; text: string }> = []
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    doc.querySelectorAll('td a[href]').forEach((a) => {
      const href = (a.getAttribute('href') || '').trim()
      if (!href.startsWith('[[')) return
      const text = (a.textContent || '').replace(/\s+/g, ' ').trim()
      if (!text) return
      out.push({ href, text })
    })
  } catch {
    return []
  }
  return out
}
