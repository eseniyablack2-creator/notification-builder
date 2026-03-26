import { MANAGER_FOOTER } from './localeFooters'
import { normalizeTelegramBodyLayout, TELEGRAM_BODY_SEPARATOR } from './ui/telegramBodyLayout'

export type LocaleCode = 'ru' | 'en' | 'ar' | 'be'

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function stripTags(s: string): string {
  return String(s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripAllSeparatorLines(value: string): string {
  const s = (value || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  // Убираем любые строки-разделители из подчёркиваний (чтобы они не появлялись "сверху").
  return s.replace(/(^|\n)\s*_{10,}\s*(?=\n|$)/g, '$1').trim()
}

/** Убирает хвост с разделителем и подписью &lt;b&gt;…&lt;/b&gt; (как в эталонных шаблонах). */
export function stripTelegramSeparatorAndSignature(body: string): string {
  let s = (body || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const sep = TELEGRAM_BODY_SEPARATOR

  // Если тело начинается с разделителя — это не "основной текст", а хвост/футер.
  // В таком случае основной текст считаем пустым (разделитель и футер пересоберём заново).
  if (/^\s*_{10,}\s*/.test(s)) return ''

  // Иногда в импортированных шаблонах разделитель может оказаться в самом начале body.
  // Убираем все ведущие линии подчёркиваний + пустые строки вокруг них.
  s = s.replace(/^(?:\s*_{10,}\s*\n*)+/g, '')

  // Нам нужен только основной текст ДО первого разделителя (хвост подставляем заново по роли).
  const idx = s.indexOf(sep)
  if (idx === -1) return s.trimEnd()
  return s.slice(0, idx).trimEnd()
}

function footerBoldHtml(role: string, locale: LocaleCode): string {
  if (role === 'manager') {
    const text = MANAGER_FOOTER[locale]
    const inner = escapeHtml(text).replace(/\n/g, '<br/>')
    return `<b>${inner}</b>`
  }
  return '<b>[[FooterText]]</b>'
}

/**
 * Подставляет эталонный хвост сообщения Telegram по роли (manager → текст команды, иначе [[FooterText]]).
 * Идемпотентно: старый хвост с разделителем заменяется.
 */
export function applyTelegramFooterForRole(body: string, role: string, locale: LocaleCode): string {
  const main = stripAllSeparatorLines(stripTelegramSeparatorAndSignature(body))
  const footer = footerBoldHtml(role, locale)
  // Между основным текстом и разделителем — без пустой строки (как в примере из чата).
  // Между разделителем и футером — одна пустая строка.
  const combined = main ? `${main}\n${TELEGRAM_BODY_SEPARATOR}\n\n${footer}` : `${TELEGRAM_BODY_SEPARATOR}\n\n${footer}`
  return normalizeTelegramBodyLayout(combined)
}

/** Полное сообщение Telegram: жирный заголовок из topic + основной текст + footer по роли. */
export function composeTelegramMessage(topic: string, body: string, role: string, locale: LocaleCode): string {
  const main = stripAllSeparatorLines(stripTelegramSeparatorAndSignature(body || ''))
  const cleanTopic = stripTags(topic || '')
  const withTitle = cleanTopic ? `<b>${escapeHtml(cleanTopic)}</b>\n\n${main}` : main
  return applyTelegramFooterForRole(withTitle, role, locale)
}

/** Нормализация основного текста + разделитель + подпись по роли (эталон как в notification-templates). */
export function telegramBodyToEtalon(body: string, role: string, locale: LocaleCode): string {
  const main = stripTelegramSeparatorAndSignature(body)
  const normalizedMain = normalizeTelegramBodyLayout(main)
  return applyTelegramFooterForRole(normalizedMain, role, locale)
}

/**
 * Telegram: добавляет «жирный заголовок» в начало сообщения и приводит к эталону (разделитель + подпись по роли).
 * Заголовок всегда вставляется как <b>…</b> отдельным абзацем (после него — пустая строка).
 */
export function telegramMessageToEtalon(body: string, title: string, role: string, locale: LocaleCode): string {
  const cleanTitle = stripTags(title || '')
  const titleBlock = cleanTitle ? `<b>${escapeHtml(cleanTitle)}</b>` : ''
  const withTitle = titleBlock ? `${titleBlock}\n\n${body || ''}` : (body || '')
  return telegramBodyToEtalon(withTitle, role, locale)
}
