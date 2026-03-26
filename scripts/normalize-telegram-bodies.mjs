/**
 * Нормализует формат telegram body во встроенных шаблонах:
 * — переносы строк вокруг «___________________» и перед подписью;
 * — убирает дублирующий префикс «Teal HR - » из topic (префикс добавляется при выгрузке).
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')
const filePath = path.join(root, 'src', 'ui', 'builtinTemplates.ts')

const SEP = '___________________'

function stripTealHrTopicPrefix(raw) {
  return raw.replace(/^\s*Teal HR\s*[—–\-:]+\s*/i, '').trim()
}

function normalizeTelegramBody(body) {
  if (!body || typeof body !== 'string') return body
  let s = body
  // Пробелы вокруг разделителя → переносы абзацев
  s = s.replace(new RegExp(`\\s+${SEP.replace(/_/g, '_')}\\s+`, 'g'), `\n\n${SEP}\n\n`)
  // Если разделитель без пробелов слева (склеен с </a> или текстом)
  s = s.replace(new RegExp(`([^\\n])${SEP}`, 'g'), `$1\n\n${SEP}`)
  s = s.replace(new RegExp(`${SEP}([^\\n])`, 'g'), `${SEP}\n\n$1`)
  // Подпись после разделителя
  s = s.replace(new RegExp(`${SEP}\\s*(<b>)`, 'g'), `${SEP}\n\n$1`)
  // Схлопнуть лишние пустые строки (более 2 подряд → 2)
  s = s.replace(/\n{4,}/g, '\n\n\n')
  return s.trim()
}

function walk(obj) {
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) {
    obj.forEach(walk)
    return
  }
  if (obj.channels?.telegram?.locales) {
    for (const loc of Object.keys(obj.channels.telegram.locales)) {
      const e = obj.channels.telegram.locales[loc]
      if (e && typeof e.topic === 'string' && e.topic.trim()) {
        e.topic = stripTealHrTopicPrefix(e.topic)
      }
      if (e && typeof e.body === 'string' && e.body.trim()) {
        e.body = normalizeTelegramBody(e.body)
      }
    }
  }
  for (const k of Object.keys(obj)) walk(obj[k])
}

const raw = fs.readFileSync(filePath, 'utf8')
const marker = 'export const BUILTIN_TEMPLATES = '
const idx = raw.indexOf(marker)
if (idx === -1) throw new Error('marker not found')
const jsonStart = idx + marker.length

let depth = 0
let inStr = false
let esc = false
let q = ''
let jsonEnd = -1
for (let j = jsonStart; j < raw.length; j++) {
  const c = raw[j]
  if (inStr) {
    if (esc) esc = false
    else if (c === '\\') esc = true
    else if (c === q) inStr = false
    continue
  }
  if (c === '"' || c === "'") {
    inStr = true
    q = c
    continue
  }
  if (c === '[') depth++
  else if (c === ']') {
    depth--
    if (depth === 0) {
      jsonEnd = j + 1
      break
    }
  }
}
if (jsonEnd < 0) throw new Error('could not find end of JSON array')

const jsonSlice = raw.slice(jsonStart, jsonEnd)
const templates = JSON.parse(jsonSlice)
walk(templates)

const newJson = JSON.stringify(templates)
const suffix = raw.slice(jsonEnd)
const out = raw.slice(0, jsonStart) + newJson + suffix
fs.writeFileSync(filePath, out, 'utf8')
console.log('Updated telegram bodies/topics in builtinTemplates.ts')
