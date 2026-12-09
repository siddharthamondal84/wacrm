import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  ingest: vi.fn(async () => 'inserted'),
  lookup: vi.fn(async () => ({ data: { account_id: 'account-a', page_id: '111', encrypted_page_token: 'token' }, error: null })),
}));
vi.mock('@/lib/meta-leads/ingest', () => ({
  ingestMetaLead: state.ingest,
  metaLeadAdmin: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: state.lookup }) }) }) }),
}));
vi.mock('@/lib/whatsapp/webhook-signature', () => ({
  verifyMetaWebhookSignature: (_body: string, header: string | null) => header === 'valid',
  verifyTokenMatches: (expected: string, presented: string) => expected === presented,
}));
vi.mock('@/lib/meta-leads/webhook-token', () => ({ leadWebhookVerifyToken: () => 'verify-me' }));

import { GET, POST } from './route';

beforeEach(() => { state.ingest.mockClear(); state.lookup.mockClear(); });

describe('Meta leadgen webhook', () => {
  it('verifies the Page callback token', async () => {
    const url = 'https://crm.test/api/meta-leads/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=12345';
    expect(await (await GET(new Request(url))).text()).toBe('12345');
    expect((await GET(new Request(url.replace('verify-me', 'wrong')))).status).toBe(403);
  });

  it('rejects unsigned lead notifications', async () => {
    const response = await POST(new Request('https://crm.test/api/meta-leads/webhook', { method: 'POST', body: '{}' }));
    expect(response.status).toBe(401);
    expect(state.lookup).not.toHaveBeenCalled();
  });

  it('uses the webhook Page ID to resolve the tenant before importing', async () => {
    const payload = { object: 'page', entry: [{ id: '111', changes: [{ field: 'leadgen', value: {
      page_id: '111', leadgen_id: '999', form_id: '222', ad_id: '333',
    } }] }] };
    const response = await POST(new Request('https://crm.test/api/meta-leads/webhook', {
      method: 'POST', headers: { 'x-hub-signature-256': 'valid' }, body: JSON.stringify(payload),
    }));
    expect(response.status).toBe(200);
    expect(state.ingest).toHaveBeenCalledWith(expect.anything(),
      { account_id: 'account-a', page_id: '111', encrypted_page_token: 'token' },
      '999', expect.objectContaining({ formId: '222', adId: '333' }));
  });
});
