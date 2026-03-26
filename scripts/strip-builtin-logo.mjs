import fs from 'fs'
const p = 'src/ui/builtinTemplates.ts'
let s = fs.readFileSync(p, 'utf8')
const lines = s.split(/\n/)
if (!lines[0].startsWith('export const BUILTIN_LOGO_DATA_URL')) {
  console.error('First line:', lines[0].slice(0, 80))
  throw new Error('unexpected first line')
}
lines.shift()
while (lines[0] === '') lines.shift()
const out = "export { BUILTIN_LOGO_DATA_URL } from './defaultLogoDataUrl'\n\n" + lines.join('\n')
fs.writeFileSync(p, out)
console.log('ok, size', out.length)
