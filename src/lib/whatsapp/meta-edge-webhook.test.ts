import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { handleRequest } from '../../../supabase/functions/meta-whatsapp-webhook/handler'

const values: Record<string, string> = {
  META_WEBHOOK_VERIFY_TOKEN: 'verify-secret',
  META_APP_SECRET: 'app-secret',
  META_WEBHOOK_PROCESSOR_URL: 'https://crm.example.com/api/whatsapp/webhook',
}
const env = (name: string) => values[name]

function post(body: string, secret = values.META_APP_SECRET) {
  const signature = createHmac('sha256', secret).update(body).digest('hex')
  return new Request('https://project.supabase.co/functions/v1/meta-whatsapp-webhook', {
    method: 'POST', body,
    headers: { 'x-hub-signature-256': `sha256=${signature}` },
  })
}

describe('meta-whatsapp-webhook Edge Function', () => {
  it('returns the exact challenge as plain text', async () => {
    const request = new Request('https://project.supabase.co/functions/v1/meta-whatsapp-webhook?hub.mode=subscribe&hub.verify_token=verify-secret&hub.challenge=00123%2Babc')
    const response = await handleRequest(request, env)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/plain')
    expect(await response.text()).toBe('00123+abc')
  })

  it('rejects invalid verification and unset token', async () => {
    for (const query of ['hub.mode=wrong&hub.verify_token=verify-secret&hub.challenge=1', 'hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1']) {
      expect((await handleRequest(new Request(`https://example.com/?${query}`), env)).status).toBe(403)
    }
    expect((await handleRequest(new Request('https://example.com/?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1'), () => undefined)).status).toBe(403)
  })

  it('forwards signed raw bytes once and acknowledges processor success', async () => {
    const body = '{ "entry": [], "object": "whatsapp_business_account" }'
    const forward = vi.fn(async (_url: URL, init?: RequestInit) => {
      expect(new TextDecoder().decode(init?.body as Uint8Array)).toBe(body)
      expect(init?.headers).toMatchObject({ 'x-hub-signature-256': `sha256=${createHmac('sha256', 'app-secret').update(body).digest('hex')}` })
      return new Response('ok')
    })
    const response = await handleRequest(post(body), env, forward as typeof fetch)
    expect(response.status).toBe(200)
    expect(forward).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid signatures and JSON without forwarding', async () => {
    const forward = vi.fn(async () => new Response('ok'))
    expect((await handleRequest(post('{}', 'wrong-secret'), env, forward as typeof fetch)).status).toBe(401)
    expect((await handleRequest(post('{'), env, forward as typeof fetch)).status).toBe(400)
    expect(forward).not.toHaveBeenCalled()
  })

  it('does not acknowledge failed processing', async () => {
    const response = await handleRequest(post('{}'), env, vi.fn(async () => new Response('failed', { status: 500 })) as typeof fetch)
    expect(response.status).toBe(502)
  })
})
