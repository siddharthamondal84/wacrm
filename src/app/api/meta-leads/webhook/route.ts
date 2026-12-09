import { NextResponse } from 'next/server';
import { readCappedBody } from '@/lib/whatsapp/webhook-body';
import { verifyMetaWebhookSignature, verifyTokenMatches } from '@/lib/whatsapp/webhook-signature';
import { leadWebhookVerifyToken } from '@/lib/meta-leads/webhook-token';
import { ingestMetaLead, metaLeadAdmin } from '@/lib/meta-leads/ingest';

export const maxDuration = 60;

type LeadgenChange = { field?: string; value?: {
  leadgen_id?: string; page_id?: string; form_id?: string;
  ad_id?: string; adgroup_id?: string; campaign_id?: string;
} };
type LeadgenWebhook = { object?: string; entry?: { id?: string; changes?: LeadgenChange[] }[] };

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get('hub.mode') !== 'subscribe') return new Response('Forbidden', { status: 403 });
  const expected = leadWebhookVerifyToken();
  const presented = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  if (!expected || !presented || !challenge || !verifyTokenMatches(expected, presented)) {
    return new Response('Forbidden', { status: 403 });
  }
  return new Response(challenge, { status: 200 });
}

export async function POST(request: Request) {
  const raw = await readCappedBody(request, 1024 * 1024);
  if (raw === null) return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
  if (!verifyMetaWebhookSignature(raw, request.headers.get('x-hub-signature-256'))) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }
  let payload: LeadgenWebhook;
  try { payload = JSON.parse(raw) as LeadgenWebhook; }
  catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (payload.object !== 'page') return NextResponse.json({ received: true });

  const db = metaLeadAdmin();
  try {
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== 'leadgen') continue;
        const value = change.value;
        const pageId = value?.page_id || entry.id;
        const leadId = value?.leadgen_id;
        if (!pageId || !leadId || !/^\d+$/.test(pageId) || !/^\d+$/.test(leadId)) continue;
        const { data: page, error } = await db.from('meta_lead_pages')
          .select('account_id,page_id,encrypted_page_token').eq('page_id', pageId).maybeSingle();
        if (error) throw error;
        if (!page) continue;
        await ingestMetaLead(db, page, leadId, {
          formId: value?.form_id,
          adId: value?.ad_id,
          adsetId: value?.adgroup_id,
          campaignId: value?.campaign_id,
        });
      }
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    // A non-2xx response asks Meta to retry. The lead ID unique index keeps
    // any earlier changes in this batch from being imported twice.
    console.error('[meta-leads] webhook processing failed', error instanceof Error ? error.name : 'unknown');
    return NextResponse.json({ error: 'Temporary processing failure' }, { status: 503 });
  }
}
