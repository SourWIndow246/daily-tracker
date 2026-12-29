/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import kotlin from '../../android/app/src/main/java/com/dailytracker/app/ui/Theme.kt?raw'
import { readFileSync } from 'node:fs'

// Vitest leaves imported style sheets empty, so it is read from the disk.
const css = readFileSync('src/styles/tokens.css', 'utf8')
const varsOf = (block: string): Record<string, string | undefined> =>
  Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]?.trim()]),
  )
const blockAfter = (selector: string) => {
  const from = css.indexOf('{', css.indexOf(selector)) + 1
  return css.slice(from, css.indexOf('}', from))
}
const dark = varsOf(blockAfter(":root[data-theme='dark']"))
const light = varsOf(blockAfter(':root {'))
const system = varsOf(blockAfter(":root:not([data-theme='light']):not([data-theme='dark'])"))

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0)
}
const contrast = (a = '#000000', b = '#000000') => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05)
}

describe('dark mode', () => {
  it('is the same whether chosen or taken from the system', () => expect(system).toEqual(dark))

  it('reads well: words and every colour on every surface', () => {
    for (const on of ['bg', 'surface', 'surface-2', 'raised']) {
      expect(contrast(dark.ink, dark[on]), `ink on ${on}`).toBeGreaterThan(10)
      expect(contrast(dark['ink-muted'], dark[on]), `muted on ${on}`).toBeGreaterThan(4.5)
      for (const [name, c] of Object.entries(dark))
        if (name.startsWith('cat-') || ['success', 'danger', 'warning-ink'].includes(name))
          expect(contrast(c, dark[on]), `${name} on ${on}`).toBeGreaterThan(4.5)
    }
    for (const [name, c] of Object.entries(dark))
      if (name.startsWith('cat-'))
        expect(contrast(dark['accent-ink'], c), `words on ${name}`).toBeGreaterThan(4.5)
  })

  it('gets lighter the nearer a surface is', () => {
    const steps = ['tray', 'bg', 'surface', 'surface-2', 'raised'].map((k) => lum(dark[k] ?? ''))
    expect(steps).toEqual([...steps].sort((a, b) => a - b))
    expect(new Set(steps).size).toBe(steps.length)
  })

  it('keeps lines visible on every surface they cross', () => {
    for (const on of ['surface', 'surface-2'])
      expect(contrast(dark.line, dark[on]), `line on ${on}`).toBeGreaterThan(1.25)
  })

  it('darkens the page behind a sheet, in both themes', () => {
    for (const t of [light, dark]) {
      const [r = 255, g = 255, b = 255] = (t.scrim?.match(/\d+/g) ?? []).map(Number)
      expect(Math.max(r, g, b)).toBeLessThan(60)
    }
  })

  it('has the same colours in the Android app', () => {
    const map = /val DARK = mapOf\(([\s\S]*?)\n\)/.exec(kotlin)?.[1] ?? ''
    const phone = Object.fromEntries(
      [...map.matchAll(/"(\w+)" to 0xFF(\w{6})/g)].map((m) => [
        `cat-${m[1]}`,
        `#${m[2]?.toLowerCase()}`,
      ]),
    )
    const web = Object.fromEntries(Object.entries(dark).filter(([k]) => k.startsWith('cat-')))
    expect(phone).toEqual(web)
  })
})
