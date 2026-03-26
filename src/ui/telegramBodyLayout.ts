/**
 * Эталонная вёрстка текста Telegram (как в файле body/index.html на платформе):
 *
 * Абзацы через одну пустую строку.
 * Две пустые строки перед линией-разделителем.
 * Одна пустая строка после разделителя перед подписью.
 * Подпись — один блок <b>…</b> в конце.
 */

export const TELEGRAM_BODY_SEPARATOR = '___________________'

const SEP_PATTERN = /_{10,}/g

function stripFirstNameToken(value: string): string {
  return value.replace(/\[\[FirstName\]\],?\s*/g, '')
}

function extractTrailingBoldFooter(s: string): { rest: string; footer: string } {
  const m = s.match(/\n*\s*((?:<b>[\s\S]*?<\/b>)|(?:<strong>[\s\S]*?<\/strong>))\s*$/i)
  if (!m || m.index === undefined) return { rest: s, footer: '' }
  let footer = m[1].trim()
  // Telegram “bold” can be represented as <strong> in some sources; нормализуем к <b>.
  footer = footer.replace(/<strong>/gi, '<b>').replace(/<\/strong>/gi, '</b>')
  return { rest: s.slice(0, m.index).trimEnd(), footer }
}

/** Схлопывает «абзацы»: блоки, разделённые пустыми строками; внутри абзаца одиночные \n сохраняются. */
function normalizeParagraphs(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .join('\n\n')
}

function isSeparatorLine(line: string): boolean {
  const t = line.trim()
  return /^_+$/.test(t) && t.length >= 10
}

/**
 * Приводит текст Telegram к эталонной структуре (переносы и разделитель).
 * Безопасно вызывать многократно (идемпотентно в типичных случаях).
 */
export function normalizeTelegramBodyLayout(raw: string): string {
  let s = (raw || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  s = stripFirstNameToken(s).trim()
  if (!s) return ''

  const { rest, footer } = extractTrailingBoldFooter(s)
  let work = rest.trimEnd()

  // Склеенный разделитель в одной строке с текстом → на отдельные строки
  work = work.replace(/\s+_{10,}\s+/g, `\n\n${TELEGRAM_BODY_SEPARATOR}\n\n`)
  work = work.replace(/^\s*_{10,}\s*\n?/g, `${TELEGRAM_BODY_SEPARATOR}\n\n`)
  work = work.replace(/\s+_{10,}\s*$/g, `\n\n${TELEGRAM_BODY_SEPARATOR}`)

  // Нормализуем длину «лесенки» подчёркиваний к эталону
  work = work.replace(SEP_PATTERN, TELEGRAM_BODY_SEPARATOR)

  const lines = work.split('\n')
  // Берём ПОСЛЕДНИЙ разделитель — он должен быть перед футером.
  let sepIdx = -1
  for (let i = 0; i < lines.length; i++) {
    if (isSeparatorLine(lines[i])) {
      sepIdx = i
      lines[i] = TELEGRAM_BODY_SEPARATOR
    }
  }

  let mainRaw: string
  let tailAfterSepRaw = ''
  if (sepIdx >= 0) {
    let endSep = sepIdx
    while (endSep + 1 < lines.length && isSeparatorLine(lines[endSep + 1])) {
      endSep += 1
      lines[endSep] = TELEGRAM_BODY_SEPARATOR
    }
    const before = lines
      .slice(0, sepIdx)
      .filter((ln) => !isSeparatorLine(ln))
      .join('\n')
      .trim()
    const after = lines.slice(endSep + 1).join('\n').trim()
    mainRaw = before
    tailAfterSepRaw = after
  } else {
    mainRaw = lines.join('\n').trim()
  }

  const hasSep = sepIdx >= 0
  const main = normalizeParagraphs(mainRaw)

  // Между текстом и разделителем — без пустой строки (1 перевод строки).
  // Между разделителем и футером — одна пустая строка.
  const withSepAndFooter = (m: string, f: string) => (m ? `${m}\n${TELEGRAM_BODY_SEPARATOR}\n\n${f}` : `${TELEGRAM_BODY_SEPARATOR}\n\n${f}`)
  const withSepOnly = (m: string) => (m ? `${m}\n${TELEGRAM_BODY_SEPARATOR}` : TELEGRAM_BODY_SEPARATOR)

  const stripLeadingSeparators = (out: string) =>
    out.replace(/^(?:\s*_{10,}\s*(?:\n|$))+/g, '').replace(/^\s*\n+/, '')

  if (footer) return stripLeadingSeparators(withSepAndFooter(main, footer))

  // Если после разделителя есть какой-то хвост (не обязательно <b>…</b>), считаем это футером и
  // сохраняем структуру "текст → две пустые строки → разделитель → пустая строка → футер".
  if (hasSep && tailAfterSepRaw.trim()) {
    const tail = normalizeParagraphs(tailAfterSepRaw)
    return stripLeadingSeparators(withSepAndFooter(main, tail))
  }

  if (hasSep) return stripLeadingSeparators(withSepOnly(main))

  return stripLeadingSeparators(main)
}
