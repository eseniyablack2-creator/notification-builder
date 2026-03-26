import React, { ChangeEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import JSZip from 'jszip'
import { dataUrlToPngBlob, fetchDefaultLogoDataUrl, fitImageToAspectContainDataUrl } from '../logoPng'
import { TelegramIosPreview } from './TelegramBodyPreview'
import { PushIosPreview } from './PushIosPreview'
import { normalizeTelegramBodyLayout } from './telegramBodyLayout'
import { MultiSelectField } from './MultiSelectField'
import { SelectField } from './SelectField'
import { EditablePresetSelect } from './EditablePresetSelect'
import { UiCheckbox } from './UiCheckbox'
import { translateText } from '../translate'
import { ImageCropModal } from './ImageCropModal'
import { findButtonPreset, inferPresetIdFromHref } from '../buttonPresets'
import { loadCustomButtonPresets, saveCustomButtonPresets, type StoredCustomButtonPreset } from '../customButtonPresetsStorage'
import { MANAGER_FOOTER } from '../localeFooters'
import { composeTelegramMessage, stripTelegramSeparatorAndSignature } from '../telegramRoleFooter'
import { extractButtonsFromImportedHtml, extractEmailFieldsFromImportedHtml } from '../emailHtmlImport'

/** Лимит загрузки изображений логотипа и шапки письма */
const MAX_UPLOAD_IMAGE_BYTES = 3 * 1024 * 1024

type LocaleCode = 'ru' | 'en' | 'ar' | 'be'
type Channel = 'email' | 'push' | 'telegram'
type Status = 'active' | 'archived'
type RoleCode = string

function uiLabelChannel(ch: Channel): string {
  if (ch === 'email') return 'Email'
  if (ch === 'push') return 'Push'
  return 'Telegram'
}

function uiLabelLocale(loc: LocaleCode): string {
  if (loc === 'ru') return 'Ru'
  if (loc === 'en') return 'En'
  if (loc === 'ar') return 'Ar'
  return 'Be'
}

function topicFieldLabel(channel: Channel): string {
  if (channel === 'email') return 'Тема письма (topic/index.txt, без префикса Teal HR в редакторе)'
  if (channel === 'push') return 'Заголовок push (topic/index.txt — строка в баннере уведомления)'
  return 'Тема для topic/index.txt'
}

function topicFieldPlaceholder(channel: Channel): string {
  if (channel === 'email') return 'Тема без «Teal HR - » — при выгрузке префикс допишется, если его нет'
  if (channel === 'push') return 'Короткий заголовок на экране блокировки (файл push/…/topic/index.txt)'
  return 'Например, Teal HR – Пароль был изменён'
}

function topicFieldHelp(channel: Channel): string {
  if (channel === 'email') {
    return ''
  }
  if (channel === 'push') {
    return 'Именно это поле попадает в push/локаль/topic/index.txt и отображается как заголовок в превью push справа.'
  }
  return ''
}

function bodyFieldLabel(channel: Channel): string {
  if (channel === 'email') return 'Текст письма (абзацы)'
  if (channel === 'telegram') return 'Текст сообщения в Telegram'
  return 'Текст push-уведомления'
}

function bodyFieldPlaceholder(channel: Channel): string {
  if (channel === 'email') return 'Основной текст письма — абзацы по порядку'
  if (channel === 'telegram') return 'Текст, ссылки и оформление — как в Telegram'
  return 'Полный текст, который увидит пользователь'
}

type LocaleEntry = {
  topic: string
  telegramTitle?: string
  body: string
  manualHtml: string
}

type ChannelContent = {
  enabled: boolean
  locales: Record<LocaleCode, LocaleEntry>
}

type ButtonTextMap = Record<LocaleCode, string>

type ButtonVariant = 'primary' | 'secondary'

type ButtonModel = {
  id: string
  presetId: string
  text: ButtonTextMap
  href: string
  variant: ButtonVariant
}

type NotificationTemplate = {
  id: string
  name: string
  trigger: string
  role: RoleCode
  status: Status
  selected: boolean
  /** Логотип из импорта zip (email/…/body/logo.png), приоритет ниже чем глобальная подмена */
  logoDataUrl?: string
  emailPreheader: Record<LocaleCode, string>
  footerText: Record<LocaleCode, string>
  doNotReplyText: Record<LocaleCode, string>
  channels: Record<Channel, ChannelContent>
  buttons: ButtonModel[]
  /** Где применять цвета письма: к одному шаблону или ко всем актуальным (глобальная тема) */
  emailThemeScope?: 'current' | 'all'
  /** Локальная палитра при emailThemeScope === 'current' */
  emailThemeOverride?: ThemeSettings
}

type ThemeSettings = {
  primaryBg: string
  primaryText: string
  secondaryBg: string
  secondaryText: string
  pageBg: string
  cardBg: string
  bodyText: string
  mutedText: string
  dividerColor: string
}

const LOCALES: LocaleCode[] = ['ru', 'en', 'ar', 'be']
const CHANNELS: Channel[] = ['email', 'push', 'telegram']
const BASE_ROLES = ['employee', 'manager', 'employee-supervisor', 'supervisor-employee', 'system-developers', 'system-new', 'system']
const DEFAULT_THEME: ThemeSettings = {
  primaryBg: '#009B65',
  primaryText: '#FFFFFF',
  secondaryBg: '#EBF8F3',
  secondaryText: '#009B65',
  pageBg: '#EBF8F3',
  cardBg: '#FFFFFF',
  bodyText: '#14140F',
  mutedText: '#8C8C8C',
  dividerColor: '#C5CED6',
}

const THEME_KEYS: (keyof ThemeSettings)[] = [
  'primaryBg',
  'primaryText',
  'secondaryBg',
  'secondaryText',
  'pageBg',
  'cardBg',
  'bodyText',
  'mutedText',
  'dividerColor',
]

function normalizeThemeOverride(raw: unknown): ThemeSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const partial: Partial<ThemeSettings> = {}
  for (const k of THEME_KEYS) {
    const v = r[k as string]
    if (typeof v === 'string' && v.trim()) partial[k] = v.trim()
  }
  return Object.keys(partial).length ? { ...DEFAULT_THEME, ...partial } : undefined
}

/** Тема для превью и выгрузки email: глобальная или переопределение шаблона */
function resolveEmailTheme(template: NotificationTemplate | null, globalTheme: ThemeSettings): ThemeSettings {
  if (!template || template.emailThemeScope !== 'current') return globalTheme
  if (template.emailThemeOverride) return template.emailThemeOverride
  return globalTheme
}
const DEFAULT_DONOTREPLY: Record<LocaleCode, string> = {
  ru: '[[DoNotReplyText]]',
  en: '[[DoNotReplyText]]',
  ar: '[[DoNotReplyText]]',
  be: '[[DoNotReplyText]]',
}
function createEmptyLocaleEntry(): LocaleEntry {
  return { topic: '', telegramTitle: '', body: '', manualHtml: '' }
}

function createEmptyChannel(): ChannelContent {
  return { enabled: true, locales: { ru: createEmptyLocaleEntry(), en: createEmptyLocaleEntry(), ar: createEmptyLocaleEntry(), be: createEmptyLocaleEntry() } }
}

function randomId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

function createButtonModel(presetId = 'profile', variant: ButtonVariant = 'primary', custom: StoredCustomButtonPreset[] = []): ButtonModel {
  const preset = findButtonPreset(presetId, custom)
  return { id: randomId('btn'), presetId: preset.id, href: preset.href, text: { ...preset.text }, variant }
}

function createTemplate(seed?: Partial<NotificationTemplate>): NotificationTemplate {
  return {
    id: seed?.id ?? randomId('tpl'),
    name: seed?.name ?? 'new-trigger',
    trigger: seed?.trigger ?? 'new-trigger',
    role: seed?.role ?? 'employee',
    status: seed?.status ?? 'active',
    selected: seed?.selected ?? false,
    logoDataUrl: typeof seed?.logoDataUrl === 'string' && seed.logoDataUrl.trim() ? seed.logoDataUrl : undefined,
    emailPreheader: seed?.emailPreheader ?? { ru: '', en: '', ar: '', be: '' },
    footerText: seed?.footerText ?? { ru: '[[FooterText]]', en: '[[FooterText]]', ar: '[[FooterText]]', be: '[[FooterText]]' },
    doNotReplyText: seed?.doNotReplyText ?? { ...DEFAULT_DONOTREPLY, be: '[[DoNotReplyText]]' },
    channels: seed?.channels ?? { email: createEmptyChannel(), push: createEmptyChannel(), telegram: createEmptyChannel() },
    buttons: seed?.buttons ?? [createButtonModel('profile', 'primary', [])],
    emailThemeScope: seed?.emailThemeScope === 'all' ? 'all' : 'current',
    emailThemeOverride: normalizeThemeOverride(seed?.emailThemeOverride),
  }
}

function sanitizeFirstName(value: string): string {
  // Важно: сохраняем переносы строк (для абзацев email и вёрстки Telegram).
  // Убираем только [[FirstName]] и "лишние" пробелы/табуляции.
  return value.replace(/\[\[FirstName\]\],?\s*/g, '').replace(/[ \t]{2,}/g, ' ')
}

function stripHtmlTagsForTelegramTitle(value: string): string {
  return String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function splitTelegramImportedBody(rawBodyHtml: string): { telegramTitle: string; body: string } {
  const normalized = String(rawBodyHtml || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const withoutFooter = stripTelegramSeparatorAndSignature(normalized)
  const s = sanitizeFirstName(withoutFooter).trim()
  if (!s) return { telegramTitle: '', body: '' }

  const m = s.match(/^\s*<b>([\s\S]*?)<\/b>\s*\n{2,}/i)
  if (!m) return { telegramTitle: '', body: normalizeTelegramBodyLayout(s) }

  const title = stripHtmlTagsForTelegramTitle(m[1])
  const rest = s.slice(m[0].length).trimStart()
  return { telegramTitle: title, body: normalizeTelegramBodyLayout(rest) }
}

function ensureTealHrTopicPrefixForExport(value: string): string {
  const s = (value || '').trim()
  if (!s) return ''
  if (/^\s*Teal HR\s*[-—–:]\s*/i.test(s)) return s
  return `Teal HR - ${s}`
}

function normalizeTranslationCasing(source: string, translated: string, locale: LocaleCode): string {
  if (locale === 'ar') return translated
  const src = (source || '').trim()
  const out = (translated || '').trim()
  if (!src || !out) return translated
  const srcHasLower = /[a-zа-яё]/.test(src)
  const outHasLetters = /[A-Za-zА-Яа-яЁё]/.test(out)
  const outAllCaps = outHasLetters && out === out.toUpperCase() && out !== out.toLowerCase()
  if (!srcHasLower || !outAllCaps) return translated
  return out
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ')
}

async function translatePreserveLines(text: string, from: LocaleCode, to: LocaleCode): Promise<string> {
  const lines = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
  const out: string[] = []
  for (const line of lines) {
    if (!line.trim()) {
      out.push('')
      continue
    }
    const tr = await translateText(line, from as any, to as any)
    out.push(normalizeTranslationCasing(line, tr, to))
  }
  return out.join('\n')
}

function stripFirstNameOnly(value: string): string {
  return value.replace(/\[\[FirstName\]\],?\s*/g, '')
}

function typografRu(value: string): string {
  return sanitizeFirstName(value).replace(/"([^"]+)"/g, '«$1»').replace(/\s-\s/g, ' — ')
}

function typografEn(value: string): string {
  return sanitizeFirstName(value).replace(/"([^"]+)"/g, '“$1”')
}

function typografAr(value: string): string {
  return sanitizeFirstName(value).replace(/"([^"]+)"/g, '”$1“')
}

function applyTypograf(locale: LocaleCode, value: string): string {
  if (locale === 'ru') return typografRu(value)
  if (locale === 'en') return typografEn(value)
  if (locale === 'ar') return typografAr(value)
  return sanitizeFirstName(value)
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function nlToBr(value: string): string {
  return escapeHtml(value).replace(/\n/g, '<br/>')
}

function footerByRole(template: NotificationTemplate, locale: LocaleCode): string {
  return template.role === 'manager' ? MANAGER_FOOTER[locale] : '[[FooterText]]'
}

function applyThemeToManualEmailHtml(html: string, theme: ThemeSettings, logoDataUrl: string): string {
  const replacements: Array<[RegExp, string]> = [
    [/#5759ce/gi, theme.primaryBg],
    [/#f2f2fb/gi, theme.secondaryBg],
    [/#ffffff/gi, theme.cardBg === '#FFFFFF' ? '#FFFFFF' : theme.cardBg],
    [/#f0f0ff/gi, theme.pageBg],
    [/#282828/gi, theme.bodyText],
    [/#8c8c8c/gi, theme.mutedText],
    [/#98a2b3/gi, theme.mutedText],
    [/#d9d9d9/gi, theme.dividerColor],
  ]
  let result = stripFirstNameOnly(html)
  result = result.replace(/«Благодарности»/g, 'Благодарности')
  for (const [pattern, value] of replacements) result = result.replace(pattern, value)
  result = result.replace(/\[\[TemplateDirectoryPath\]\]\/logo\.png/gi, logoDataUrl || '[[TemplateDirectoryPath]]/logo.png')
  return result
}

function buildGeneratedEmailHtml(
  template: NotificationTemplate,
  locale: LocaleCode,
  theme: ThemeSettings,
  logoDataUrl: string,
  headerBannerDataUrl: string,
): string {
  const entry = template.channels.email.locales[locale]
  const isRtl = locale === 'ar'
  const align = isRtl ? 'right' : 'left'
  const topic = applyTypograf(locale, entry.topic || 'Введите тему письма')
  const body = applyTypograf(locale, entry.body || 'Добавьте первый абзац письма')
  const footer = footerByRole(template, locale)
  const doNotReply = applyTypograf(locale, template.doNotReplyText[locale] || '[[DoNotReplyText]]')
  const preheader = template.emailPreheader[locale] ? applyTypograf(locale, template.emailPreheader[locale]) : ''
  const paragraphs = body.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean)

  /** Как в шаблонах notification-templates: отдельные «атомы»-таблицы, 280px колонка, отступы и кнопки 36px / 14px */
  const fontFamily = "-apple-system, 'Segoe UI', 'Helvetica Neue', Helvetica, Roboto, Arial, sans-serif"
  const baseText = `font-family:${fontFamily};font-size:16px;line-height:21px;color:${theme.bodyText};`
  const titleText = `font-family:${fontFamily};font-size:24px;line-height:28px;color:${theme.bodyText};`

  const bannerTrim = (headerBannerDataUrl || '').trim()
  const hasBanner = Boolean(bannerTrim)
  const hasLogo = Boolean(logoDataUrl && !hasBanner)
  const hasHeaderImage = hasBanner || hasLogo

  let headerAtoms = ''
  if (hasBanner) {
    headerAtoms += `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td style="padding:0;">`
    headerAtoms += `<img src="${escapeHtml(bannerTrim)}" alt="" border="0" style="display:block;width:100%;max-width:100%;height:auto;border:0;outline:none;text-decoration:none;border-radius:8px;"/>`
    headerAtoms += `</td></tr></table>`
  } else if (hasLogo) {
    headerAtoms += `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td style="padding:0;">`
    headerAtoms += `<img src="${escapeHtml(logoDataUrl)}" alt="" border="0" height="40" style="display:block;border:0;outline:none;text-decoration:none;"/>`
    headerAtoms += `</td></tr></table>`
  }

  const titlePadding = hasHeaderImage ? '32px 0 12px' : '0 0 12px'
  const titleAtom = `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td style="padding:${titlePadding};"><div style="${titleText}text-align:${align};">${escapeHtml(topic)}</div></td></tr></table>`

  const paragraphsHtml = paragraphs
    .map(
      (part) =>
        `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td style="padding-bottom:12px;"><div style="${baseText}text-align:${align};">${nlToBr(part)}</div></td></tr></table>`,
    )
    .join('')

  let buttonHtml = ''
  if (template.buttons.length) {
    buttonHtml += `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td height="12"></td></tr></table>`
    template.buttons.forEach((button, index) => {
      if (index > 0) {
        buttonHtml += `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td height="12"></td></tr></table>`
      }
      const isPrimary = button.variant !== 'secondary'
      const bg = isPrimary ? theme.primaryBg : theme.secondaryBg
      const color = isPrimary ? theme.primaryText : theme.secondaryText
      const href = escapeHtml(button.href || '#')
      const label = escapeHtml(sanitizeFirstName(button.text[locale] || ''))
      buttonHtml += `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td style="padding:0;"><table cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;"><tr><td align="center" valign="middle" height="36" bgcolor="${bg}" style="background-color:${bg};border-radius:8px;height:36px;"><a href="${href}" target="_blank" style="display:block;height:36px;font-family:${fontFamily};color:${color};font-size:14px;line-height:36px;text-decoration:none;white-space:nowrap;text-align:center;">${label}</a></td></tr></table></td></tr></table>`
    })
  }

  const footerLinesHtml = footer
    .split('\n')
    .filter(Boolean)
    .map((line) => `<div style="${baseText}text-align:${align};">${escapeHtml(applyTypograf(locale, line))}</div>`)
    .join('')

  const innerColumn =
    headerAtoms +
    titleAtom +
    paragraphsHtml +
    buttonHtml +
    `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td height="24"></td></tr></table>` +
    `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td height="0" style="padding:24px 0 0;border-top:1px solid ${theme.dividerColor};">&nbsp;</td></tr></table>` +
    `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td style="padding-bottom:0;">${footerLinesHtml}</td></tr></table>` +
    `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td height="48"></td></tr></table>` +
    `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td style="padding-bottom:0;"><div style="font-family:${fontFamily};font-size:12px;line-height:14px;color:${theme.mutedText};text-align:${align};">${escapeHtml(doNotReply)}&nbsp;</div></td></tr></table>`

  const wrappedInner = `<table align="center" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td width="280" valign="top" style="width:280px;">${innerColumn}</td></tr></table>`

  const pageBg = theme.pageBg
  const cardBg = theme.cardBg
  const preheaderHtml = preheader
    ? `<span class="preheader" style="visibility:hidden;opacity:0;color:${pageBg};height:0;width:0;font-size:1px;display:none!important;">${escapeHtml(preheader)}</span>`
    : ''

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN" "http://www.w3.org/TR/html4/loose.dtd">
<html lang="${locale}" ${isRtl ? 'dir="rtl"' : ''}>
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(topic)}</title>
<style type="text/css">html{-webkit-text-size-adjust:none;-ms-text-size-adjust:none;}</style>
<style em="styles">
@media only screen and (max-device-width:320px),only screen and (max-width:320px) {
  .em-narrow-table{width:100%!important;max-width:660px!important;min-width:320px!important;}
}
</style>
</head>
<body style="margin:0;padding:0;background-color:${pageBg};" bgcolor="${pageBg}">
${preheaderHtml}
<table cellpadding="0" cellspacing="0" border="0" width="100%" style="font-size:1px;line-height:normal;background-color:${pageBg};" bgcolor="${pageBg}">
<tr><td align="center" style="padding-top:20px;padding-bottom:20px;background-color:${pageBg};" bgcolor="${pageBg}">
<table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:320px;min-width:320px;width:320px;" class="em-narrow-table">
<tr><td align="center" style="padding:20px;background-color:${cardBg};" bgcolor="${cardBg}">
${wrappedInner}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

function buildEmailHtml(
  template: NotificationTemplate,
  locale: LocaleCode,
  theme: ThemeSettings,
  logoDataUrl: string,
  headerBannerDataUrl = '',
): string {
  const manual = template.channels.email.locales[locale].manualHtml.trim()
  if (manual) return applyThemeToManualEmailHtml(manual, theme, logoDataUrl)
  return buildGeneratedEmailHtml(template, locale, theme, logoDataUrl, headerBannerDataUrl)
}

function buildSimplePreview(template: NotificationTemplate, channel: Exclude<Channel, 'email'>, locale: LocaleCode): { topic: string; body: string } {
  const entry = template.channels[channel].locales[locale]
  const topicPlaceholder =
    channel === 'push'
      ? 'Введите заголовок push (topic/index.txt)'
      : channel === 'telegram'
        ? 'Введите заголовок (тема для topic/index.txt)'
        : 'Введите тему / topic/index.txt'
  const topicForPreview = entry.topic || topicPlaceholder
  return {
    topic: applyTypograf(locale, topicForPreview),
    // Для Telegram не прогоняем типографику: она может ломать HTML теги (<a href="...">) и кавычки в атрибутах.
    body:
      channel === 'telegram'
        ? composeTelegramMessage(
            sanitizeFirstName(topicForPreview),
            sanitizeFirstName(entry.body || 'Введите текст body/index.html'),
            template.role,
            locale,
          )
        : applyTypograf(locale, entry.body || 'Введите текст body/index.html'),
  }
}

function normalizeLocaleEntry(raw: any): LocaleEntry {
  return {
    topic: typeof raw?.topic === 'string' ? raw.topic : '',
    telegramTitle: typeof raw?.telegramTitle === 'string' ? raw.telegramTitle : '',
    body: typeof raw?.body === 'string' ? raw.body : '',
    manualHtml: typeof raw?.manualHtml === 'string' ? raw.manualHtml : '',
  }
}

function normalizeChannelContent(raw: any): ChannelContent {
  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : true,
    locales: {
      ru: normalizeLocaleEntry(raw?.locales?.ru),
      en: normalizeLocaleEntry(raw?.locales?.en),
      ar: normalizeLocaleEntry(raw?.locales?.ar),
      be: normalizeLocaleEntry(raw?.locales?.be),
    },
  }
}

function normalizeButtons(raw: any): ButtonModel[] {
  if (!Array.isArray(raw)) return []
  const custom = loadCustomButtonPresets()
  return raw.map((item: any, index: number) => {
    const preset = findButtonPreset(typeof item?.presetId === 'string' ? item.presetId : 'profile', custom)
    const variant: ButtonVariant =
      item?.variant === 'secondary' ? 'secondary' : item?.variant === 'primary' ? 'primary' : index === 0 ? 'primary' : 'secondary'
    return {
      id: typeof item?.id === 'string' ? item.id : `btn-${index}-${Math.random().toString(36).slice(2, 7)}`,
      presetId: typeof item?.presetId === 'string' ? item.presetId : preset.id,
      href: typeof item?.href === 'string' ? item.href : preset.href,
      text: {
        ru: typeof item?.text?.ru === 'string' ? item.text.ru : preset.text.ru,
        en: typeof item?.text?.en === 'string' ? item.text.en : preset.text.en,
        ar: typeof item?.text?.ar === 'string' ? item.text.ar : preset.text.ar,
        be: typeof item?.text?.be === 'string' ? item.text.be : preset.text.be,
      },
      variant,
    }
  })
}

function normalizeTemplate(raw: any): NotificationTemplate {
  const btnNorm = normalizeButtons(raw?.buttons)
  const logoRaw = raw?.logoDataUrl
  return createTemplate({
    id: typeof raw?.id === 'string' ? raw.id : undefined,
    name: typeof raw?.name === 'string' ? raw.name : undefined,
    trigger: typeof raw?.trigger === 'string' ? raw.trigger : undefined,
    role: typeof raw?.role === 'string' ? raw.role : 'employee',
    status: raw?.status === 'archived' ? 'archived' : 'active',
    selected: Boolean(raw?.selected),
    logoDataUrl: typeof logoRaw === 'string' && logoRaw.trim() ? logoRaw : undefined,
    emailPreheader: { ru: raw?.emailPreheader?.ru ?? '', en: raw?.emailPreheader?.en ?? '', ar: raw?.emailPreheader?.ar ?? '', be: raw?.emailPreheader?.be ?? '' },
    footerText: { ru: raw?.footerText?.ru ?? '[[FooterText]]', en: raw?.footerText?.en ?? '[[FooterText]]', ar: raw?.footerText?.ar ?? '[[FooterText]]', be: raw?.footerText?.be ?? '[[FooterText]]' },
    doNotReplyText: { ru: raw?.doNotReplyText?.ru ?? '[[DoNotReplyText]]', en: raw?.doNotReplyText?.en ?? '[[DoNotReplyText]]', ar: raw?.doNotReplyText?.ar ?? '[[DoNotReplyText]]', be: raw?.doNotReplyText?.be ?? '[[DoNotReplyText]]' },
    channels: { email: normalizeChannelContent(raw?.channels?.email), push: normalizeChannelContent(raw?.channels?.push), telegram: normalizeChannelContent(raw?.channels?.telegram) },
    buttons: btnNorm,
    emailThemeScope: raw?.emailThemeScope === 'current' ? 'current' : raw?.emailThemeScope === 'all' ? 'all' : undefined,
    emailThemeOverride: normalizeThemeOverride(raw?.emailThemeOverride),
  })
}

function templateSearchHaystack(t: NotificationTemplate): string {
  const parts: string[] = [t.name, t.trigger, t.role]
  for (const loc of LOCALES) {
    parts.push(
      t.emailPreheader[loc],
      t.channels.email.locales[loc].topic,
      t.channels.email.locales[loc].body,
      t.channels.push.locales[loc].topic,
      t.channels.push.locales[loc].body,
      t.channels.telegram.locales[loc].topic,
      t.channels.telegram.locales[loc].body,
    )
  }
  return parts.join('\n').toLowerCase()
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** Декодирование текста из zip: сначала UTF-8 (типично для index.html / index.txt). Ранее выбор по «score» между UTF-8 и CP1251 ломал кириллицу в UTF-8. */
function decodeSmart(raw: Uint8Array): string {
  const b0 = raw[0]
  const b1 = raw[1]
  // BOM: UTF-16LE / UTF-16BE
  if (b0 === 0xff && b1 === 0xfe) {
    try {
      return new TextDecoder('utf-16le').decode(raw)
    } catch {
      // ignore
    }
  }
  if (b0 === 0xfe && b1 === 0xff) {
    // TextDecoder('utf-16be') поддерживается не везде; разворачиваем вручную.
    try {
      const swapped = new Uint8Array(raw.length)
      swapped.set(raw)
      for (let i = 0; i + 1 < swapped.length; i += 2) {
        const a = swapped[i]!
        swapped[i] = swapped[i + 1]!
        swapped[i + 1] = a
      }
      return new TextDecoder('utf-16le').decode(swapped)
    } catch {
      // ignore
    }
  }

  // Heuristic: много нулевых байтов → вероятно UTF-16LE без BOM
  let zeroCount = 0
  const sampleN = Math.min(raw.length, 256)
  for (let i = 0; i < sampleN; i++) if (raw[i] === 0) zeroCount++
  if (zeroCount > sampleN * 0.2) {
    try {
      return new TextDecoder('utf-16le').decode(raw)
    } catch {
      // ignore
    }
  }

  // Heuristic: UTF-16LE без BOM и без нулей (кириллица часто имеет старший байт 0x04).
  // Например "Опрос" в UTF-16LE выглядит как 1E 04 3F 04 40 04 3E 04 ...
  if (raw.length >= 8) {
    const pairN = Math.min(Math.floor(raw.length / 2), 128)
    let hi04 = 0
    let hi00 = 0
    for (let i = 0; i < pairN; i++) {
      const hi = raw[i * 2 + 1]!
      if (hi === 0x04) hi04++
      if (hi === 0x00) hi00++
    }
    const ratio = (hi04 + hi00) / pairN
    if (ratio > 0.55) {
      try {
        return new TextDecoder('utf-16le').decode(raw)
      } catch {
        // ignore
      }
    }
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(raw)
  } catch {
    try {
      return new TextDecoder('windows-1251').decode(raw)
    } catch {
      try {
        // Частая кодировка для архивов, собранных в Windows-окружениях.
        return new TextDecoder('ibm866').decode(raw)
      } catch {
        return new TextDecoder('utf-8').decode(raw)
      }
    }
  }
}

async function parseTemplatesZip(file: File): Promise<{ templates: NotificationTemplate[] }> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const result = new Map<string, NotificationTemplate>()

  for (const filePath of Object.keys(zip.files)) {
    const parts = filePath.replace(/\\/g, '/').split('/').filter(Boolean)
    if (parts.length < 5) continue
    const normalized = parts[0] === 'notification-templates' ? parts.slice(1) : parts
    if (normalized.length < 5) continue
    const [folderName, channel, locale, section, fileName] = normalized
    if (!CHANNELS.includes(channel as Channel) || !LOCALES.includes(locale as LocaleCode) || !['body', 'topic'].includes(section)) continue
    if (!result.has(folderName)) {
      result.set(folderName, createTemplate({ id: folderName, name: folderName, trigger: folderName, role: folderName.split('-')[0] || 'employee', buttons: [] }))
    }
    const template = result.get(folderName)!
    const typedChannel = channel as Channel
    const typedLocale = locale as LocaleCode

    if (section === 'topic' && fileName === 'index.txt') {
      template.channels[typedChannel].enabled = true
      const raw = await zip.file(filePath)!.async('uint8array')
      template.channels[typedChannel].locales[typedLocale].topic = sanitizeFirstName(decodeSmart(raw).trim())
    }

    if (section === 'body' && fileName === 'index.html') {
      template.channels[typedChannel].enabled = true
      const raw = await zip.file(filePath)!.async('uint8array')
      const body = decodeSmart(raw)
      if (typedChannel === 'email') {
        const loc = template.channels.email.locales[typedLocale]
        const extracted = extractEmailFieldsFromImportedHtml(body)
        loc.manualHtml = ''
        loc.body = sanitizeFirstName(extracted.body || '')
        if (extracted.preheader.trim()) template.emailPreheader[typedLocale] = sanitizeFirstName(extracted.preheader)
        if (extracted.topic.trim() && !loc.topic.trim()) loc.topic = sanitizeFirstName(extracted.topic)
        if (typedLocale === 'ru') {
          const links = extractButtonsFromImportedHtml(body)
          if (links.length) {
            template.buttons = links.map((link, index) => ({
              id: `btn-${folderName}-${index}-${Math.random().toString(36).slice(2, 8)}`,
              presetId: inferPresetIdFromHref(link.href),
              href: link.href,
              text: { ru: link.text, en: link.text, ar: link.text, be: link.text },
              variant: (index === 0 ? 'primary' : 'secondary') as ButtonVariant,
            }))
          }
        }
      } else if (typedChannel === 'telegram') {
        const split = splitTelegramImportedBody(body)
        template.channels.telegram.locales[typedLocale].telegramTitle = split.telegramTitle
        template.channels.telegram.locales[typedLocale].body = split.body
      } else {
        template.channels[typedChannel].locales[typedLocale].body = sanitizeFirstName(body.trim())
      }
    }

    if (typedChannel === 'email' && section === 'body' && fileName === 'logo.png') {
      const blob = await zip.file(filePath)!.async('blob')
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result || ''))
        reader.readAsDataURL(blob)
      })
      const tpl = result.get(folderName)
      if (tpl) {
        if (typedLocale === 'ru') {
          tpl.logoDataUrl = dataUrl
        } else if (!tpl.logoDataUrl?.trim()) {
          tpl.logoDataUrl = dataUrl
        }
      }
    }
  }

  return { templates: Array.from(result.values()).map(normalizeTemplate) }
}

function fitIframe(frame: HTMLIFrameElement | null) {
  if (!frame) return
  const doc = frame.contentDocument
  if (!doc) return
  const measure = () => {
    const body = doc.body
    const html = doc.documentElement
    const br = body?.getBoundingClientRect?.()
    const h = Math.max(
      body?.scrollHeight ?? 0,
      body?.offsetHeight ?? 0,
      br?.height ?? 0,
      html?.scrollHeight ?? 0,
      html?.offsetHeight ?? 0,
      html?.clientHeight ?? 0,
      1,
    )
    const px = `${Math.ceil(h)}px`
    frame.style.height = px
    frame.style.minHeight = px
    frame.style.maxHeight = 'none'
  }
  measure()
  requestAnimationFrame(measure)
}

/** Абзацы в редакторе: пустые блоки в конце не отбрасываем (иначе «Добавить абзац» ломается). */
function splitParagraphs(value: string): string[] {
  const normalized = (value || '').replace(/\r\n/g, '\n')
  if (!normalized) return ['']
  const parts = normalized.split(/\n{2,}/).map((item) => item.trim())
  if (!parts.length) return ['']
  if (parts.every((p) => !p)) return ['']
  return parts
}

function MediaRemoveButton(props: { 'aria-label': string; onClick: (e: React.MouseEvent) => void; className?: string }) {
  return (
    <button
      type="button"
      className={['logo-header-remove-x', props.className].filter(Boolean).join(' ')}
      aria-label={props['aria-label']}
      onClick={props.onClick}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
      </svg>
    </button>
  )
}

export const App: React.FC = () => {
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const logoInputRef = useRef<HTMLInputElement | null>(null)
  const headerBannerInputRef = useRef<HTMLInputElement | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const telegramBodyRef = useRef<HTMLTextAreaElement | null>(null)
  const sidebarRef = useRef<HTMLElement | null>(null)
  const editorColumnRef = useRef<HTMLDivElement | null>(null)

  const [templates, setTemplates] = useState<NotificationTemplate[]>([])
  const [theme, setTheme] = useState<ThemeSettings>({ ...DEFAULT_THEME })
  /** Дефолтный логотип из public (для превью/выгрузки, если у шаблона нет своего) */
  const [defaultLogoDataUrl, setDefaultLogoDataUrl] = useState<string>('')
  const [emailHeaderBannerDataUrl, setEmailHeaderBannerDataUrl] = useState('')
  const [imageCropUi, setImageCropUi] = useState<{ kind: 'logo' | 'banner'; src: string } | null>(null)
  const imageCropUiRef = useRef(imageCropUi)
  imageCropUiRef.current = imageCropUi
  const [activeId, setActiveId] = useState<string>('')
  const [activeChannel, setActiveChannel] = useState<Channel>('email')
  const [activeLocale, setActiveLocale] = useState<LocaleCode>('ru')
  const [search, setSearch] = useState('')
  const [exportOnlyFilled, setExportOnlyFilled] = useState(true)
  const [exportChannels, setExportChannels] = useState<Record<Channel, boolean>>({ email: true, push: true, telegram: true })
  const [exportLocales, setExportLocales] = useState<Record<LocaleCode, boolean>>({ ru: true, en: true, ar: true, be: true })
  const [draftTemplate, setDraftTemplate] = useState<NotificationTemplate | null>(null)
  const [creatingNew, setCreatingNew] = useState(false)
  const [customRoleInput, setCustomRoleInput] = useState('')
  const [roleOptions, setRoleOptions] = useState<string[]>(BASE_ROLES)
  const [isTranslating, setIsTranslating] = useState(false)
  const [showAddRole, setShowAddRole] = useState(false)
  const [listView, setListView] = useState<'active' | 'archived'>('active')
  const [openMenuId, setOpenMenuId] = useState<string>('')
  const [customButtonPresets, setCustomButtonPresets] = useState<StoredCustomButtonPreset[]>(() => loadCustomButtonPresets())

  const roleSelectOptions = useMemo(() => roleOptions.map((r) => ({ value: r, label: r })), [roleOptions])

  useEffect(() => {
    saveCustomButtonPresets(customButtonPresets)
  }, [customButtonPresets])

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (!target) return
      if (target.closest('.row-menu')) return
      setOpenMenuId('')
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const url = await fetchDefaultLogoDataUrl()
        if (!cancelled && url) setDefaultLogoDataUrl(url)
      } catch {
        // ignore
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase()
    return templates
      .filter((t) => t.status === listView)
      .filter((t) => !q || templateSearchHaystack(t).includes(q))
  }, [templates, listView, search])

  const allVisibleSelected = filteredTemplates.length > 0 && filteredTemplates.every((t) => t.selected)
  const someVisibleSelected = filteredTemplates.some((t) => t.selected)


  useLayoutEffect(() => {
    if (templates.length === 0) {
      setActiveId('')
      setCreatingNew(false)
      setDraftTemplate(createTemplate({ name: 'new-trigger', trigger: 'new-trigger', buttons: [createButtonModel('profile', 'primary', [])] }))
    }
  }, [templates.length])

  useEffect(() => {
    if (templates.length === 0) return
    if (!activeId && filteredTemplates[0]) setActiveId(filteredTemplates[0].id)
  }, [activeId, filteredTemplates, templates.length])

  useLayoutEffect(() => {
    const editor = editorColumnRef.current
    const sidebar = sidebarRef.current
    if (!editor || !sidebar) return
    const sync = () => {
      sidebar.style.height = `${editor.offsetHeight}px`
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(editor)
    return () => {
      ro.disconnect()
    }
  }, [])

  const savedTemplate = useMemo(() => templates.find((item) => item.id === activeId) ?? null, [templates, activeId])
  const savedTemplateRef = useRef(savedTemplate)
  savedTemplateRef.current = savedTemplate
  const activeTemplate = draftTemplate ?? savedTemplate

  const previewLogoSrc = useMemo(() => {
    const fromTemplate = activeTemplate?.logoDataUrl?.trim()
    return fromTemplate || defaultLogoDataUrl || `${import.meta.env.BASE_URL}logo.svg`
  }, [activeTemplate?.logoDataUrl, activeTemplate?.id, defaultLogoDataUrl])

  const effectiveEmailTheme = useMemo(() => resolveEmailTheme(activeTemplate, theme), [activeTemplate, theme])

  /** В блоке редактора: загруженный или импортированный логотип шаблона */
  const hasLogoForLogoField = Boolean(activeTemplate?.logoDataUrl?.trim())

  const insertIntoTelegramBody = (snippet: string) => {
    const el = telegramBodyRef.current
    if (!el || !activeTemplate) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? start
    const prev = activeTemplate.channels.telegram.locales[activeLocale].body || ''
    const next = prev.slice(0, start) + snippet + prev.slice(end)
    updateDraft((t) => ({
      ...t,
      channels: {
        ...t.channels,
        telegram: {
          ...t.channels.telegram,
          locales: { ...t.channels.telegram.locales, [activeLocale]: { ...t.channels.telegram.locales[activeLocale], body: next } },
        },
      },
    }))
    requestAnimationFrame(() => {
      try {
        const pos = start + snippet.length
        el.focus()
        el.setSelectionRange(pos, pos)
      } catch {
        // ignore
      }
    })
  }

  const wrapSelectionInTelegramBody = (before: string, after: string) => {
    const el = telegramBodyRef.current
    if (!el || !activeTemplate) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? start
    const prev = activeTemplate.channels.telegram.locales[activeLocale].body || ''
    const selected = prev.slice(start, end)
    const snippet = `${before}${selected || ''}${after}`
    const next = prev.slice(0, start) + snippet + prev.slice(end)
    updateDraft((t) => ({
      ...t,
      channels: {
        ...t.channels,
        telegram: {
          ...t.channels.telegram,
          locales: { ...t.channels.telegram.locales, [activeLocale]: { ...t.channels.telegram.locales[activeLocale], body: next } },
        },
      },
    }))
    requestAnimationFrame(() => {
      try {
        const selStart = start + before.length
        const selEnd = selStart + (selected || '').length
        el.focus()
        el.setSelectionRange(selStart, selEnd)
      } catch {
        // ignore
      }
    })
  }

  useEffect(() => {
    if (!creatingNew && savedTemplate) {
      setDraftTemplate(normalizeTemplate(JSON.parse(JSON.stringify(savedTemplate))))
    }
    // Важно: сюда не добавляем `savedTemplate` в зависимости.
    // Иначе клик по чекбоксам меняет только `selected`, но триггерит синхронизацию draft-версии и выглядит как "переход/редактирование".
  }, [activeId, creatingNew])

  useEffect(() => {
    if (activeChannel !== 'email') return
    const id = window.setTimeout(() => fitIframe(iframeRef.current), 200)
    return () => window.clearTimeout(id)
  }, [activeTemplate, activeChannel, activeLocale, effectiveEmailTheme, previewLogoSrc, emailHeaderBannerDataUrl])

  const stats = useMemo(() => ({
    active: templates.filter((item) => item.status === 'active').length,
    archived: templates.filter((item) => item.status === 'archived').length,
    selected: templates.filter((item) => item.status === 'active' && item.selected).length,
  }), [templates])

  const updateDraft = useCallback((updater: (template: NotificationTemplate) => NotificationTemplate) => {
    setDraftTemplate((prev) => {
      const saved = savedTemplateRef.current
      let base =
        prev ??
        (saved ? normalizeTemplate(JSON.parse(JSON.stringify(saved))) : null)
      if (!base && templates.length === 0) {
        base = createTemplate({ name: 'new-trigger', trigger: 'new-trigger', buttons: [createButtonModel('profile', 'primary', [])] })
      }
      return base ? normalizeTemplate(updater(base)) : null
    })
  }, [templates.length])

  const handleSaveCustomPreset = useCallback(
    (preset: StoredCustomButtonPreset, mode: 'create' | 'edit') => {
      if (mode === 'create') {
        setCustomButtonPresets((prev) => [...prev, preset])
      } else {
        setCustomButtonPresets((prev) => prev.map((p) => (p.id === preset.id ? preset : p)))
        updateDraft((t) => ({
          ...t,
          buttons: t.buttons.map((b) => (b.presetId === preset.id ? { ...b, href: preset.href, text: { ...preset.text } } : b)),
        }))
      }
    },
    [updateDraft],
  )

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      setCustomButtonPresets((prev) => {
        const next = prev.filter((p) => p.id !== id)
        updateDraft((t) => ({
          ...t,
          buttons: t.buttons.map((b) => {
            if (b.presetId !== id) return b
            const fp = findButtonPreset('profile', next)
            return { ...b, presetId: fp.id, href: fp.href, text: { ...fp.text } }
          }),
        }))
        return next
      })
    },
    [updateDraft],
  )

  const handleEmailThemeColorChange = useCallback(
    (key: keyof ThemeSettings, value: string) => {
      const scope = activeTemplate?.emailThemeScope ?? 'current'
      if (scope === 'current') {
        updateDraft((t) => {
          const base = resolveEmailTheme(t, theme)
          return { ...t, emailThemeScope: 'current', emailThemeOverride: { ...base, [key]: value } }
        })
      } else {
        setTheme((prev) => ({ ...prev, [key]: value }))
      }
    },
    [activeTemplate?.emailThemeScope, theme, updateDraft],
  )

  const handleResetEmailThemeColors = useCallback(() => {
    const scope = activeTemplate?.emailThemeScope ?? 'current'
    if (scope === 'current') {
      updateDraft((t) => ({ ...t, emailThemeOverride: { ...DEFAULT_THEME } }))
    } else {
      setTheme({ ...DEFAULT_THEME })
    }
  }, [activeTemplate?.emailThemeScope, updateDraft])

  const beginCreateTemplate = () => {
    setCreatingNew(true)
    setListView('active')
    setActiveChannel('email')
    setActiveLocale('ru')
    setDraftTemplate(createTemplate({ name: 'new-trigger', trigger: 'new-trigger', buttons: [createButtonModel('profile', 'primary', customButtonPresets)] }))
  }

  const saveCurrent = () => {
    if (!draftTemplate) return
    const payload = normalizeTemplate(draftTemplate)
    setTemplates((prev) => {
      const exists = prev.some((item) => item.id === payload.id)
      // Если выбрано «Ко всем актуальным уведомлениям», то применяем не только тему,
      // но и загруженный логотип ко всем актуальным шаблонам (кроме тех, где включено «только к этому»).
      const applyLogoToAllActive = payload.emailThemeScope === 'all'
      if (!applyLogoToAllActive) return exists ? prev.map((item) => (item.id === payload.id ? payload : item)) : [payload, ...prev]

      const nextLogoDataUrl = payload.logoDataUrl
      // Ожидание в UI: «Ко всем актуальным» применяет логотип ко ВСЕМ актуальным уведомлениям.
      const updatedPrev = prev.map((item) => {
        if (item.status !== 'active') return item
        if (item.id === payload.id) return payload
        return { ...item, logoDataUrl: nextLogoDataUrl }
      })
      return exists ? updatedPrev : [payload, ...updatedPrev]
    })
    setCreatingNew(false)
    setActiveId(payload.id)
    window.alert('Изменения сохранены.')
  }

  const cancelCurrent = () => {
    const resetDraft = () => {
      if (savedTemplate) return normalizeTemplate(JSON.parse(JSON.stringify(savedTemplate)))
      if (templates.length === 0) return createTemplate({ name: 'new-trigger', trigger: 'new-trigger', buttons: [createButtonModel('profile', 'primary', [])] })
      return null
    }
    if (creatingNew) {
      setCreatingNew(false)
      setDraftTemplate(resetDraft())
      return
    }
    setDraftTemplate(resetDraft())
  }

  const replaceParagraphs = (paragraphs: string[]) => {
    const prevEmailBody = editableTemplate?.channels.email.locales[activeLocale].body || ''
    const prevPushBody = editableTemplate?.channels.push.locales[activeLocale].body || ''
    const nextEmailBody = paragraphs.map((item) => sanitizeFirstName(item)).join('\n\n')
    updateDraft((template) => ({
      ...template,
      channels: {
        ...template.channels,
        email: {
          ...template.channels.email,
          locales: {
            ...template.channels.email.locales,
            [activeLocale]: {
              ...template.channels.email.locales[activeLocale],
              body: nextEmailBody,
              manualHtml: '',
            },
          },
        },
        // body для push синхронизируем из абзацев email (если пусто или совпадало с предыдущим email-body).
        push: {
          ...template.channels.push,
          locales: {
            ...template.channels.push.locales,
            [activeLocale]: {
              ...template.channels.push.locales[activeLocale],
              body: !prevPushBody.trim() || prevPushBody.trim() === prevEmailBody.trim() ? nextEmailBody : prevPushBody,
            },
          },
        },
      },
    }))
  }

  const activeParagraphs = activeTemplate ? splitParagraphs(activeTemplate.channels.email.locales[activeLocale].body) : ['']
  const canAddParagraph = Boolean(activeParagraphs[0]?.trim()) && activeParagraphs.length < 15

  const activePreviewHtml = activeTemplate ? buildEmailHtml(activeTemplate, activeLocale, effectiveEmailTheme, previewLogoSrc, emailHeaderBannerDataUrl) : ''
  const activeSimple = activeTemplate && activeChannel !== 'email' ? buildSimplePreview(activeTemplate, activeChannel, activeLocale) : { topic: '', body: '' }
  const hasAnyExportChannel = CHANNELS.some((channel) => exportChannels[channel])

  const exportTemplatesZip = async (scope: 'all-active' | 'selected-active' | 'current') => {
    const source = templates.filter((item) => {
      if (scope === 'current') return item.id === activeId && item.status === 'active'
      if (scope === 'selected-active') return item.status === 'active' && item.selected
      return item.status === 'active'
    })
    if (!source.length) {
      window.alert('Нет уведомлений для выгрузки.')
      return
    }
    const zip = new JSZip()
    const defaultLogo = defaultLogoDataUrl || (await fetchDefaultLogoDataUrl())

    for (const template of source) {
      const logoSrcForExport = template.logoDataUrl || defaultLogo
      const logoBlob = await dataUrlToPngBlob(logoSrcForExport)
      const triggerKey =
        (template.trigger || template.name || 'template').replace(/[/\\:?*"|<>]+/g, '-').replace(/^\.+/, '') || 'template'
      const templateFolder = zip.folder(triggerKey)!
      for (const channel of CHANNELS) {
        if (!exportChannels[channel]) continue
        for (const locale of LOCALES) {
          if (!exportLocales[locale]) continue
          const entry = template.channels[channel].locales[locale]
          const topic = ensureTealHrTopicPrefixForExport(sanitizeFirstName(entry.topic || ''))
          const body =
            channel === 'email'
              ? buildEmailHtml(template, locale, resolveEmailTheme(template, theme), logoSrcForExport, emailHeaderBannerDataUrl)
              : channel === 'telegram'
                ? composeTelegramMessage(entry.topic || '', entry.body || '', template.role, locale)
                : sanitizeFirstName(entry.body || '')
          if (exportOnlyFilled && !topic.trim() && !body.trim()) continue
          const base = templateFolder.folder(channel)!.folder(locale)!
          base.folder('topic')!.file('index.txt', topic)
          base.folder('body')!.file('index.html', body)
          if (channel === 'email' && logoBlob) base.folder('body')!.file('logo.png', logoBlob)
        }
      }
    }

    const filename = 'notification-templates.zip'
    downloadBlob(await zip.generateAsync({ type: 'blob' }), filename)
  }

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const imported = await parseTemplatesZip(file)
      if (!imported.templates.length) {
        window.alert('В выбранном архиве не найдено шаблонов по ожидаемой структуре.')
      } else {
        setTemplates(imported.templates)
        setActiveId(imported.templates[0].id)
        setCreatingNew(false)
        setDraftTemplate(normalizeTemplate(JSON.parse(JSON.stringify(imported.templates[0]))))
      }
    } catch (error) {
      window.alert(`Не удалось импортировать архив: ${String(error)}`)
    } finally {
      event.target.value = ''
    }
  }

  const handleLogoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
      window.alert('Файл больше 3 МБ. Выберите изображение меньшего размера.')
      event.target.value = ''
      return
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result || ''))
        reader.onerror = () => reject(new Error('read'))
        reader.readAsDataURL(file)
      })
      const isSvg =
        file.type === 'image/svg+xml' || /\.svg$/i.test(file.name) || /^data:image\/svg\+xml/i.test(dataUrl)
      if (isSvg) {
        const fitted = await fitImageToAspectContainDataUrl(dataUrl, 8, 3)
        updateDraft((t) => ({ ...t, logoDataUrl: fitted || dataUrl }))
      } else {
        setImageCropUi({ kind: 'logo', src: dataUrl })
      }
    } catch (e) {
      window.alert(`Не удалось загрузить логотип: ${String(e)}`)
    } finally {
      event.target.value = ''
    }
  }

  const handleHeaderBannerUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const okType =
      file.type === 'image/png' || file.type === 'image/jpeg' || /\.(png|jpe?g)$/i.test(file.name)
    if (!okType) {
      window.alert('Нужен файл в формате PNG или JPG.')
      event.target.value = ''
      return
    }
    if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
      window.alert('Файл больше 3 МБ. Выберите изображение меньшего размера.')
      event.target.value = ''
      return
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result || ''))
        reader.onerror = () => reject(new Error('read'))
        reader.readAsDataURL(file)
      })
      setImageCropUi({ kind: 'banner', src: dataUrl })
    } catch (e) {
      window.alert(`Не удалось загрузить изображение: ${String(e)}`)
    } finally {
      event.target.value = ''
    }
  }

  const applyImageCrop = useCallback((dataUrl: string) => {
    const u = imageCropUiRef.current
    if (u?.kind === 'logo') updateDraft((t) => ({ ...t, logoDataUrl: dataUrl }))
    if (u?.kind === 'banner') setEmailHeaderBannerDataUrl(dataUrl)
    setImageCropUi(null)
  }, [updateDraft])

  const editableTemplate = activeTemplate

  const translateAllLocalesAllChannels = async () => {
    if (!editableTemplate) return
    setIsTranslating(true)
    try {
      const from = activeLocale
      const targets = LOCALES.filter((l) => l !== from)
      const src = editableTemplate

      for (const to of targets) {
        // email
        const nextEmailPreheader = await translatePreserveLines(src.emailPreheader[from] || '', from, to)
        const nextEmailTopic = await translatePreserveLines(src.channels.email.locales[from].topic || '', from, to)
        const nextEmailBody = await translatePreserveLines(src.channels.email.locales[from].body || '', from, to)

        // push
        const nextPushTopic = await translatePreserveLines(src.channels.push.locales[from].topic || '', from, to)
        const nextPushBody = await translatePreserveLines(src.channels.push.locales[from].body || '', from, to)

        // telegram
        const nextTgTopic = await translatePreserveLines(src.channels.telegram.locales[from].topic || '', from, to)
        const nextTgTitleRaw = await translatePreserveLines(src.channels.telegram.locales[from].telegramTitle || '', from, to)
        const nextTgBodyRaw = await translatePreserveLines(src.channels.telegram.locales[from].body || '', from, to)
        const nextTgTitle = sanitizeFirstName(nextTgTitleRaw)
        const nextTgBody = normalizeTelegramBodyLayout(stripTelegramSeparatorAndSignature(nextTgBodyRaw))

        updateDraft((t) => ({
          ...t,
          emailPreheader: { ...t.emailPreheader, [to]: nextEmailPreheader },
          channels: {
            ...t.channels,
            email: {
              ...t.channels.email,
              locales: {
                ...t.channels.email.locales,
                [to]: { ...t.channels.email.locales[to], topic: nextEmailTopic, body: nextEmailBody, manualHtml: '' },
              },
            },
            push: {
              ...t.channels.push,
              locales: {
                ...t.channels.push.locales,
                [to]: { ...t.channels.push.locales[to], topic: nextPushTopic, body: nextPushBody },
              },
            },
            telegram: {
              ...t.channels.telegram,
              locales: {
                ...t.channels.telegram.locales,
                [to]: { ...t.channels.telegram.locales[to], topic: nextTgTopic, telegramTitle: nextTgTitle, body: nextTgBody },
              },
            },
          },
          buttons: t.buttons.map((b) => ({
            ...b,
            text: { ...b.text, [to]: b.text[to] ? b.text[to] : '' },
          })),
        }))
      }
    } catch {
      /* перевод через внешний API не выполнен — без сообщения пользователю */
    } finally {
      setIsTranslating(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="title-wrap">
          <h1>Конструктор уведомлений</h1>
        </div>
        <div className="top-actions">
          <button className="ghost-btn" onClick={() => importInputRef.current?.click()}>Импортировать zip-архив</button>
          <button className="primary-btn" onClick={beginCreateTemplate}>Создать новое уведомление</button>
          <input ref={importInputRef} type="file" accept=".zip" className="visually-hidden" onChange={handleImport} />
          <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" className="visually-hidden" onChange={handleLogoUpload} />
          <input
            ref={headerBannerInputRef}
            type="file"
            accept="image/png,image/jpeg,.png,.jpg,.jpeg"
            className="visually-hidden"
            onChange={handleHeaderBannerUpload}
          />
        </div>
      </header>

      <ImageCropModal
        imageSrc={imageCropUi?.src ?? null}
        open={Boolean(imageCropUi)}
        onClose={() => setImageCropUi(null)}
        onApply={applyImageCrop}
        aspect={imageCropUi?.kind === 'banner' ? 16 / 9 : 8 / 3}
        title={imageCropUi?.kind === 'banner' ? 'Кадрирование изображения шапки' : 'Кадрирование логотипа'}
        hint={
          imageCropUi?.kind === 'banner'
            ? 'Соотношение сторон 16:9. Перетаскивайте и масштабируйте изображение в рамке.'
            : 'Перетаскивайте изображение внутри области кадрирования и используйте масштаб для выбора нужной части.'
        }
        restrictPosition={false}
        objectFit="contain"
      />

      <div className="main-workspace">
      <div className="layout">
        <aside ref={sidebarRef} className="panel sidebar">
          <div className="panel-header">
            <h2>Список уведомлений</h2>
            <div className="kpi-row compact-kpi">
              <div className="kpi"><strong>{stats.active}</strong><span>Актуальные</span></div>
              <div className="kpi"><strong>{stats.archived}</strong><span>Архив</span></div>
            </div>
          </div>
          <div className="panel-body sidebar-panel-body">
            <div className="sidebar-top-actions">
              <button className="ghost-btn wide" disabled={stats.selected === 0} onClick={() => exportTemplatesZip('selected-active')}>
                Выгрузить выбранные
              </button>
              <div className="sidebar-selectall-row" style={{ marginTop: 10 }}>
                <UiCheckbox
                  className="checkbox-row"
                  checked={allVisibleSelected}
                  indeterminate={someVisibleSelected && !allVisibleSelected}
                  onChange={(e) => {
                    const checked = e.target.checked
                    const ids = new Set(filteredTemplates.map((t) => t.id))
                    setTemplates((prev) => prev.map((t) => (ids.has(t.id) ? { ...t, selected: checked } : t)))
                  }}
                >
                  Выбрать все в текущем списке
                </UiCheckbox>
              </div>
              <div className="segmented segmented--two" style={{ marginTop: 10 }}>
                <button type="button" className={`segmented-btn${listView === 'active' ? ' active' : ''}`} onClick={() => setListView('active')}>
                  Актуальные
                </button>
                <button type="button" className={`segmented-btn${listView === 'archived' ? ' active' : ''}`} onClick={() => setListView('archived')}>
                  Архив
                </button>
              </div>
            </div>
            <input className="search" placeholder="Поиск по названию, триггеру или тексту" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="sidebar-items-scroll">
            {templates.length === 0 ? (
              <div className="sidebar-empty">Пока не добавлено ни одного уведомления</div>
            ) : (
            filteredTemplates.map((template) => (
              <div key={template.id} className={`list-item ${activeId === template.id && !creatingNew ? 'active' : ''}`}>
                <div className="list-head">
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <UiCheckbox
                      checked={template.selected}
                      onChange={(e) =>
                        setTemplates((prev) =>
                          prev.map((item) =>
                            item.id === template.id ? { ...item, selected: e.target.checked } : item
                          )
                        )
                      }
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => { setCreatingNew(false); setActiveId(template.id) }}>
                    <div className="list-name">{template.name}</div>
                    <div className="list-topic-line">
                      {template.channels.email.locales.ru.topic.trim() ||
                        template.channels.email.locales.en.topic.trim() ||
                        template.channels.email.locales.be.topic.trim() ||
                        template.channels.email.locales.ar.topic.trim() ||
                        '—'}
                    </div>
                  </div>
                  <div className="row-menu">
                    <button
                      type="button"
                      className="kebab-btn"
                      aria-label="Меню"
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpenMenuId((prev) => (prev === template.id ? '' : template.id))
                      }}
                    >
                      ⋮
                    </button>
                    {openMenuId === template.id && (
                      <div className="kebab-menu" role="menu">
                        <button
                          type="button"
                          role="menuitem"
                          className="kebab-item"
                          onClick={() => {
                            setOpenMenuId('')
                            setTemplates((prev) => prev.map((item) => item.id === template.id ? { ...item, status: item.status === 'active' ? 'archived' : 'active' } : item))
                          }}
                        >
                          {template.status === 'active' ? 'В архив' : 'Вернуть'}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="kebab-item kebab-item--danger"
                          onClick={() => {
                            setOpenMenuId('')
                            const ok = window.confirm('Удалить это уведомление?')
                            if (!ok) return
                            setTemplates((prev) => prev.filter((item) => item.id !== template.id))
                            setActiveId((id) => (id === template.id ? '' : id))
                            setDraftTemplate((d) => (d?.id === template.id ? null : d))
                            setCreatingNew(false)
                          }}
                        >
                          Удалить
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
            )}
            </div>
            {listView === 'active' && templates.length > 0 && (
              <div className="sidebar-footer-actions">
                <button
                  type="button"
                  className="sidebar-archive-selected-btn"
                  disabled={stats.selected === 0}
                  onClick={() => {
                    const ok = window.confirm('Переместить выбранные актуальные уведомления в архив?')
                    if (!ok) return
                    setTemplates((prev) =>
                      prev.map((t) =>
                        t.status === 'active' && t.selected ? { ...t, status: 'archived' as const, selected: false } : t
                      )
                    )
                  }}
                >
                  Переместить выбранные в архив
                </button>
                <button
                  type="button"
                  className="danger-btn danger-btn--block"
                  disabled={stats.selected === 0}
                  onClick={() => {
                    const ok = window.confirm('Удалить выбранные уведомления?')
                    if (!ok) return
                    setTemplates((prev) => prev.filter((t) => !(t.status === 'active' && t.selected)))
                  }}
                >
                  Удалить выбранные
                </button>
              </div>
            )}
          </div>
        </aside>

        <div ref={editorColumnRef} className="editor-column">
        <main className="panel editor-panel">
          <div className="panel-header">
            <h3>{creatingNew || templates.length === 0 ? 'Новое уведомление' : 'Редактирование уведомления'}</h3>
            <p>Изменения влияют только на превью, пока вы не нажмёте «Сохранить»</p>
          </div>
          <div className="panel-body">
            {editableTemplate ? (
              <>
                <div className="section emphasis">
                  <div className="field-grid">
                    <div className="field"><label>Название уведомления / имя папки</label><input value={editableTemplate.trigger} onChange={(e) => updateDraft((t) => ({ ...t, trigger: e.target.value, name: e.target.value }))} /></div>
                    <div className="field">
                      <label>Роль</label>
                      <SelectField
                        value={editableTemplate.role}
                        onChange={(value) => {
                          const nextRole = String(value)
                          updateDraft((t) => ({ ...t, role: nextRole }))
                        }}
                        options={roleSelectOptions}
                      />
                    </div>
                  </div>
                  {(activeChannel === 'email' || activeChannel === 'telegram') && (
                    <div className="field emphasis-footer-readonly" style={{ marginTop: 14 }}>
                      <label>Подпись внизу сообщения (роль)</label>
                      <div className="readonly-box">
                        {editableTemplate.role === 'manager' ? MANAGER_FOOTER[activeLocale] : '[[FooterText]]'}
                      </div>
                    </div>
                  )}
                  {!showAddRole ? (
                    <div className="button-row emphasis-add-role-row">
                      <button type="button" className="emphasis-add-role-btn" onClick={() => { setShowAddRole(true); setCustomRoleInput('') }}>
                        + добавить роль
                      </button>
                    </div>
                  ) : (
                    <div className="field" style={{ marginTop: 10 }}>
                      <label>Новая роль (role code)</label>
                      <div className="button-row button-row--add-role">
                        <input
                          className="add-role-input"
                          placeholder="Новая роль (role code)"
                          value={customRoleInput}
                          onChange={(e) => setCustomRoleInput(e.target.value)}
                        />
                        <button
                          type="button"
                          className="ghost-btn"
                          disabled={!customRoleInput.trim()}
                          onClick={() => {
                            const value = customRoleInput.trim()
                            if (!value) return
                            if (!roleOptions.includes(value)) setRoleOptions((prev) => [...prev, value])
                            setCustomRoleInput('')
                            updateDraft((t) => ({ ...t, role: value }))
                            setShowAddRole(false)
                          }}
                        >
                          Добавить
                        </button>
                        <button type="button" className="ghost-btn ghost-btn--plain" onClick={() => { setShowAddRole(false); setCustomRoleInput('') }}>
                          Отмена
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="section section-stack">
                  <div className="section-header-with-action section-header-with-action--before-channel-bar">
                    <h4>1. Текущий канал и локаль</h4>
                    <button type="button" className="ghost-btn" onClick={() => void translateAllLocalesAllChannels()} disabled={isTranslating || !draftTemplate}>
                      {isTranslating ? 'Перевод…' : 'Перевести на другие языки'}
                    </button>
                  </div>
                  <div className="channel-locale-strip">
                    <div className="channel-locale-group">
                      <div className="channel-locale-chips">
                        {CHANNELS.map((channel) => (
                          <button key={channel} type="button" className={`chip ${activeChannel === channel ? 'active' : ''}`} onClick={() => setActiveChannel(channel)}>
                            {channel}
                          </button>
                        ))}
                      </div>
                      <span className="channel-locale-label">Канал</span>
                    </div>
                    <div className="channel-locale-group">
                      <div className="channel-locale-chips">
                        {LOCALES.map((locale) => (
                          <button key={locale} type="button" className={`chip ${activeLocale === locale ? 'active' : ''}`} onClick={() => setActiveLocale(locale)}>
                            {locale}
                          </button>
                        ))}
                      </div>
                      <span className="channel-locale-label">Локаль</span>
                    </div>
                  </div>
                  {activeChannel === 'email' && (
                    <div className="field">
                      {/* Попадает в письмо как скрытый preheader в buildGeneratedEmailHtml — строка в списке писем / уведомлении */}
                      <label>Текст превью во входящих (до открытия письма)</label>
                      <input
                        placeholder="Строка под темой в списке писем — на телефоне и в почте"
                        value={editableTemplate.emailPreheader[activeLocale]}
                        onChange={(e) => updateDraft((t) => ({ ...t, emailPreheader: { ...t.emailPreheader, [activeLocale]: sanitizeFirstName(e.target.value) } }))}
                      />
                    </div>
                  )}
                  <div className="field">
                    <label>{topicFieldLabel(activeChannel)}</label>
                    <textarea
                      className={
                        activeChannel === 'email'
                          ? undefined
                          : activeChannel === 'telegram'
                            ? 'topic-textarea--two-lines'
                            : 'topic-textarea--compact'
                      }
                      value={editableTemplate.channels[activeChannel].locales[activeLocale].topic}
                      placeholder={topicFieldPlaceholder(activeChannel)}
                      onChange={(e) => {
                        const next = sanitizeFirstName(e.target.value)
                        if (activeChannel !== 'email') {
                          updateDraft((t) => ({
                            ...t,
                            channels: {
                              ...t.channels,
                              [activeChannel]: {
                                ...t.channels[activeChannel],
                                locales: { ...t.channels[activeChannel].locales, [activeLocale]: { ...t.channels[activeChannel].locales[activeLocale], topic: next } },
                              },
                            },
                          }))
                          return
                        }

                        const prevEmailTopic = editableTemplate.channels.email.locales[activeLocale].topic || ''
                        const prevPushTopic = editableTemplate.channels.push.locales[activeLocale].topic || ''
                        const prevTgTopic = editableTemplate.channels.telegram.locales[activeLocale].topic || ''
                        const prevPreheader = editableTemplate.emailPreheader[activeLocale] || ''

                        updateDraft((t) => {
                          const canSync = (val: string) => !val.trim() || val.trim() === prevEmailTopic.trim()
                          const nextPushTopic = canSync(prevPushTopic) ? next : prevPushTopic
                          const nextTgTopic = canSync(prevTgTopic) ? next : prevTgTopic
                          const nextPreheader = prevPreheader.trim() ? prevPreheader : next
                          return {
                            ...t,
                            emailPreheader: { ...t.emailPreheader, [activeLocale]: nextPreheader },
                            channels: {
                              ...t.channels,
                              email: { ...t.channels.email, locales: { ...t.channels.email.locales, [activeLocale]: { ...t.channels.email.locales[activeLocale], topic: next } } },
                              push: { ...t.channels.push, locales: { ...t.channels.push.locales, [activeLocale]: { ...t.channels.push.locales[activeLocale], topic: nextPushTopic } } },
                              telegram: { ...t.channels.telegram, locales: { ...t.channels.telegram.locales, [activeLocale]: { ...t.channels.telegram.locales[activeLocale], topic: nextTgTopic } } },
                            },
                          }
                        })
                      }}
                    />
                    {topicFieldHelp(activeChannel) ? (
                      <p className="help topic-field-help">{topicFieldHelp(activeChannel)}</p>
                    ) : null}
                  </div>

                  {activeChannel === 'email' ? (
                    <>
                      <div className="field">
                        <label>{bodyFieldLabel('email')}</label>
                        <div className="paragraph-stack">
                          {activeParagraphs.map((paragraph, index) => (
                            <div key={`${activeLocale}-p-${index}`} className="paragraph-card">
                              <div className="paragraph-head"><span>Абзац {index + 1}</span><button type="button" className="mini-btn" onClick={() => replaceParagraphs(activeParagraphs.filter((_, idx) => idx !== index).length ? activeParagraphs.filter((_, idx) => idx !== index) : [''])}>Удалить</button></div>
                              <textarea
                                value={paragraph}
                                placeholder="Текст абзаца в теле письма"
                                onChange={(e) => {
                                  const normalized = e.target.value.replace(/\n{2,}/g, '\n')
                                  const next = [...activeParagraphs]
                                  next[index] = normalized
                                  replaceParagraphs(next)
                                }}
                              />
                              {index === activeParagraphs.length - 1 ? (
                                <div className="button-row paragraph-add-row">
                                  <button
                                    type="button"
                                    className="ghost-btn"
                                    disabled={!canAddParagraph}
                                    onClick={() => {
                                      if (!canAddParagraph) return
                                      replaceParagraphs([...activeParagraphs, ''])
                                    }}
                                  >
                                    Добавить абзац
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : activeChannel === 'telegram' ? (
                    <div className="field">
                      <label>{bodyFieldLabel('telegram')}</label>
                      <div className="telegram-body-wrap">
                        <button
                          type="button"
                          className="ghost-btn telegram-body-insert-link"
                          onClick={() => {
                            const href = window.prompt('Ссылка (URL или плейсхолдер)', '[[SelfProfilePageUrl]]')?.trim()
                            if (!href) return
                            const text = window.prompt('Текст ссылки (что будет кликабельным)', 'личном профиле')?.trim()
                            if (!text) return
                            insertIntoTelegramBody(`<a href="${href}">${text}</a>`)
                          }}
                        >
                          Вставить ссылку
                        </button>
                        <textarea
                          ref={telegramBodyRef}
                          className="telegram-body-input"
                          value={editableTemplate.channels.telegram.locales[activeLocale].body}
                          placeholder={bodyFieldPlaceholder('telegram')}
                          onChange={(e) =>
                            updateDraft((t) => ({
                              ...t,
                              channels: {
                                ...t.channels,
                                telegram: { ...t.channels.telegram, locales: { ...t.channels.telegram.locales, [activeLocale]: { ...t.channels.telegram.locales[activeLocale], body: e.target.value } } },
                              },
                            }))
                          }
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="field">
                      <label>{bodyFieldLabel(activeChannel)}</label>
                      <textarea
                        placeholder={bodyFieldPlaceholder(activeChannel)}
                        value={editableTemplate.channels[activeChannel].locales[activeLocale].body}
                        onChange={(e) =>
                          updateDraft((t) => ({
                            ...t,
                            channels: {
                              ...t.channels,
                              [activeChannel]: {
                                ...t.channels[activeChannel],
                                locales: { ...t.channels[activeChannel].locales, [activeLocale]: { ...t.channels[activeChannel].locales[activeLocale], body: sanitizeFirstName(e.target.value) } },
                              },
                            },
                          }))
                        }
                      />
                    </div>
                  )}
                </div>

                {activeChannel === 'email' && (
                  <div className="section">
                    <h4>2. Кнопки для email</h4>
                    <p className="help">Preset подставляет и ссылку, и тексты кнопки, после чего их можно изменить вручную. Свои пресеты сохраняются в этом браузере — создавайте и редактируйте их в списке «Preset».</p>
                    {editableTemplate.buttons.map((button, index) => (
                      <div key={button.id} className="button-card">
                        <div className="field-grid three-up">
                          <div className="field">
                            <label>Preset</label>
                            <EditablePresetSelect
                              value={button.presetId}
                              customPresets={customButtonPresets}
                              randomId={() => randomId('p')}
                              onApplyPreset={(preset) => {
                                updateDraft((t) => ({
                                  ...t,
                                  buttons: t.buttons.map((item) =>
                                    item.id === button.id
                                      ? { ...item, presetId: preset.id, href: preset.href, text: { ...preset.text }, variant: item.variant }
                                      : item
                                  ),
                                }))
                              }}
                              onSaveCustomPreset={handleSaveCustomPreset}
                              onDeleteCustomPreset={handleDeleteCustomPreset}
                            />
                          </div>
                          <div className="field"><label>Ссылка</label><input value={button.href} onChange={(e) => updateDraft((t) => ({ ...t, buttons: t.buttons.map((item) => item.id === button.id ? { ...item, href: e.target.value } : item) }))} /></div>
                          <div className="field">
                            <label>Тип кнопки</label>
                            <SelectField
                              listCompact
                              value={button.variant}
                              onChange={(value) =>
                                updateDraft((t) => ({
                                  ...t,
                                  buttons: t.buttons.map((item) =>
                                    item.id === button.id ? { ...item, variant: value as ButtonVariant } : item
                                  ),
                                }))
                              }
                              options={[
                                { value: 'primary', label: 'Primary' },
                                { value: 'secondary', label: 'Secondary' },
                              ]}
                            />
                          </div>
                        </div>
                        <div className="field-grid three-up" style={{ marginTop: 10 }}>
                          {LOCALES.map((locale) => (
                            <div key={locale} className="field">
                              <label>Текст {locale}</label>
                              <input
                                className="button-locale-text-input"
                                value={button.text[locale]}
                                placeholder="Введите текст кнопки"
                                onChange={(e) =>
                                  updateDraft((t) => ({
                                    ...t,
                                    buttons: t.buttons.map((item) =>
                                      item.id === button.id ? { ...item, text: { ...item.text, [locale]: e.target.value } } : item
                                    ),
                                  }))
                                }
                              />
                            </div>
                          ))}
                        </div>
                        <div style={{ marginTop: 10 }}><button className="danger-btn" onClick={() => updateDraft((t) => ({ ...t, buttons: t.buttons.filter((item) => item.id !== button.id) }))}>Удалить кнопку</button></div>
                      </div>
                    ))}
                    <div className="button-row button-row--after-cards" style={{ marginTop: editableTemplate.buttons.length ? 14 : 0 }}>
                      <button
                        className="ghost-btn"
                        onClick={() =>
                          updateDraft((t) => ({
                            ...t,
                            buttons: [...t.buttons, createButtonModel('profile', t.buttons.length ? 'secondary' : 'primary', customButtonPresets)],
                          }))
                        }
                      >
                        Добавить кнопку
                      </button>
                    </div>
                  </div>
                )}

                {activeChannel === 'email' && (
                  <div className="section section--global-appearance">
                    <h4>3. Глобальные настройки</h4>
                    <div className="field-grid theme-grid appearance-theme-grid">
                      <div className="field">
                        <label>Primary button background</label>
                        <div className="color-control">
                          <input
                            type="color"
                            value={effectiveEmailTheme.primaryBg}
                            onChange={(e) => handleEmailThemeColorChange('primaryBg', e.target.value)}
                          />
                          <input
                            value={effectiveEmailTheme.primaryBg}
                            onChange={(e) => handleEmailThemeColorChange('primaryBg', e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="field">
                        <label>Primary button text</label>
                        <div className="color-control">
                          <input
                            type="color"
                            value={effectiveEmailTheme.primaryText}
                            onChange={(e) => handleEmailThemeColorChange('primaryText', e.target.value)}
                          />
                          <input
                            value={effectiveEmailTheme.primaryText}
                            onChange={(e) => handleEmailThemeColorChange('primaryText', e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="field">
                        <label>Secondary button background</label>
                        <div className="color-control">
                          <input
                            type="color"
                            value={effectiveEmailTheme.secondaryBg}
                            onChange={(e) => handleEmailThemeColorChange('secondaryBg', e.target.value)}
                          />
                          <input
                            value={effectiveEmailTheme.secondaryBg}
                            onChange={(e) => handleEmailThemeColorChange('secondaryBg', e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="field">
                        <label>Secondary button text</label>
                        <div className="color-control">
                          <input
                            type="color"
                            value={effectiveEmailTheme.secondaryText}
                            onChange={(e) => handleEmailThemeColorChange('secondaryText', e.target.value)}
                          />
                          <input
                            value={effectiveEmailTheme.secondaryText}
                            onChange={(e) => handleEmailThemeColorChange('secondaryText', e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="field">
                        <label>Фон письма</label>
                        <div className="color-control">
                          <input type="color" value={effectiveEmailTheme.pageBg} onChange={(e) => handleEmailThemeColorChange('pageBg', e.target.value)} />
                          <input value={effectiveEmailTheme.pageBg} onChange={(e) => handleEmailThemeColorChange('pageBg', e.target.value)} />
                        </div>
                      </div>
                      <div className="field">
                        <label>Фон карточки</label>
                        <div className="color-control">
                          <input type="color" value={effectiveEmailTheme.cardBg} onChange={(e) => handleEmailThemeColorChange('cardBg', e.target.value)} />
                          <input value={effectiveEmailTheme.cardBg} onChange={(e) => handleEmailThemeColorChange('cardBg', e.target.value)} />
                        </div>
                      </div>
                      <div className="field">
                        <label>Основной текст</label>
                        <div className="color-control">
                          <input type="color" value={effectiveEmailTheme.bodyText} onChange={(e) => handleEmailThemeColorChange('bodyText', e.target.value)} />
                          <input value={effectiveEmailTheme.bodyText} onChange={(e) => handleEmailThemeColorChange('bodyText', e.target.value)} />
                        </div>
                      </div>
                      <div className="field">
                        <label>Текст no-reply</label>
                        <div className="color-control">
                          <input type="color" value={effectiveEmailTheme.mutedText} onChange={(e) => handleEmailThemeColorChange('mutedText', e.target.value)} />
                          <input value={effectiveEmailTheme.mutedText} onChange={(e) => handleEmailThemeColorChange('mutedText', e.target.value)} />
                        </div>
                      </div>
                    </div>
                    <div className="button-row" style={{ marginTop: 12 }}>
                      <button type="button" className="ghost-btn appearance-reset-colors-btn" onClick={handleResetEmailThemeColors}>
                        Сбросить цвета
                      </button>
                    </div>
                  </div>
                )}

                {activeChannel === 'email' && (
                  <div className="section section--logo-header">
                    <div className="logo-header-title">4. Логотип и изображение в шапке</div>
                    <div className="logo-header-logo-section">
                      <div className="logo-header-field-label logo-header-field-label--regular">
                        logo.png (если не задано широкое изображение ниже)
                      </div>
                      <div
                        className="logo-header-logo-plate"
                        role="button"
                        tabIndex={0}
                        onClick={() => logoInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            logoInputRef.current?.click()
                          }
                        }}
                      >
                        <div className="logo-header-logo-plate-inner">
                          <div className="logo-header-preview-cluster">
                            <div
                              className={`logo-header-preview-wrap${hasLogoForLogoField ? ' logo-header-preview-wrap--has-custom' : ''}`}
                            >
                              {previewLogoSrc ? (
                                <img src={previewLogoSrc} alt="" className="logo-header-preview-img" />
                              ) : (
                                <span className="logo-header-preview-placeholder-text">Загрузить логотип</span>
                              )}
                              {!hasLogoForLogoField ? <span className="logo-header-edit-hint" aria-hidden /> : null}
                            </div>
                            {hasLogoForLogoField ? (
                              <MediaRemoveButton
                                className="logo-header-remove-x--plate-side"
                                aria-label="Удалить логотип шаблона"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  updateDraft((t) => ({ ...t, logoDataUrl: undefined }))
                                }}
                              />
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="logo-header-banner-block">
                      <div className="logo-header-field-label">Изображение в шапке письма</div>
                      <div
                        className={`logo-header-dropzone${emailHeaderBannerDataUrl ? ' logo-header-dropzone--has-preview' : ''}`}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('.logo-header-remove-x')) return
                          headerBannerInputRef.current?.click()
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            headerBannerInputRef.current?.click()
                          }
                        }}
                      >
                        {emailHeaderBannerDataUrl ? (
                          <div className="logo-header-banner-preview-inner">
                            <img src={emailHeaderBannerDataUrl} alt="" className="logo-header-banner-img" />
                            <MediaRemoveButton
                              aria-label="Удалить изображение шапки"
                              onClick={(e) => {
                                e.stopPropagation()
                                setEmailHeaderBannerDataUrl('')
                              }}
                            />
                          </div>
                        ) : (
                          <span className="logo-header-dropzone-hint">
                            Загрузить изображение — до 3 МБ, формат PNG или JPG. Нажмите, чтобы выбрать файл.
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {activeChannel === 'email' && (
                  <div className="appearance-scope-plaque appearance-scope-plaque--after-logo">
                    <div className="appearance-scope-plaque-inner">
                      <div className="field" style={{ margin: 0 }}>
                        <label>Область применения</label>
                        <SelectField
                          value={editableTemplate.emailThemeScope === 'all' ? 'all' : 'current'}
                          onChange={(value) => {
                            if (value === 'current') {
                              updateDraft((t) => ({
                                ...t,
                                emailThemeScope: 'current',
                                emailThemeOverride: t.emailThemeOverride ?? { ...theme },
                              }))
                              return
                            }
                            updateDraft((t) => ({ ...t, emailThemeScope: 'all' }))
                          }}
                          options={[
                            { value: 'current', label: 'Только к этому уведомлению' },
                            { value: 'all', label: 'Ко всем актуальным уведомлениям' },
                          ]}
                        />
                        {editableTemplate.emailThemeScope === 'all' ? (
                          <div className="field-hint">Если выбрано «ко всем актуальным», логотип тоже применится к актуальным уведомлениям.</div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                )}

                <div className="button-row editor-footer-actions">
                  <button className="primary-btn" onClick={saveCurrent}>Сохранить</button>
                  <button className="ghost-btn" onClick={cancelCurrent}>Отменить изменения</button>
                </div>
              </>
            ) : (
              <div>Нет выбранного уведомления.</div>
            )}
          </div>
        </main>

        {editableTemplate && (
        <section className="panel export-panel-standalone" aria-labelledby="export-panel-title">
          <div className="panel-header export-panel-standalone-header">
            <h2 id="export-panel-title">Выгрузка уведомлений</h2>
            <p className="export-panel-standalone-subtitle">Состав архива и выгрузка текущего шаблона</p>
          </div>
          <div className="panel-body">
            <div className="export-zip-panel">
              <div className="field-grid">
                <div className="field">
                  <label>Каналы</label>
                  <MultiSelectField
                    placeholder="Email, Push, Telegram"
                    values={CHANNELS.filter((ch) => exportChannels[ch])}
                    options={CHANNELS.map((ch) => ({ value: ch, label: uiLabelChannel(ch) }))}
                    onChange={(vals) => {
                      const set = new Set(vals)
                      setExportChannels({ email: set.has('email'), push: set.has('push'), telegram: set.has('telegram') })
                    }}
                  />
                </div>
                <div className="field">
                  <label>Локали</label>
                  <MultiSelectField
                    placeholder="Ru, En, Ar, Be"
                    disabled={!hasAnyExportChannel}
                    values={LOCALES.filter((loc) => exportLocales[loc])}
                    options={LOCALES.map((loc) => ({ value: loc, label: uiLabelLocale(loc) }))}
                    onChange={(vals) => {
                      const set = new Set(vals)
                      setExportLocales({ ru: set.has('ru'), en: set.has('en'), ar: set.has('ar'), be: set.has('be') })
                    }}
                  />
                </div>
              </div>
              <div className="toggle-row" style={{ marginTop: 10 }}>
                <UiCheckbox checked={exportOnlyFilled} onChange={(e) => setExportOnlyFilled(e.target.checked)} className="checkbox-row">
                  В архив только заполненные файлы
                </UiCheckbox>
              </div>
              <div className="button-row export-panel-actions" style={{ marginTop: 14 }}>
                <button type="button" className="primary-btn" onClick={() => exportTemplatesZip('current')}>
                  Выгрузить текущее уведомление
                </button>
              </div>
            </div>
          </div>
        </section>
        )}
        </div>

        <section className="panel preview-panel">
          <div className="panel-header">
            <h3>Превью</h3>
            <p>Email, push или Telegram для выбранных канала и локали</p>
          </div>
          <div className="panel-body">
            {editableTemplate && (
              <div className="preview-toolbar">
                <div className="channel-locale-strip">
                  <div className="channel-locale-group">
                    <div className="channel-locale-chips">
                      {CHANNELS.map((channel) => (
                        <button key={channel} type="button" className={`chip ${activeChannel === channel ? 'active' : ''}`} onClick={() => setActiveChannel(channel)}>
                          {channel}
                        </button>
                      ))}
                    </div>
                    <span className="channel-locale-label">Канал</span>
                  </div>
                  <div className="channel-locale-group">
                    <div className="channel-locale-chips">
                      {LOCALES.map((locale) => (
                        <button key={locale} type="button" className={`chip ${activeLocale === locale ? 'active' : ''}`} onClick={() => setActiveLocale(locale)}>
                          {locale}
                        </button>
                      ))}
                    </div>
                    <span className="channel-locale-label">Локаль</span>
                  </div>
                </div>
                <span className="badge preview-trigger-badge">{editableTemplate.trigger}</span>
              </div>
            )}
            <div className="preview-surface compact">
              {editableTemplate && activeChannel === 'email' && (
                <div className="preview-device-stage">
                  <div className="preview-email-wrap">
                    <iframe
                      ref={iframeRef}
                      title="Email preview"
                      className="preview-email-frame"
                      srcDoc={activePreviewHtml}
                      scrolling="no"
                      onLoad={(e) => {
                        fitIframe(e.currentTarget)
                        window.setTimeout(() => fitIframe(e.currentTarget), 80)
                        window.setTimeout(() => fitIframe(e.currentTarget), 300)
                      }}
                    />
                  </div>
                </div>
              )}
              {editableTemplate && activeChannel === 'push' && (
                <div className="preview-device-stage preview-device-stage--push" dir={activeLocale === 'ar' ? 'rtl' : 'ltr'}>
                  <PushIosPreview topic={activeSimple.topic} body={activeSimple.body} />
                </div>
              )}
              {editableTemplate && activeChannel === 'telegram' && (
                <div className="preview-telegram-ios-wrap" dir={activeLocale === 'ar' ? 'rtl' : 'ltr'}>
                  <TelegramIosPreview body={activeSimple.body} role={editableTemplate.role} locale={activeLocale} />
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
    </div>
  )
}
