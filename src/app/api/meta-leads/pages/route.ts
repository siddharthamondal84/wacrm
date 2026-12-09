import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { encrypt } from '@/lib/whatsapp/encryption';
import { graphGet, graphPost, MetaGraphError } from '@/lib/meta-leads/graph';
import { metaLeadAdmin } from '@/lib/meta-leads/ingest';
import { leadWebhookVerifyToken } from '@/lib/meta-leads/webhook-token';

export async function GET() {
  try {
    const { accountId, role } = await requireRole('viewer');
    const { data, error } = await metaLeadAdmin().from('meta_lead_pages')
      .select('page_id,page_name,subscribed_at,created_at')
      .eq('account_id', accountId).order('created_at', { ascending: false });
    if (error) throw error;
    return NextResponse.json({ pages: data ?? [], webhookUrl: `${process.env.NEXT_PUBLIC_SITE_URL}/api/meta-leads/webhook`, verifyToken: role === 'admin' || role === 'owner' ? leadWebhookVerifyToken() : null });
  } catch (error) { return toErrorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const { accountId, userId } = await requireRole('admin');
    const body = await request.json() as { pageId?: string; pageToken?: string };
    const pageId = body.pageId?.trim();
    const pageToken = body.pageToken?.trim();
    if (!pageId || !/^\d+$/.test(pageId) || !pageToken || pageToken.length > 4096) {
      return NextResponse.json({ error: 'Enter a valid Page ID and Page access token.' }, { status: 400 });
    }
    const db = metaLeadAdmin();
    const { data: linked, error: lookupError } = await db.from('meta_lead_pages')
      .select('account_id').eq('page_id', pageId).maybeSingle();
    if (lookupError) throw lookupError;
    if (linked && linked.account_id !== accountId) {
      return NextResponse.json({ error: 'This Page is connected to another CRM account.' }, { status: 409 });
    }
    try {
      const page = await graphGet<{ id: string; name?: string }>(pageId, pageToken, 'id,name');
      if (page.id !== pageId) return NextResponse.json({ error: 'The token does not belong to this Page.' }, { status: 400 });
      // This fails early when the token lacks leads_retrieval or Page access.
      await graphGet(`${pageId}/leadgen_forms?limit=1`, pageToken, 'id,name');
      await graphPost(`${pageId}/subscribed_apps`, pageToken, { subscribed_fields: 'leadgen' });
      const { error } = await db.from('meta_lead_pages').upsert({
        account_id: accountId,
        page_id: pageId,
        page_name: page.name || pageId,
        encrypted_page_token: encrypt(pageToken),
        connected_by: userId,
        subscribed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'page_id' });
      if (error) throw error;
      return NextResponse.json({ connected: true });
    } catch (error) {
      if (error instanceof MetaGraphError) {
        return NextResponse.json({ error: `Meta rejected the Page token or lead subscription (${error.status}${error.code ? `, code ${error.code}` : ''}). Check Page lead access and permissions.` }, { status: 422 });
      }
      throw error;
    }
  } catch (error) { return toErrorResponse(error); }
}

export async function DELETE(request: Request) {
  try {
    const { accountId } = await requireRole('admin');
    const body = await request.json() as { pageId?: string };
    if (!body.pageId || !/^\d+$/.test(body.pageId)) return NextResponse.json({ error: 'Invalid Page ID' }, { status: 400 });
    const { error } = await metaLeadAdmin().from('meta_lead_pages')
      .delete().eq('account_id', accountId).eq('page_id', body.pageId);
    if (error) throw error;
    return NextResponse.json({ disconnected: true });
  } catch (error) { return toErrorResponse(error); }
}
