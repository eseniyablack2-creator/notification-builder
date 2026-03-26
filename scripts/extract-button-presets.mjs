import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')

function stripTags(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractAnchors(html) {
  if (!html) return []
  const out = []
  const re = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  let m
  while ((m = re.exec(html))) {
    const href = m[1].trim()
    if (!href.includes('[[')) continue
    out.push({ href, text: stripTags(m[2]) })
  }
  return out
}

const src = fs.readFileSync(path.join(root, 'src/ui/builtinTemplates.ts'), 'utf8')
const i = src.indexOf('[')
const j = src.lastIndexOf(']')
const arr = JSON.parse(src.slice(i, j + 1))

const seen = new Set()
const presets = []

function add(href, ru, en, ar) {
  const key = `${href}|${ru}|${en}|${ar}`
  if (seen.has(key)) return
  seen.add(key)
  const label = [ru, en].filter(Boolean).join(' / ') || href
  presets.push({
    id: `builtin-${presets.length + 1}`,
    name: label.length > 80 ? `${label.slice(0, 77)}…` : label,
    href,
    text: { ru: ru || '', en: en || '', ar: ar || '' },
  })
}

for (const t of arr) {
  const ru = extractAnchors(t.channels?.email?.locales?.ru?.manualHtml)
  const en = extractAnchors(t.channels?.email?.locales?.en?.manualHtml)
  const ar = extractAnchors(t.channels?.email?.locales?.ar?.manualHtml)
  const n = Math.max(ru.length, en.length, ar.length)
  for (let k = 0; k < n; k += 1) {
    const href = ru[k]?.href || en[k]?.href || ar[k]?.href
    if (!href) continue
    add(href, ru[k]?.text || '', en[k]?.text || '', ar[k]?.text || '')
  }
  for (const b of t.buttons || []) {
    if (b?.href) add(b.href, b.text?.ru || '', b.text?.en || '', b.text?.ar || '')
  }
}

presets.sort((a, b) => a.href.localeCompare(b.href) || a.name.localeCompare(b.name))

const outFile = path.join(root, 'src/ui/builtinButtonPresets.ts')
const body = `/* Автогенерация: node scripts/extract-button-presets.mjs */

export type BuiltinButtonPreset = {
  id: string
  name: string
  href: string
  text: { ru: string; en: string; ar: string }
}

export const BUILTIN_BUTTON_PRESETS: BuiltinButtonPreset[] = ${JSON.stringify(presets, null, 2)}
`
fs.writeFileSync(outFile, body)
console.log('Wrote', presets.length, 'presets to', path.relative(root, outFile))
