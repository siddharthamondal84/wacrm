import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { decrypt } from '@/lib/whatsapp/encryption';
import { graphGet, listPageForms, type MetaLead } from '@/lib/meta-leads/graph';
import { ingestMetaLead, metaLeadAdmin } from '@/lib/meta-leads/ingest';

export const maxDuration = 60;

/** One bounded page per request. The UI repeats until nextCursor is null. */
export async function POST(request: Request) {
  try {
    const { accountId } = await requireRole('admin');
    const body = await request.json() as { pageId?: string; formId?: string; cursor?: string };
    if (!body.pageId || !/^\d+$/.test(body.pageId) || !body.formId || !/^\d+$/.test(body.formId) || (body.cursor && body.cursor.length > 512)) {
      return NextResponse.json({ error: 'Invalid sync request' }, { status: 400 });
    }
    const db = metaLeadAdmin();
    const { data: page, error } = await db.from('meta_lead_pages')
      .select('account_id,page_id,encrypted_page_token').eq('account_id', accountId)
      .eq('page_id', body.pageId).maybeSingle();
    if (error) throw error;
    if (!page) return NextResponse.json({ error: 'Page is not connected' }, { status: 404 });
    const token = decrypt(page.encrypted_page_token);
    const form = (await listPageForms(body.pageId, token)).find((item) => item.id === body.formId);
    if (!form) return NextResponse.json({ error: 'Form does not belong to this Page' }, { status: 404 });
    const path = `${body.formId}/leads?limit=25${body.cursor ? `&after=${encodeURIComponent(body.cursor)}` : ''}`;
    const result = await graphGet<{
      data: MetaLead[];
      paging?: { cursors?: { after?: string }; next?: string };
    }>(path, token, 'id,created_time,form_id,ad_id,field_data');
    let imported = 0;
    for (const lead of result.data ?? []) {
      if (!/^\d+$/.test(lead.id)) continue;
      const outcome = await ingestMetaLead(db, page, lead.id, {
        formId: body.formId, formName: form.name, leadData: lead,
      });
      if (outcome === 'inserted') imported++;
    }
    return NextResponse.json({ imported, seen: result.data?.length ?? 0,
      nextCursor: result.paging?.next ? result.paging.cursors?.after ?? null : null });
  } catch (error) { return toErrorResponse(error); }
}
