import fs from 'fs'

const path = 'src/ui/builtinTemplates.ts'
const content = fs.readFileSync(path, 'utf8')
const match = content.match(/export const BUILTIN_TEMPLATES = (\[[\s\S]*\])\s*as\s+const/)
if (!match) throw new Error('Could not find BUILTIN_TEMPLATES array')

const templates = JSON.parse(match[1])

function addBe(obj) {
  if (!obj || typeof obj !== 'object') return
  if (Array.isArray(obj)) {
    obj.forEach(addBe)
    return
  }
  const keys = Object.keys(obj)
  if (keys.includes('ru') && keys.includes('en') && keys.includes('ar') && !keys.includes('be')) {
    const v = obj.ru
    if (typeof v === 'string') {
      obj.be = v.startsWith('[[') ? v : (obj.en ?? '')
    } else if (v && typeof v === 'object' && ('topic' in v || 'manualHtml' in v)) {
      obj.be = { topic: '', body: '', manualHtml: '' }
    }
  }
  for (const k of keys) addBe(obj[k])
}

for (const t of templates) addBe(t)

const out =
  `export { BUILTIN_LOGO_DATA_URL } from './defaultLogoDataUrl'\n\nexport const BUILTIN_TEMPLATES = ${JSON.stringify(templates)} as const;\n`
fs.writeFileSync(path, out)
console.log('templates', templates.length, 'bytes', out.length)
