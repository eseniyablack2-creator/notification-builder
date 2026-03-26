import fs from 'fs'

const p = 'src/ui/builtinButtonPresets.ts'
const raw = fs.readFileSync(p, 'utf8')
const m = raw.match(/export const BUILTIN_BUTTON_PRESETS: BuiltinButtonPreset\[\] = (\[[\s\S]*\])\s*$/)
if (!m) throw new Error('Could not parse BUILTIN_BUTTON_PRESETS')

const presets = JSON.parse(m[1])
for (const pr of presets) {
  if (!pr.text.be) pr.text.be = pr.text.en || pr.text.ru || ''
}

const header = `/* Автогенерация: node scripts/extract-button-presets.mjs */

export type BuiltinButtonPreset = {
  id: string
  name: string
  href: string
  text: { ru: string; en: string; ar: string; be: string }
}

export const BUILTIN_BUTTON_PRESETS: BuiltinButtonPreset[] = `

const footer = '\n'
fs.writeFileSync(p, header + JSON.stringify(presets, null, 2) + footer)
console.log('ok', presets.length)
