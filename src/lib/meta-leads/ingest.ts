import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { decrypt } from '@/lib/whatsapp/encryption';
import { normalizePhone } from '@/lib/whatsapp/phone-utils';
import { firstAnswer, graphGet, metaLeadFields, type MetaLead } from './graph';

export function metaLeadAdmin(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

type PageConnection = {
  account_id: string;
  page_id: string;
  encrypted_page_token: string;
};

export async function ingestMetaLead(
  db: SupabaseClient,
  page: PageConnection,
  leadgenId: string,
  hints: { formId?: string; formName?: string; adId?: string; adsetId?: string; campaignId?: string; leadData?: MetaLead } = {},
): Promise<'inserted' | 'duplicate'> {
  if (!/^\d+$/.test(leadgenId)) throw new Error('Invalid Meta lead ID');
  const { data: existing, error: existingError } = await db.from('meta_lead_submissions')
    .select('id').eq('leadgen_id', leadgenId).maybeSingle();
  if (existingError) throw existingError;
  if (existing) return 'duplicate';

  const token = decrypt(page.encrypted_page_token);
  const lead = hints.leadData ?? await graphGet<MetaLead>(leadgenId, token,
    'id,created_time,form_id,ad_id,field_data');
  if (lead.id !== leadgenId) throw new Error('Meta returned a different lead ID');
  const fields = metaLeadFields(lead);
  const formId = lead.form_id || hints.formId || null;
  let formName: string | null = hints.formName || null;
  if (!formName && formId && /^\d+$/.test(formId)) {
    try {
      const form = await graphGet<{ id: string; name?: string }>(formId, token, 'id,name');
      formName = form.name || null;
    } catch {
      // The complete answers are still usable if this optional label fails.
    }
  }

  const phoneRaw = firstAnswer(fields, 'phone_number', 'phone', 'mobile_number');
  const phone = phoneRaw ? normalizePhone(phoneRaw) : '';
  const email = firstAnswer(fields, 'email');
  const name = firstAnswer(fields, 'full_name', 'name') ||
    [firstAnswer(fields, 'first_name'), firstAnswer(fields, 'last_name')].filter(Boolean).join(' ') || null;
  let contactId: string | null = null;
  if (phone.length >= 7 || email) {
    const contactQuery = db.from('contacts').select('id').eq('account_id', page.account_id);
    const { data: contact, error: contactError } = phone.length >= 7
      ? await contactQuery.eq('phone_normalized', phone).limit(1).maybeSingle()
      : await contactQuery.ilike('email', email!).limit(1).maybeSingle();
    if (contactError) throw contactError;
    let matchedContact = contact;
    if (!matchedContact && email && phone.length >= 7) {
      const { data: byEmail, error: emailError } = await db.from('contacts').select('id')
        .eq('account_id', page.account_id).ilike('email', email).limit(1).maybeSingle();
      if (emailError) throw emailError;
      matchedContact = byEmail;
    }
    if (matchedContact) {
      contactId = matchedContact.id;
    } else {
      const { data: account, error: accountError } = await db.from('accounts')
        .select('owner_user_id').eq('id', page.account_id).single();
      if (accountError || !account) throw accountError || new Error('Account owner missing');
      const { data: created, error: createError } = await db.from('contacts').insert({
        account_id: page.account_id,
        user_id: account.owner_user_id,
        phone: phone.length >= 7 ? phone : '',
        name: name || `Meta lead ${leadgenId}`,
        email,
      }).select('id').single();
      if (createError) {
        // A concurrent WhatsApp or lead-form delivery may have created the
        // same phone contact. Preserve the submission even in that case.
        if (createError.code !== '23505') throw createError;
        const { data: raced } = await db.from('contacts').select('id')
          .eq('account_id', page.account_id).eq('phone_normalized', phone).limit(1).maybeSingle();
        contactId = raced?.id ?? null;
      } else {
        contactId = created.id;
      }
    }
  } else {
    const { data: account, error: accountError } = await db.from('accounts')
      .select('owner_user_id').eq('id', page.account_id).single();
    if (accountError || !account) throw accountError || new Error('Account owner missing');
    const { data: created, error: createError } = await db.from('contacts').insert({
      account_id: page.account_id,
      user_id: account.owner_user_id,
      phone: '',
      name: name || `Meta lead ${leadgenId}`,
    }).select('id').single();
    if (createError) throw createError;
    contactId = created.id;
  }

  const submittedAt = lead.created_time && !Number.isNaN(Date.parse(lead.created_time))
    ? new Date(lead.created_time).toISOString()
    : new Date().toISOString();
  const { error: insertError } = await db.from('meta_lead_submissions').insert({
    account_id: page.account_id,
    page_id: page.page_id,
    leadgen_id: leadgenId,
    form_id: formId,
    form_name: formName,
    ad_id: lead.ad_id || hints.adId || null,
    adset_id: lead.adset_id || hints.adsetId || null,
    campaign_id: lead.campaign_id || hints.campaignId || null,
    contact_id: contactId,
    field_data: fields,
    submitted_at: submittedAt,
  });
  if (insertError?.code === '23505') return 'duplicate';
  if (insertError) throw insertError;
  return 'inserted';
}
