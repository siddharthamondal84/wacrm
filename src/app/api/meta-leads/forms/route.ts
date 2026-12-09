import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { decrypt } from '@/lib/whatsapp/encryption';
import { listPageForms } from '@/lib/meta-leads/graph';
import { metaLeadAdmin } from '@/lib/meta-leads/ingest';

export async function GET(request: Request) {
  try {
    const { accountId } = await requireRole('viewer');
    const pageId = new URL(request.url).searchParams.get('pageId');
    if (!pageId || !/^\d+$/.test(pageId)) return NextResponse.json({ error: 'Invalid Page ID' }, { status: 400 });
    const { data: page, error } = await metaLeadAdmin().from('meta_lead_pages')
      .select('encrypted_page_token').eq('account_id', accountId).eq('page_id', pageId).maybeSingle();
    if (error) throw error;
    if (!page) return NextResponse.json({ error: 'Page is not connected' }, { status: 404 });
    const forms = await listPageForms(pageId, decrypt(page.encrypted_page_token));
    return NextResponse.json({ forms });
  } catch (error) { return toErrorResponse(error); }
}
