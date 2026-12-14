/** Email sign-in codes: Supabase projects send 6 to 10 digits depending on their settings. */
export function normalizeCode(raw: string): string | null {
  const digits = raw.replace(/[\s-]/g, '')
  return /^\d{6,10}$/.test(digits) ? digits : null
}

export const CODE_FORMAT_MESSAGE = 'Enter the 6 to 10 digit code from the email.'

/** A short, human reason for a failed code check. */
export function codeErrorMessage(err: unknown): string {
  const status = typeof err === 'object' && err !== null && 'status' in err ? err.status : undefined
  const text = err instanceof Error ? err.message : ''
  if (status === 429 || /rate limit|too many/i.test(text)) {
    return 'Too many attempts. Wait a minute, then try again.'
  }
  if (/expired|invalid/i.test(text)) {
    return 'That code is wrong or has expired. Check the latest email, or send a new one.'
  }
  if (/fetch|network/i.test(text)) {
    return 'No connection. Check your internet and try again.'
  }
  return 'Could not check that code. Try again.'
}
