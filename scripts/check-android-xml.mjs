// Fails when an Android XML comment contains a double hyphen: it is illegal XML and aapt stops the
// whole build with a parse error (this has broken the APK build before).
//
//   node scripts/check-android-xml.mjs
import fs from 'node:fs'
import path from 'node:path'

const ROOT = 'android/app/src'
const bad = []

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (entry.name.endsWith('.xml')) check(full)
  }
}

function check(file) {
  const text = fs.readFileSync(file, 'utf8')
  for (const m of text.matchAll(/<!--([\s\S]*?)-->/g)) {
    const body = m[1]
    if (body.includes('--') || body.endsWith('-')) {
      const line = text.slice(0, m.index).split('\n').length
      bad.push(`${file}:${line}`)
    }
  }
}

walk(ROOT)
if (bad.length > 0) {
  console.error(`Double hyphen inside an XML comment:\n  ${bad.join('\n  ')}`)
  process.exit(1)
}
console.log('Android XML comments are clean.')
