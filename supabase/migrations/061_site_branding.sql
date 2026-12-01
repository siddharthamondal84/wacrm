-- One public-facing brand per self-hosted installation. The first account
-- owns editing rights; auth pages can show its name/logo before login.
-- Only the server's service role reads/writes this table. The API performs
-- the account-owner check before any mutation.
CREATE TABLE IF NOT EXISTS site_branding (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  owner_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  logo_path TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO site_branding (id, owner_account_id, name)
SELECT TRUE, id, 'CRM Template for WhatsApp'
FROM accounts
ORDER BY created_at, id
LIMIT 1
ON CONFLICT (id) DO NOTHING;

ALTER TABLE site_branding ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE site_branding FROM anon, authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('site-branding', 'site-branding', FALSE, 2097152,
        ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
