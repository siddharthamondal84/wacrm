import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

const state = vi.hoisted(() => ({
  graphGet: vi.fn(),
  existing: null as { id: string } | null,
  savedContact: null as Record<string, unknown> | null,
  savedSubmission: null as Record<string, unknown> | null,
}));
vi.mock('@/lib/whatsapp/encryption', () => ({ decrypt: () => 'page-token' }));
vi.mock('./graph', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./graph')>();
  return { ...actual, graphGet: state.graphGet };
});

import { ingestMetaLead } from './ingest';

function fakeDb(): SupabaseClient {
  return { from(table: string) {
    if (table === 'meta_lead_submissions') return {
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.existing, error: null }) }) }),
      insert: async (row: Record<string, unknown>) => { state.savedSubmission = row; return { error: null }; },
    };
    if (table === 'contacts') return {
      select: () => ({ eq: () => ({ eq: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) }),
      insert: (row: Record<string, unknown>) => {
        state.savedContact = row;
        return { select: () => ({ single: async () => ({ data: { id: 'contact-1' }, error: null }) }) };
      },
    };
    if (table === 'accounts') return {
      select: () => ({ eq: () => ({ single: async () => ({ data: { owner_user_id: 'owner-1' }, error: null }) }) }),
    };
    throw new Error(`Unexpected table ${table}`);
  } } as unknown as SupabaseClient;
}

beforeEach(() => {
  state.existing = null;
  state.savedContact = null;
  state.savedSubmission = null;
  state.graphGet.mockReset();
  state.graphGet.mockImplementation(async (path: string) => path === '999'
    ? { id: '999', form_id: '222', created_time: '2026-12-09T10:00:00+0000', field_data: [
      { name: 'full_name', values: ['Ada'] },
      { name: 'phone_number', values: ['+1 415 555 1212'] },
      { name: 'requested_treatment', values: ['Facial', 'Laser'] },
    ] }
    : { id: '222', name: 'Consultation form' });
});

describe('Meta lead intake', () => {
  const page = { account_id: 'account-a', page_id: '111', encrypted_page_token: 'encrypted' };

  it('stores every answer and links a new contact in the Page account', async () => {
    expect(await ingestMetaLead(fakeDb(), page, '999')).toBe('inserted');
    expect(state.savedContact).toMatchObject({ account_id: 'account-a', user_id: 'owner-1', phone: '14155551212', name: 'Ada' });
    expect(state.savedSubmission).toMatchObject({
      account_id: 'account-a', page_id: '111', leadgen_id: '999', form_name: 'Consultation form', contact_id: 'contact-1',
      field_data: expect.arrayContaining([{ name: 'requested_treatment', values: ['Facial', 'Laser'] }]),
    });
  });

  it('ignores a replay before fetching or creating anything', async () => {
    state.existing = { id: 'submission-1' };
    expect(await ingestMetaLead(fakeDb(), page, '999')).toBe('duplicate');
    expect(state.graphGet).not.toHaveBeenCalled();
    expect(state.savedContact).toBeNull();
  });

  it('creates a lead contact even when the form supplied no phone or email', async () => {
    state.graphGet.mockImplementation(async (path: string) => path === '999'
      ? { id: '999', field_data: [{ name: 'preferred_service', values: ['Facial'] }] }
      : { id: '222', name: 'Consultation form' });
    expect(await ingestMetaLead(fakeDb(), page, '999')).toBe('inserted');
    expect(state.savedContact).toMatchObject({ account_id: 'account-a', phone: '', name: 'Meta lead 999' });
    expect(state.savedSubmission).toMatchObject({ contact_id: 'contact-1' });
  });
});
