import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const raw = fs.readFileSync(path.join(__dirname, '../src/ui/builtinTemplates.ts'), 'utf8')
const marker = 'export const BUILTIN_TEMPLATES = '
const i = raw.indexOf(marker) + marker.length
let depth = 0,
  inStr = false,
  esc = false,
  q = ''
let j
for (j = i; j < raw.length; j++) {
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
    if (depth === 0) break
  }
}
const arr = JSON.parse(raw.slice(i, j + 1))
const id = process.argv[2] || 'employee-added-as-executor-to-support-request'
const t = arr.find((x) => x.id === id) || arr[0]
console.log('id:', t.id)
console.log('topic:', t.channels.telegram.locales.ru.topic)
console.log('body:\n', t.channels.telegram.locales.ru.body)
