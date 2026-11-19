import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { setSettings } from '@/core/settings'
import { ThemeProvider } from './ThemeProvider'

beforeEach(async () => {
  await db.meta.clear()
  delete document.documentElement.dataset.theme
  delete document.documentElement.dataset.accent
})

describe('ThemeProvider', () => {
  it('applies defaults (system theme, teal accent)', async () => {
    render(<ThemeProvider>x</ThemeProvider>)
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('system'))
    expect(document.documentElement.dataset.accent).toBe('teal')
  })
  it('follows settings changes', async () => {
    render(<ThemeProvider>x</ThemeProvider>)
    await setSettings({ theme: 'dark', accent: 'amber' })
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'))
    expect(document.documentElement.dataset.accent).toBe('amber')
  })
})
