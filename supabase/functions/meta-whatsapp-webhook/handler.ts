const MAX_BODY_BYTES = 4 * 1024 * 1024

type Env = (name: string) => string | undefined

function secureEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a)
  const right = new TextEncoder().encode(b)
  let difference = left.length ^ right.length
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    difference |= (left[i] ?? 0) ^ (right[i] ?? 0)
  }
  return difference === 0
}

async function signatureValid(body: Uint8Array, header: string | null, secrets: string): Promise<boolean> {
  if (!/^sha256=[0-9a-fA-F]{64}$/.test(header ?? '')) return false
  let valid = false
  for (const secret of secrets.split(',').map((value) => value.trim()).filter(Boolean)) {
    const key = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    )
    const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, Uint8Array.from(body).buffer))
    const expected = `sha256=${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
    valid = secureEqual(expected, header!.toLowerCase()) || valid
  }
  return valid
}

export async function handleRequest(
  request: Request,
  env: Env,
  forward: typeof fetch = fetch,
): Promise<Response> {
  if (request.method === 'GET') {
    const params = new URL(request.url).searchParams
    const token = env('META_WEBHOOK_VERIFY_TOKEN')
    if (token && params.get('hub.mode') === 'subscribe' &&
      params.has('hub.challenge') &&
      secureEqual(params.get('hub.verify_token') ?? '', token)) {
      return new Response(params.get('hub.challenge')!, {
        status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' },
      })
    }
    return new Response('Forbidden', { status: 403 })
  }

  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const secret = env('META_APP_SECRET')
  if (!secret) return new Response('Webhook unavailable', { status: 503 })

  // Keep the exact bytes Meta signed. The existing Next route checks the
  // signature again before doing any database work.
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return new Response('Payload too large', { status: 413 })
  }
  const body = new Uint8Array(await request.arrayBuffer())
  if (body.byteLength > MAX_BODY_BYTES) return new Response('Payload too large', { status: 413 })
  const signature = request.headers.get('x-hub-signature-256')
  if (!await signatureValid(body, signature, secret)) {
    return new Response('Invalid signature', { status: 401 })
  }
  try {
    const payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body))
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid payload')
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const target = env('META_WEBHOOK_PROCESSOR_URL')
  if (!target) return new Response('Webhook processor unavailable', { status: 503 })
  let url: URL
  try {
    url = new URL(target)
    if (url.protocol !== 'https:' || url.pathname !== '/api/whatsapp/webhook' ||
      url.search || url.hash) throw new Error('Invalid processor URL')
  } catch {
    return new Response('Webhook processor unavailable', { status: 503 })
  }

  try {
    const response = await forward(url, {
      method: 'POST', body, headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': signature!,
      },
      signal: AbortSignal.timeout(15000),
    })
    // Never acknowledge a delivery that the existing processor rejected.
    if (!response.ok) return new Response('Webhook processor failed', { status: 502 })
    return new Response('EVENT_RECEIVED', { status: 200, headers: { 'content-type': 'text/plain' } })
  } catch {
    return new Response('Webhook processor unavailable', { status: 502 })
  }
}
