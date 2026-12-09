-- A Page can feed only one CRM account. Tokens are encrypted by the API and
-- never selectable by browser roles; the webhook resolves tenants by page_id.
CREATE TABLE public.meta_lead_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  page_id text NOT NULL UNIQUE,
  page_name text NOT NULL,
  encrypted_page_token text NOT NULL,
  connected_by uuid NOT NULL REFERENCES auth.users(id),
  subscribed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX meta_lead_pages_account_idx ON public.meta_lead_pages(account_id);
ALTER TABLE public.meta_lead_pages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.meta_lead_pages FROM anon, authenticated;
GRANT ALL ON public.meta_lead_pages TO service_role;

-- Preserve every answer, including custom questions and multi-select values.
-- A Meta lead ID is globally unique and is the webhook retry dedupe key.
CREATE TABLE public.meta_lead_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  page_id text NOT NULL,
  leadgen_id text NOT NULL UNIQUE,
  form_id text,
  form_name text,
  ad_id text,
  adset_id text,
  campaign_id text,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  field_data jsonb NOT NULL DEFAULT '[]'::jsonb,
  submitted_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT meta_lead_submissions_fields_array CHECK (jsonb_typeof(field_data) = 'array')
);
CREATE INDEX meta_lead_submissions_account_date_idx
  ON public.meta_lead_submissions(account_id, submitted_at DESC);
CREATE INDEX meta_lead_submissions_contact_idx
  ON public.meta_lead_submissions(contact_id) WHERE contact_id IS NOT NULL;
ALTER TABLE public.meta_lead_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY meta_lead_submissions_select ON public.meta_lead_submissions
  FOR SELECT TO authenticated USING (public.is_account_member(account_id));
GRANT SELECT ON public.meta_lead_submissions TO authenticated;
GRANT ALL ON public.meta_lead_submissions TO service_role;
