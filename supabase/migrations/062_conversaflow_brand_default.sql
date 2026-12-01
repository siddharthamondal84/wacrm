-- Rename only the original template default. Do not overwrite a brand
-- that the installation owner has already customized.
UPDATE site_branding
SET name = 'conversaflow crm', updated_at = now()
WHERE name = 'CRM Template for WhatsApp';
