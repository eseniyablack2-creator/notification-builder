/**
 * Безопасный превью-рендер текста Telegram (parse_mode HTML): только теги из подмножества Bot API.
 * Используется в превью в приложении, не на сервере платформы.
 */

function escapeHtmlText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'ins', 's', 'strike', 'del', 'code', 'pre', 'br'])

function hrefAllowed(href: string): boolean {
  const h = href.trim()
  if (/^\[\[[A-Za-z0-9_]+\]\]$/.test(h)) return true
  if (/^https?:\/\//i.test(h)) {
    try {
      const u = new URL(h)
      return u.protocol === 'http:' || u.protocol === 'https:'
    } catch {
      return false
    }
  }
  return false
}

function stripAllAttributes(el: Element) {
  while (el.attributes.length > 0) {
    el.removeAttribute(el.attributes[0]!.name)
  }
}

function sanitizeElement(el: Element, doc: Document) {
  const children = Array.from(el.childNodes)
  for (const child of children) {
    if (child.nodeType === Node.TEXT_NODE || child.nodeType === Node.CDATA_SECTION_NODE) continue
    if (child.nodeType !== Node.ELEMENT_NODE) {
      child.parentNode?.removeChild(child)
      continue
    }
    const e = child as Element
    const tag = e.tagName.toLowerCase()
    if (tag === 'br') continue
    if (tag === 'a') {
      const href = e.getAttribute('href') || ''
      if (!hrefAllowed(href)) {
        el.replaceChild(doc.createTextNode(e.textContent || ''), e)
        continue
      }
      const keep = href
      stripAllAttributes(e)
      e.setAttribute('href', keep)
      sanitizeElement(e, doc)
      continue
    }
    if (ALLOWED_TAGS.has(tag)) {
      stripAllAttributes(e)
      sanitizeElement(e, doc)
      continue
    }
    while (e.firstChild) el.insertBefore(e.firstChild, e)
    el.removeChild(e)
  }
}

/**
 * Возвращает HTML-фрагмент для вставки в dangerouslySetInnerHTML (после парсинга и очистки).
 */
export function sanitizeTelegramHtmlForPreview(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (typeof DOMParser === 'undefined') {
    return escapeHtmlText(raw).replace(/\n/g, '<br/>')
  }
  const doc = new DOMParser().parseFromString(`<div class="tg-sanitized-root">${raw}</div>`, 'text/html')
  doc.querySelectorAll('script, style, iframe, object, embed, link, meta, form, input, button, textarea, select').forEach((n) => n.remove())
  const root = doc.querySelector('.tg-sanitized-root')
  if (!root) return escapeHtmlText(raw).replace(/\n/g, '<br/>')
  sanitizeElement(root, doc)
  return root.innerHTML
}
