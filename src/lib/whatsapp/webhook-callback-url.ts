const WEBHOOK_PATH = '/api/whatsapp/webhook'

/** The callback path is fixed by the route; only its public origin can change. */
export function webhookCallbackUrl(value: string): string | null {
  try {
    const parsed = new URL(value.trim())
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
    if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) return null
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return null
    if (parsed.pathname !== '/' && parsed.pathname !== WEBHOOK_PATH) return null
    return `${parsed.origin}${WEBHOOK_PATH}`
  } catch {
    return null
  }
}
