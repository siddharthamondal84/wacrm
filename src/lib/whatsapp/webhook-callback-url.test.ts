import { describe, expect, it } from 'vitest'
import { webhookCallbackUrl } from './webhook-callback-url'

describe('webhook callback URL', () => {
  it('accepts a public HTTPS origin or the exact callback path', () => {
    expect(webhookCallbackUrl('https://example.ngrok-free.app')).toBe('https://example.ngrok-free.app/api/whatsapp/webhook')
    expect(webhookCallbackUrl('https://example.ngrok-free.app/api/whatsapp/webhook')).toBe('https://example.ngrok-free.app/api/whatsapp/webhook')
  })
  it('allows local HTTP for development', () => {
    expect(webhookCallbackUrl('http://localhost:3000')).toBe('http://localhost:3000/api/whatsapp/webhook')
  })
  it('rejects insecure public URLs and unrelated paths', () => {
    expect(webhookCallbackUrl('http://example.ngrok-free.app')).toBeNull()
    expect(webhookCallbackUrl('https://example.ngrok-free.app/other')).toBeNull()
    expect(webhookCallbackUrl('https://user:pass@example.com')).toBeNull()
    expect(webhookCallbackUrl('https://example.com/?x=1')).toBeNull()
  })
})
